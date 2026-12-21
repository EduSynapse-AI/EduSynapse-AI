"""Forecast Agent: projects monthly applications per branch and per course with a transparent linear trend.

Method: least-squares line through the last 8 complete months; the next 3 months are read off the line and a band of
about +/-1.28 residual standard deviations (widening with distance) is reported. Predicted admissions = predicted
applications x the branch's historical admission rate. Months with too little history (fewer than 4) are not forecast.
"""
from .util import add_months, first_of_month, linear_fit, monthly_counts

AGENT = "FORECAST_AGENT"
HORIZON = 3
MIN_POINTS = 4
USE_MONTHS = 8
RISING_CHANGE = 0.15      # forecast demand at least 15% above the last 3 months
CAPACITY_RISK = 0.90      # projected students at or above 90% of capacity
DEFAULT_RATE = 0.6
METHOD = "linear-trend"


def forecast_series(history, horizon=HORIZON):
    """history: counts oldest to newest. Returns [(predicted, lower, upper)] or None if there is too little data."""
    if len(history) < MIN_POINTS:
        return None
    use = history[-USE_MONTHS:]
    slope, intercept, sd = linear_fit(use)
    out = []
    for k in range(1, horizon + 1):
        y = max(0.0, intercept + slope * (len(use) - 1 + k))
        margin = 1.28 * sd * (1 + 0.15 * k)
        out.append((round(y, 1), round(max(0.0, y - margin), 1), round(y + margin, 1)))
    return out


def _rate(apps):
    return (sum(1 for a in apps if a["status"] == "ADMITTED") / len(apps)) if apps else DEFAULT_RATE


def analyze(branches, applications, today):
    """branches: [{id,name,active_students,capacity}]; applications: [{branch_id,course_id,status,applied_on}].
    Returns dict: recs, logs, forecasts, projections {branch_id: [admissions per month]}, history {branch_id: [counts]}."""
    cur = first_of_month(today)
    periods = [add_months(cur, k) for k in range(HORIZON)]
    forecasts, recs, projections, history = [], [], {}, {}
    for b in branches:
        apps = [a for a in applications if a["branch_id"] == b["id"]]
        hist = monthly_counts([a["applied_on"] for a in apps], today)
        history[b["id"]] = hist
        fc = forecast_series(hist)
        if fc is None:
            continue
        rate = _rate(apps)
        projections[b["id"]] = [round(p * rate, 1) for p, _, _ in fc]
        for (p, lo, hi), period, adm in zip(fc, periods, projections[b["id"]]):
            forecasts.append({"branchId": b["id"], "courseId": None, "periodStart": period.isoformat(), "predictedApplications": p,
                              "lowerApplications": lo, "upperApplications": hi, "predictedAdmissions": adm, "method": METHOD})
        base = sum(hist[-3:]) / 3
        nxt = sum(p for p, _, _ in fc) / HORIZON
        if base >= 3 and (nxt - base) / base >= RISING_CHANGE:
            pct = round((nxt - base) / base * 100)
            recs.append({
                "agentName": AGENT, "recommendationType": "DEMAND_FORECAST", "priority": "MEDIUM",
                "title": f"{b['name']}: admission demand expected to rise {pct}%",
                "details": (f"Applications are forecast at about {nxt:.1f} per month over the next {HORIZON} months, against {base:.1f} per month over the last three. "
                            f"Prepare faculty, classroom and resource capacity for the extra intake."),
                "branchId": b["id"], "targetBranchId": None, "studentId": None, "actionType": "NONE", "actionPayload": None,
                "evidence": {"recentMonthlyApplications": round(base, 1), "forecastMonthlyApplications": round(nxt, 1), "changePct": pct, "method": METHOD},
                "dedupeKey": f"FA:UP:{b['id']}"})
        projected = b["active_students"] + sum(projections[b["id"]])
        if b.get("capacity") and projected >= CAPACITY_RISK * b["capacity"]:
            recs.append({
                "agentName": AGENT, "recommendationType": "DEMAND_FORECAST", "priority": "HIGH",
                "title": f"{b['name']}: capacity may be reached within {HORIZON} months",
                "details": (f"{b['active_students']} students are enrolled and about {sum(projections[b['id']]):.0f} more admissions are forecast, "
                            f"which would use {projected / b['capacity'] * 100:.0f}% of the {b['capacity']}-seat capacity."),
                "branchId": b["id"], "targetBranchId": None, "studentId": None, "actionType": "NONE", "actionPayload": None,
                "evidence": {"activeStudents": b["active_students"], "forecastAdmissions": round(sum(projections[b["id"]]), 1),
                             "capacity": b["capacity"], "projectedUtilizationPct": round(projected / b["capacity"] * 100)},
                "dedupeKey": f"FA:CAP:{b['id']}"})
    # network-wide demand per course
    for cid in sorted({a["course_id"] for a in applications}):
        apps = [a for a in applications if a["course_id"] == cid]
        fc = forecast_series(monthly_counts([a["applied_on"] for a in apps], today))
        if fc is None:
            continue
        rate = _rate(apps)
        for (p, lo, hi), period in zip(fc, periods):
            forecasts.append({"branchId": None, "courseId": cid, "periodStart": period.isoformat(), "predictedApplications": p,
                              "lowerApplications": lo, "upperApplications": hi, "predictedAdmissions": round(p * rate, 1), "method": METHOD})
    n_branch = len([f for f in forecasts if f["branchId"] is not None and f["periodStart"] == periods[0].isoformat()])
    logs = [{"agentName": AGENT, "activityType": "FORECAST_COMPLETED", "branchId": None,
             "description": f"Forecast {HORIZON} months of applications for {n_branch} branches and {len(forecasts) // HORIZON - n_branch} courses; {len(recs)} demand recommendation(s)"}]
    return {"recs": sorted(recs, key=lambda r: r["priority"]), "logs": logs, "forecasts": forecasts, "projections": projections, "history": history}
