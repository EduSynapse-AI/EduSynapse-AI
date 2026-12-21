"""Self-Learning Branch Intelligence: compares branches on outcome KPIs and explains the operational differences.

KPIs per branch: attendance % (last 28 days), average assessment score %, admission conversion % (admitted / applications),
plus context: students per faculty, capacity utilisation %, resource availability %.
For each outcome KPI the best branch is the benchmark; branches trailing it by more than the threshold get a recommendation that
names the benchmark branch and contrasts the operational factors. The agent only reports differences found in the data; it does
not claim a cause. Learning (outcome tracking and feedback) lives in learning.py.
"""
from datetime import timedelta
from statistics import mean

AGENT = "BRANCH_INTELLIGENCE"
KPIS = [("attendancePct", "attendance", 5.0), ("avgScorePct", "average assessment score", 7.0), ("admissionConversionPct", "admission conversion", 15.0)]
MAX_LAGGARDS = 2


def compute_kpis(branches, students, applications, resources, today):
    """Returns one KPI dict per branch (metrics may be None when there is no data)."""
    out = []
    att_start, score_start = today - timedelta(days=27), today - timedelta(days=179)
    for b in branches:
        mine = [s for s in students if s["branch_id"] == b["id"]]
        counted = attended = 0
        percents = []
        for s in mine:
            for r in s["attendance"]:
                if att_start <= r["date"] <= today and r["status"] in ("PRESENT", "LATE", "ABSENT"):
                    counted += 1
                    attended += 1 if r["status"] in ("PRESENT", "LATE") else 0
            percents += [x["percent"] for x in s["scores"] if score_start <= x["date"] <= today]
        apps = [a for a in applications if a["branch_id"] == b["id"]]
        res = [r for r in resources if r["branch_id"] == b["id"]]
        qty = sum(r["quantity"] for r in res)
        r1 = lambda v: None if v is None else round(v, 1)
        out.append({"branchId": b["id"], "name": b["name"], "snapshotDate": today.isoformat(), "activeStudents": b["active_students"],
                    "attendancePct": r1(attended * 100 / counted) if counted >= 10 else None,
                    "avgScorePct": r1(mean(percents)) if percents else None,
                    "capacityUtilizationPct": r1(b["active_students"] * 100 / b["capacity"]) if b.get("capacity") else None,
                    "studentsPerFaculty": round(b["active_students"] / b["faculty_count"], 2) if b["faculty_count"] else None,
                    "admissionConversionPct": r1(sum(1 for a in apps if a["status"] == "ADMITTED") * 100 / len(apps)) if len(apps) >= 10 else None,
                    "resourceAvailabilityPct": r1(sum(r["available_quantity"] for r in res) * 100 / qty) if qty else None})
    return out


def _fmt(v, suffix=""):
    return "n/a" if v is None else f"{v}{suffix}"


def practice_recommendations(kpis):
    recs = []
    for key, label, gap in KPIS:
        have = [k for k in kpis if k[key] is not None]
        if len(have) < 2:
            continue
        best = max(have, key=lambda k: k[key])
        laggards = sorted([k for k in have if best[key] - k[key] >= gap and k["branchId"] != best["branchId"]], key=lambda k: k[key])[:MAX_LAGGARDS]
        for lg in laggards:
            diff = best[key] - lg[key]
            recs.append({
                "agentName": AGENT, "recommendationType": "BRANCH_PRACTICE", "priority": "MEDIUM" if diff >= 2 * gap else "LOW",
                "title": f"{lg['name']}: learn from {best['name']} on {label}",
                "details": (f"{best['name']} leads on {label} with {best[key]}%, {diff:.1f} points above {lg['name']} ({lg[key]}%). "
                            f"Operational differences in the data: students per faculty {_fmt(best['studentsPerFaculty'])} vs {_fmt(lg['studentsPerFaculty'])}; "
                            f"resource availability {_fmt(best['resourceAvailabilityPct'], '%')} vs {_fmt(lg['resourceAvailabilityPct'], '%')}; "
                            f"capacity used {_fmt(best['capacityUtilizationPct'], '%')} vs {_fmt(lg['capacityUtilizationPct'], '%')}. "
                            f"Ask {best['name']} how it runs its classes and follow-ups, and trial the practices that fit."),
                "branchId": lg["branchId"], "targetBranchId": best["branchId"], "studentId": None, "actionType": "NONE", "actionPayload": None,
                "evidence": {"kpi": label, "benchmarkBranch": best["name"], "benchmarkValue": best[key], "thisBranchValue": lg[key], "gapPoints": round(diff, 1),
                             "studentsPerFacultyBenchmark": best["studentsPerFaculty"], "studentsPerFacultyThis": lg["studentsPerFaculty"],
                             "resourceAvailabilityBenchmark": best["resourceAvailabilityPct"], "resourceAvailabilityThis": lg["resourceAvailabilityPct"]},
                "dedupeKey": f"BI:{key}:{lg['branchId']}"})
    return recs


def analyze(branches, students, applications, resources, today):
    """Returns (recommendations, logs, kpis). The KPI rows double as daily snapshots for outcome tracking."""
    kpis = compute_kpis(branches, students, applications, resources, today)
    recs = practice_recommendations(kpis)
    logs = [{"agentName": AGENT, "activityType": "BENCHMARK_COMPLETED", "branchId": None,
             "description": f"Benchmarked {len(kpis)} branches on attendance, scores and admission conversion: {len(recs)} improvement idea(s)"}]
    return recs, logs, kpis
