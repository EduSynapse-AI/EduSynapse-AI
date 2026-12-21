"""Central AI orchestrator built on LangGraph.

Graph: plan -> forecast -> student_guardian -> branch_coordinator -> branch_intelligence -> institution_guardian -> finalize
Only the agents requested for a run execute; the others are skipped by conditional edges. Agents read data through the read-only
tools (loaded once per run and shared), return recommendations and log entries, and the Forecast Agent hands its projections to the
Institution Guardian. finalize applies the learning feedback, adds optional Gemini explanations and writes the closing log entry.
If the langgraph package is missing, the same node functions run sequentially (a warning is logged).
The Simulation Agent (digital twin) is exposed through simulate() and the /simulate endpoint.
"""
import logging
import operator
import uuid
from datetime import date
from functools import cached_property
from typing import Annotated, TypedDict

from .core import (branch_coordinator, branch_intelligence, forecast, institution_guardian, learning, simulation, student_guardian)

log = logging.getLogger("edusynapse.orchestrator")
ORCH, SIM_AGENT = "ORCHESTRATOR", "SIMULATION_AGENT"
ORDER = [forecast.AGENT, student_guardian.AGENT, branch_coordinator.AGENT, branch_intelligence.AGENT, institution_guardian.AGENT]
VALID_AGENTS = tuple(ORDER)
PRIORITY_ORDER = {"HIGH": 0, "MEDIUM": 1, "LOW": 2}
NODE_OF = {forecast.AGENT: "forecast", student_guardian.AGENT: "student_guardian", branch_coordinator.AGENT: "branch_coordinator",
           branch_intelligence.AGENT: "branch_intelligence", institution_guardian.AGENT: "institution_guardian"}


class RunState(TypedDict, total=False):
    run_id: str
    requested: list
    ctx: object
    recommendations: Annotated[list, operator.add]
    logs: Annotated[list, operator.add]
    forecasts: Annotated[list, operator.add]
    snapshots: Annotated[list, operator.add]
    outcomes: Annotated[list, operator.add]
    projections: dict
    history: dict
    llm_used: bool


class RunData:
    """Database data for one run, loaded lazily and shared by the agents (so each table is read at most once)."""

    def __init__(self, tools, today):
        self.tools, self.today = tools, today

    @cached_property
    def students(self): return self.tools.active_students(self.today)
    @cached_property
    def branches(self): return self.tools.branches()
    @cached_property
    def resources(self): return self.tools.resources()
    @cached_property
    def applications(self): return self.tools.applications(self.today)
    @cached_property
    def expenses(self): return self.tools.expenses(self.today)
    @cached_property
    def snapshots(self): return self.tools.snapshots(self.today)
    @cached_property
    def decided(self): return self.tools.decided_recommendations()
    @cached_property
    def feedback(self): return self.tools.feedback_stats()


def _next_node(state, current_agent):
    """Name of the next requested agent's node after current_agent (None = from the start), or 'finalize'."""
    start = ORDER.index(current_agent) + 1 if current_agent else 0
    for a in ORDER[start:]:
        if a in state["requested"]:
            return NODE_OF[a]
    return "finalize"


class Orchestrator:
    def __init__(self, tools, explainer, today_fn=date.today):
        self.tools, self.explainer, self.today_fn = tools, explainer, today_fn
        self.graph = self._build_graph()

    @property
    def engine(self):
        return "langgraph" if self.graph is not None else "sequential"

    # ---- nodes ----
    def plan(self, state):
        requested = list(dict.fromkeys(state.get("requested") or VALID_AGENTS))
        bad = [a for a in requested if a not in VALID_AGENTS]
        if bad:
            raise ValueError(f"Unknown agent(s): {', '.join(bad)}. Valid: {', '.join(VALID_AGENTS)}")
        return {"requested": requested, "logs": [{"agentName": ORCH, "activityType": "RUN_STARTED", "branchId": None,
                                                   "description": f"Run {state['run_id']} started with agents: {', '.join(requested)}"}]}

    def forecast(self, state):
        c = state["ctx"]
        r = forecast.analyze(c.branches, c.applications, c.today)
        return {"recommendations": r["recs"], "logs": r["logs"], "forecasts": r["forecasts"], "projections": r["projections"], "history": r["history"]}

    def student_guardian(self, state):
        c = state["ctx"]
        recs, logs = student_guardian.analyze(c.students, c.today)
        return {"recommendations": recs, "logs": logs}

    def branch_coordinator(self, state):
        c = state["ctx"]
        recs, logs = branch_coordinator.analyze(c.branches, c.resources)
        return {"recommendations": recs, "logs": logs}

    def branch_intelligence(self, state):
        c = state["ctx"]
        recs, logs, kpis = branch_intelligence.analyze(c.branches, c.students, c.applications, c.resources, c.today)
        current = [{"branch_id": k["branchId"], "snapshot_date": c.today, "attendance_pct": k["attendancePct"], "avg_score_pct": k["avgScorePct"],
                    "students_per_faculty": k["studentsPerFaculty"], "resource_availability_pct": k["resourceAvailabilityPct"]} for k in kpis]
        outcomes = learning.evaluate_outcomes(c.decided, c.snapshots + current, c.today)
        if outcomes:
            logs.append({"agentName": branch_intelligence.AGENT, "activityType": "OUTCOMES_EVALUATED", "branchId": None,
                         "description": f"Evaluated the outcome of {len(outcomes)} earlier recommendation(s)"})
        return {"recommendations": recs, "logs": logs, "snapshots": kpis, "outcomes": outcomes}

    def institution_guardian(self, state):
        c = state["ctx"]
        history, projections = state.get("history"), state.get("projections")
        if history is None or projections is None:      # the Forecast Agent was not requested: derive what the guardian needs quietly
            f = forecast.analyze(c.branches, c.applications, c.today)
            history, projections = f["history"], f["projections"]
        support = student_guardian.support_shares(c.students, c.today)
        recs, logs = institution_guardian.analyze(c.branches, history, projections, support, c.expenses, c.today)
        return {"recommendations": recs, "logs": logs}

    def finalize(self, state):
        c = state["ctx"]
        changed = learning.apply_feedback(state["recommendations"], c.feedback) if state["recommendations"] else 0
        used = self.explainer.explain(state["recommendations"]) if self.explainer else False
        notes = (" Priority adjusted for " + str(changed) + " item(s) based on past decisions." if changed else "") + (" Explanations written by Gemini." if used else "")
        return {"llm_used": used, "logs": [{"agentName": ORCH, "activityType": "RUN_COMPLETED", "branchId": None,
                                            "description": f"Run {state['run_id']} completed: {len(state['recommendations'])} recommendation(s) proposed.{notes}"}]}

    # ---- wiring ----
    def _build_graph(self):
        try:
            from langgraph.graph import END, START, StateGraph
        except ImportError:
            log.warning("langgraph is not installed: running agents sequentially. Run 'pip install -r requirements.txt'.")
            return None
        g = StateGraph(RunState)
        g.add_node("plan", self.plan)
        for agent, node in NODE_OF.items():
            g.add_node(node, getattr(self, node))
        g.add_node("finalize", self.finalize)
        g.add_edge(START, "plan")
        targets = {**{n: n for n in NODE_OF.values()}, "finalize": "finalize"}
        g.add_conditional_edges("plan", lambda s: _next_node(s, None), targets)
        for agent, node in NODE_OF.items():
            g.add_conditional_edges(node, (lambda a: lambda s: _next_node(s, a))(agent), targets)
        g.add_edge("finalize", END)
        return g.compile()

    def _run_sequential(self, state):
        def merge(update):
            for k, v in update.items():
                state[k] = state[k] + v if k in ("recommendations", "logs", "forecasts", "snapshots", "outcomes") else v
        merge(self.plan(state))
        for agent in ORDER:
            if agent in state["requested"]:
                merge(getattr(self, NODE_OF[agent])(state))
        merge(self.finalize(state))
        return state

    def run(self, agents=None):
        today = self.today_fn()
        state = {"run_id": uuid.uuid4().hex[:12], "requested": list(agents) if agents else [], "ctx": RunData(self.tools, today),
                 "recommendations": [], "logs": [], "forecasts": [], "snapshots": [], "outcomes": [], "llm_used": False}
        final = self.graph.invoke(state) if self.graph is not None else self._run_sequential(state)
        recs = sorted(final["recommendations"], key=lambda r: (PRIORITY_ORDER.get(r["priority"], 9), r["agentName"]))
        return {"runId": final["run_id"], "recommendations": recs, "logs": final["logs"], "llmUsed": bool(final.get("llm_used")), "engine": self.engine,
                "forecasts": final.get("forecasts", []), "snapshots": final.get("snapshots", []), "outcomes": final.get("outcomes", [])}

    def simulate(self, scenario_type, branch_id, params):
        """Simulation Agent: what-if scenario on the digital twin of one branch."""
        base = self.tools.simulation_baseline(branch_id, self.today_fn())
        if base is None:
            raise ValueError("Branch not found")
        result = simulation.simulate(base, scenario_type, params or {})
        result["logs"] = [{"agentName": SIM_AGENT, "activityType": "SIMULATION_RUN", "branchId": branch_id,
                           "description": f"Simulated {scenario_type} for {base['name']}: monthly profit {result['baseline']['monthlyProfit']:,.0f} to {result['scenario']['monthlyProfit']:,.0f}"}]
        return result
