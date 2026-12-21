import unittest

from app.orchestrator import Orchestrator, VALID_AGENTS
from tests.helpers import BRANCHES, GOOD, POOR, RESOURCES, TODAY, all_applications, expenses, student
from tests.test_new_agents import BASE


class FakeTools:
    def active_students(self, today=None):
        return [student(1, 1, GOOD, [88, 90, 91, 89]), student(2, 1, POOR, [35, 40, 30, 38]), student(3, 2, GOOD, [70, 72, 75, 74])]

    def branches(self): return BRANCHES
    def resources(self): return RESOURCES
    def applications(self, today=None): return all_applications()
    def expenses(self, today=None): return expenses(2, "MAINTENANCE", [2000] * 11 + [9000])
    def snapshots(self, today=None): return []
    def decided_recommendations(self): return []
    def feedback_stats(self): return {}
    def simulation_baseline(self, branch_id, today=None): return BASE if branch_id == 1 else None


class FakeExplainer:
    enabled = True
    def __init__(self): self.calls = 0
    def explain(self, recs):
        self.calls += 1
        for r in recs: r["details"] = "AI: " + r["details"]
        return True


class OrchestratorTests(unittest.TestCase):
    def make(self, explainer=None):
        return Orchestrator(FakeTools(), explainer, today_fn=lambda: TODAY)

    def test_runs_all_five_agents_by_default(self):
        res = self.make().run()
        self.assertEqual({r["agentName"] for r in res["recommendations"]}, set(VALID_AGENTS))
        log_agents = [l["agentName"] for l in res["logs"]]
        self.assertEqual((log_agents[0], log_agents[-1]), ("ORCHESTRATOR", "ORCHESTRATOR"))
        self.assertEqual(len(res["runId"]), 12)

    def test_outputs_forecasts_and_snapshots(self):
        res = self.make().run()
        self.assertTrue(res["forecasts"]); self.assertEqual(len(res["snapshots"]), len(BRANCHES)); self.assertEqual(res["outcomes"], [])

    def test_agents_run_in_dependency_order(self):
        order = [l["agentName"] for l in self.make().run()["logs"]][1:-1]
        self.assertEqual(order, ["FORECAST_AGENT", "STUDENT_SUCCESS_GUARDIAN", "BRANCH_COORDINATOR", "BRANCH_INTELLIGENCE", "INSTITUTION_GUARDIAN"])

    def test_single_agent_selection(self):
        res = self.make().run(["BRANCH_COORDINATOR"])
        self.assertTrue(all(r["agentName"] == "BRANCH_COORDINATOR" for r in res["recommendations"]))
        self.assertEqual(res["forecasts"], [])
        res = self.make().run(["STUDENT_SUCCESS_GUARDIAN"])
        self.assertEqual([r["studentId"] for r in res["recommendations"]], [2])

    def test_institution_guardian_works_without_forecast_agent(self):
        res = self.make().run(["INSTITUTION_GUARDIAN"])
        keys = {r["dedupeKey"] for r in res["recommendations"]}
        self.assertIn("IG:ADM:3", keys); self.assertIn("IG:EXP:2:MAINTENANCE:2026-10-01", keys)
        self.assertEqual(res["forecasts"], [])               # the guardian derived projections itself but did not publish forecasts

    def test_unknown_agent_rejected(self):
        with self.assertRaises(ValueError):
            self.make().run(["NOPE"])

    def test_sorted_high_priority_first(self):
        pr = [r["priority"] for r in self.make().run()["recommendations"]]
        self.assertEqual(pr, sorted(pr, key=lambda p: {"HIGH": 0, "MEDIUM": 1, "LOW": 2}[p]))

    def test_explainer_is_used_and_reported(self):
        ex = FakeExplainer()
        res = self.make(ex).run()
        self.assertEqual(ex.calls, 1); self.assertTrue(res["llmUsed"])
        self.assertTrue(all(r["details"].startswith("AI: ") for r in res["recommendations"]))
        self.assertIn("Gemini", res["logs"][-1]["description"])

    def test_dedupe_keys_unique_within_a_run(self):
        keys = [r["dedupeKey"] for r in self.make().run()["recommendations"]]
        self.assertEqual(len(keys), len(set(keys)))

    def test_simulate(self):
        r = self.make().simulate("ADD_CLASSROOM", 1, {"count": 1})
        self.assertEqual(r["branchName"], "Chennai"); self.assertEqual(r["logs"][0]["agentName"], "SIMULATION_AGENT")
        with self.assertRaises(ValueError):
            self.make().simulate("ADD_CLASSROOM", 99, {"count": 1})


if __name__ == "__main__":
    unittest.main()
