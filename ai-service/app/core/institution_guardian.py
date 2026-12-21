"""Predictive Institution Guardian: spots academic and operational problems before they become serious.

Four checks, all rule-based and explainable:
  1. Declining admissions       last 3 months <= 70% of the 3 months before (and a negative trend)
  2. Rising support needs       share of students needing support up by 10+ points in two weeks (and at least 20%)
  3. Faculty shortage expected  projected students per faculty (current + forecast enrolments) >= 1.35x the network ratio,
                                at least 5, and at least 30% above today's ratio
  4. Unusual expenditure        last complete month > mean + 2 standard deviations of the previous 6 months and > 120% of the mean
"""
from collections import defaultdict
from statistics import mean

from .util import add_months, first_of_month, linear_fit, pstd

AGENT = "INSTITUTION_GUARDIAN"
ENROL_RATE = 0.8          # share of forecast admissions assumed to enrol


def _rec(prio, title, details, branch_id, evidence, key):
    return {"agentName": AGENT, "recommendationType": "INSTITUTIONAL_RISK", "priority": prio, "title": title, "details": details,
            "branchId": branch_id, "targetBranchId": None, "studentId": None, "actionType": "NONE", "actionPayload": None,
            "evidence": evidence, "dedupeKey": key}


def declining_admissions(branches, history):
    recs = []
    for b in branches:
        h = history.get(b["id"], [])
        if len(h) < 6:
            continue
        recent, prior = mean(h[-3:]), mean(h[-6:-3])
        slope, _, _ = linear_fit(h)
        if prior >= 3 and slope < 0 and recent <= 0.7 * prior:
            drop = round((1 - recent / prior) * 100)
            recs.append(_rec("HIGH" if recent <= 0.5 * prior else "MEDIUM", f"{b['name']}: admissions are declining ({drop}% drop)",
                             f"Applications averaged {recent:.1f} per month over the last three months, down from {prior:.1f} in the three months before. "
                             f"Review marketing, course relevance and local competition before the decline continues.",
                             b["id"], {"recentMonthlyApplications": round(recent, 1), "priorMonthlyApplications": round(prior, 1), "dropPct": drop,
                                       "monthlyTrendSlope": round(slope, 2)}, f"IG:ADM:{b['id']}"))
    return recs


def rising_support(branches, support):
    recs = []
    for b in branches:
        s = support.get(b["id"])
        if not s or s["n"] < 5:
            continue
        if s["now"] - s["before"] >= 0.10 and s["now"] >= 0.20:
            recs.append(_rec("HIGH" if s["now"] >= 0.4 else "MEDIUM", f"{b['name']}: more students need academic support",
                             f"{s['nowCount']} of {s['n']} students ({s['now'] * 100:.0f}%) now show risk signs, up from {s['beforeCount']} two weeks ago "
                             f"({s['before'] * 100:.0f}%). Consider extra mentoring capacity at this branch.",
                             b["id"], {"studentsNeedingSupport": s["nowCount"], "studentsTwoWeeksAgo": s["beforeCount"], "activeStudents": s["n"],
                                       "sharePct": round(s["now"] * 100)}, f"IG:SUP:{b['id']}"))
    return recs


def faculty_shortage(branches, projections):
    tot_f = sum(b["faculty_count"] for b in branches)
    tot_s = sum(b["active_students"] for b in branches)
    if tot_f == 0 or tot_s == 0:
        return []
    network = tot_s / tot_f
    recs = []
    for b in branches:
        if b["faculty_count"] == 0 or b["id"] not in projections:
            continue
        extra = sum(projections[b["id"]]) * ENROL_RATE
        now_r, proj_r = b["active_students"] / b["faculty_count"], (b["active_students"] + extra) / b["faculty_count"]
        if proj_r >= 1.35 * network and proj_r >= 5 and proj_r >= 1.3 * now_r:
            needed = max(1, round((b["active_students"] + extra) / max(network, 1) - b["faculty_count"]))
            recs.append(_rec("HIGH" if proj_r >= 2 * network else "MEDIUM", f"{b['name']}: faculty shortage expected",
                             f"With about {extra:.0f} forecast enrolments the branch would reach {proj_r:.1f} students per faculty member "
                             f"(network average today {network:.1f}). Plan about {needed} additional faculty or temporary sharing from other branches.",
                             b["id"], {"studentsPerFacultyNow": round(now_r, 1), "studentsPerFacultyProjected": round(proj_r, 1),
                                       "networkStudentsPerFaculty": round(network, 1), "forecastEnrolments": round(extra, 1), "additionalFacultySuggested": needed},
                             f"IG:FAC:{b['id']}"))
    return recs


def unusual_expenses(branches, expenses, today):
    names = {b["id"]: b["name"] for b in branches}
    latest_month = add_months(first_of_month(today), -1)
    window = [add_months(latest_month, -k) for k in range(6, 0, -1)]
    series = defaultdict(lambda: defaultdict(float))
    for e in expenses:
        series[(e["branch_id"], e["category"])][first_of_month(e["expense_date"])] += float(e["amount"])
    recs = []
    for (bid, cat), months in sorted(series.items()):
        if bid not in names:
            continue
        prior = [months[m] for m in window if m in months]
        if len(prior) < 4 or latest_month not in months:
            continue
        mu = mean(prior)
        sd = max(pstd(prior), 0.05 * mu)
        last = months[latest_month]
        if mu > 0 and last > mu + 2 * sd and last > 1.2 * mu:
            pct = round((last / mu - 1) * 100)
            recs.append(_rec("HIGH" if last > 2 * mu else "MEDIUM", f"{names[bid]}: unusual {cat.lower()} spending (+{pct}%)",
                             f"{cat.title()} cost was {last:,.0f} in {latest_month:%B %Y}, against a normal {mu:,.0f} per month (usual range up to {mu + 2 * sd:,.0f}). "
                             f"Check the invoices and whether this is a one-off.",
                             bid, {"category": cat, "month": latest_month.isoformat(), "amount": round(last, 2), "normalMonthlyAmount": round(mu, 2),
                                   "increasePct": pct}, f"IG:EXP:{bid}:{cat}:{latest_month.isoformat()}"))
    return recs


def analyze(branches, history, projections, support, expenses, today):
    """Returns (recommendations, logs)."""
    recs = (declining_admissions(branches, history) + rising_support(branches, support) +
            faculty_shortage(branches, projections) + unusual_expenses(branches, expenses, today))
    order = {"HIGH": 0, "MEDIUM": 1, "LOW": 2}
    recs.sort(key=lambda r: order[r["priority"]])
    high = sum(1 for r in recs if r["priority"] == "HIGH")
    return recs, [{"agentName": AGENT, "activityType": "RISK_SCAN_COMPLETED", "branchId": None,
                   "description": f"Scanned {len(branches)} branches for admission, support, staffing and expense risks: {len(recs)} finding(s), {high} high priority"}]
