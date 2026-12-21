"""Educational Digital Twin: what-if simulation for one branch.

The twin is built from real data: current students per course, course fees and durations, faculty, classrooms and the average
monthly expenses of the last three complete months. Monthly revenue = sum over enrolled students of (course fee / course duration in months).
Scenario types: FEE_CHANGE, NEW_COURSE, ADD_FACULTY, ADD_CLASSROOM. Every assumption used is returned with the result so the
numbers can be challenged. Results are estimates, not predictions.
"""
import math
from copy import deepcopy

DEFAULTS = {"elasticity": -0.8, "seats_per_classroom": 25, "classroom_monthly_cost": 8000.0, "new_course_monthly_marketing": 5000.0,
            "students_per_faculty_target": 15, "default_faculty_salary": 9000.0}
TYPES = ("FEE_CHANGE", "NEW_COURSE", "ADD_FACULTY", "ADD_CLASSROOM")


def _num(params, key, default=None, lo=None, hi=None, integer=False):
    v = params.get(key, default)
    if v is None or isinstance(v, bool):
        raise ValueError(f"'{key}' is required")
    try:
        v = float(v)
    except (TypeError, ValueError):
        raise ValueError(f"'{key}' must be a number")
    if math.isnan(v) or math.isinf(v) or (lo is not None and v < lo) or (hi is not None and v > hi):
        raise ValueError(f"'{key}' must be between {lo} and {hi}")
    return int(round(v)) if integer else v


def metrics(state):
    revenue = sum(c["students"] * c["fee"] / max(c["durationMonths"], 1) for c in state["courses"])
    expenses = sum(state["expenses"].values())
    students = state["students"]
    return {"students": students, "capacity": state["capacity"], "faculty": state["faculty"],
            "monthlyRevenue": round(revenue, 2), "monthlyExpenses": round(expenses, 2), "monthlyProfit": round(revenue - expenses, 2),
            "profitMarginPct": round((revenue - expenses) / revenue * 100, 1) if revenue > 0 else None,
            "capacityUtilizationPct": round(students / state["capacity"] * 100, 1) if state["capacity"] else None,
            "studentsPerFaculty": round(students / state["faculty"], 2) if state["faculty"] else None}


def _state(base):
    courses = [dict(c) for c in base["courses"]]
    return {"courses": courses, "students": max(base["activeStudents"], sum(c["students"] for c in courses)), "capacity": base["capacity"],
            "faculty": base["facultyCount"], "classrooms": base.get("classrooms", 0), "expenses": {k: float(v) for k, v in base["monthlyExpenses"].items()}}


def simulate(base, scenario_type, params):
    """base: branch baseline from the database tool. Returns the result dict. Raises ValueError for invalid input."""
    if scenario_type not in TYPES:
        raise ValueError(f"Unknown scenario type. Use one of: {', '.join(TYPES)}")
    p = {**DEFAULTS, **{k: v for k, v in (params or {}).items() if k in DEFAULTS}}
    params = params or {}
    start = _state(base)
    s = deepcopy(start)
    salary = (start["expenses"].get("SALARY", 0) / start["faculty"]) if start["faculty"] and start["expenses"].get("SALARY") else p["default_faculty_salary"]
    rev_per_student = (metrics(start)["monthlyRevenue"] / start["students"]) if start["students"] else 0.0
    assumptions, warnings = [], []

    if scenario_type == "FEE_CHANGE":
        pct = _num(params, "changePercent", lo=-90, hi=200)
        cid = params.get("courseId")
        el = _num(params, "elasticity", default=p["elasticity"], lo=-3, hi=0)
        targets = [c for c in s["courses"] if cid in (None, "", c["courseId"])]
        if not targets:
            raise ValueError("The selected course has no students in this branch")
        change = max(-100.0, el * pct)
        for c in targets:
            c["fee"] = c["fee"] * (1 + pct / 100)
            lost = c["students"]
            c["students"] = max(0, int(round(c["students"] * (1 + change / 100))))
            s["students"] += c["students"] - lost
        assumptions += [f"Fees change by {pct:+g}% for {'the selected course' if cid not in (None, '') else 'all courses'}.",
                        f"Demand elasticity {el:g}: enrolment changes by about {change:+.1f}% (an assumption, adjustable)."]
        if change <= -20:
            warnings.append("Enrolment is expected to fall by 20% or more. Test a smaller change.")
    elif scenario_type == "NEW_COURSE":
        name = str(params.get("courseName") or "New course")[:100]
        fee = _num(params, "fee", lo=0, hi=1_000_000)
        dur = _num(params, "durationMonths", lo=1, hi=60, integer=True)
        n = _num(params, "expectedStudents", lo=1, hi=2000, integer=True)
        fac = _num(params, "facultyNeeded", default=math.ceil(n / p["students_per_faculty_target"]), lo=0, hi=100, integer=True)
        mkt = _num(params, "monthlyMarketing", default=p["new_course_monthly_marketing"], lo=0, hi=10_000_000)
        s["courses"].append({"courseId": None, "name": name, "fee": fee, "durationMonths": dur, "students": n})
        s["students"] += n
        s["faculty"] += fac
        s["expenses"]["SALARY"] = s["expenses"].get("SALARY", 0) + fac * salary
        s["expenses"]["MARKETING"] = s["expenses"].get("MARKETING", 0) + mkt
        rooms = math.ceil(n / p["seats_per_classroom"])
        assumptions += [f"{n} students enrol in '{name}' at a fee of {fee:,.0f} over {dur} months.", f"{fac} extra faculty at about {salary:,.0f} per month each (current average).",
                        f"Extra marketing of {mkt:,.0f} per month.", f"Needs about {rooms} classroom(s) at {p['seats_per_classroom']} seats each."]
        if s["classrooms"] and rooms > max(1, s["classrooms"] // 2):
            warnings.append("The course may need more classrooms than the branch can free up.")
    elif scenario_type == "ADD_FACULTY":
        cnt = _num(params, "count", lo=1, hi=50, integer=True)
        extra = _num(params, "extraStudents", default=0, lo=0, hi=2000, integer=True)
        s["faculty"] += cnt
        s["expenses"]["SALARY"] = s["expenses"].get("SALARY", 0) + cnt * salary
        _add_students(s, extra)
        assumptions += [f"{cnt} faculty hired at about {salary:,.0f} per month each (current average).",
                        f"{extra} additional students enrol because of the extra teaching capacity (0 means none assumed)."]
    else:  # ADD_CLASSROOM
        cnt = _num(params, "count", lo=1, hi=50, integer=True)
        cost = _num(params, "monthlyCostPerClassroom", default=p["classroom_monthly_cost"], lo=0, hi=1_000_000)
        extra = _num(params, "extraStudents", default=0, lo=0, hi=2000, integer=True)
        s["capacity"] += cnt * p["seats_per_classroom"]
        s["classrooms"] += cnt
        s["expenses"]["RENT"] = s["expenses"].get("RENT", 0) + cnt * cost
        _add_students(s, extra)
        assumptions += [f"{cnt} classroom(s) added, each adding {p['seats_per_classroom']} seats at {cost:,.0f} per month.",
                        f"{extra} additional students enrol because of the extra room (0 means none assumed)."]

    before, after = metrics(start), metrics(s)
    if after["capacityUtilizationPct"] is not None and after["capacityUtilizationPct"] > 100:
        warnings.append("Enrolment would exceed the branch capacity, so this demand could not be served.")
    if after["monthlyProfit"] < 0 <= before["monthlyProfit"]:
        warnings.append("The scenario turns a profitable branch into a loss-making one.")
    delta = {k: (round(after[k] - before[k], 2) if after[k] is not None and before[k] is not None else None)
             for k in ("monthlyRevenue", "monthlyExpenses", "monthlyProfit", "capacityUtilizationPct", "studentsPerFaculty", "students")}
    assumptions.append("Revenue = students x course fee / duration in months; expenses are the average of the last 3 months. Estimates only.")
    return {"scenarioType": scenario_type, "branchId": base["branchId"], "branchName": base["name"], "baseline": before, "scenario": after,
            "delta": delta, "assumptions": assumptions, "warnings": warnings}


def _add_students(s, extra):
    if extra <= 0 or not s["courses"]:
        s["students"] += max(0, extra)
        return
    total = sum(c["students"] for c in s["courses"]) or len(s["courses"])
    given = 0
    for c in s["courses"]:
        share = int(round(extra * (c["students"] or 1) / total))
        c["students"] += share
        given += share
    s["courses"][0]["students"] += extra - given
    s["students"] += extra
