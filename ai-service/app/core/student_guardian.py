"""Student Success Guardian: deterministic early-warning scoring.

Pure Python (no third-party imports) so the logic is easy to explain, audit and unit-test.
Risk score 0-100 =
    attendance shortfall   (up to 40)   90% attendance or better scores 0, 50% or worse scores 40
  + weak assessment scores (up to 40)   average of 65% or better scores 0, 30% or worse scores 40
  + worsening trend        (up to 35)   scores falling (up to 20) and recent attendance falling (up to 15)
HIGH >= 60, MEDIUM >= 40, below 40 produces no recommendation.
Attendance % = (PRESENT + LATE) / (PRESENT + LATE + ABSENT); EXCUSED is ignored.
"""
from datetime import date, timedelta
from statistics import mean

AGENT = "STUDENT_SUCCESS_GUARDIAN"
WINDOW_DAYS = 28
MIN_ATTENDANCE_RECORDS = 5
HIGH, MEDIUM = 60.0, 40.0


def _clamp(x, lo=0.0, hi=1.0):
    return max(lo, min(hi, x))


def attendance_pct(records):
    counted = [r for r in records if r["status"] in ("PRESENT", "LATE", "ABSENT")]
    if len(counted) < MIN_ATTENDANCE_RECORDS:
        return None
    attended = sum(1 for r in counted if r["status"] in ("PRESENT", "LATE"))
    return round(attended * 100.0 / len(counted), 1)


def assess(student, today):
    """Returns an assessment dict, or None when there is not enough data to judge."""
    start = today - timedelta(days=WINDOW_DAYS - 1)
    recs = [r for r in student["attendance"] if start <= r["date"] <= today]
    cut = today - timedelta(days=13)
    att = attendance_pct(recs)
    att_recent = attendance_pct([r for r in recs if r["date"] >= cut])
    att_earlier = attendance_pct([r for r in recs if r["date"] < cut])
    att_drop = max(0.0, att_earlier - att_recent) if att_recent is not None and att_earlier is not None else 0.0

    percents = [s["percent"] for s in sorted(student["scores"], key=lambda s: s["date"])]
    avg = round(mean(percents), 1) if percents else None
    decline = 0.0
    if len(percents) >= 3:
        decline = max(0.0, mean(percents[:-2]) - mean(percents[-2:]))

    if att is None and avg is None:
        return None
    c_att = _clamp((90 - att) / 40) * 40 if att is not None else 0.0
    c_score = _clamp((65 - avg) / 35) * 40 if avg is not None else 0.0
    c_trend = _clamp(decline / 30) * 20 + _clamp(att_drop / 25) * 15
    risk = round(min(100.0, c_att + c_score + c_trend), 1)

    factors = []
    if att is not None and att < 75:
        factors.append(f"Attendance is {att}% over the last {WINDOW_DAYS} days")
    if att_drop >= 10:
        factors.append(f"Attendance fell from {att_earlier}% to {att_recent}% in the last two weeks")
    if avg is not None and avg < 55:
        factors.append(f"Average assessment score is {avg}%")
    if decline >= 10:
        factors.append(f"Latest scores are {round(decline)} points below earlier scores")

    if c_att >= 15 and c_score >= 15:
        action = "Combined plan: assign a mentor, schedule remedial sessions and contact the guardian about attendance."
    elif c_score >= c_att and c_score >= 10:
        action = "Assign a mentor and schedule remedial sessions for the weak topics."
    elif c_att >= 10:
        action = "Contact the guardian and agree an attendance improvement plan."
    else:
        action = "Check in with the student early: performance is trending down before it becomes a serious problem."

    return {"risk": risk, "attendancePct": att, "recentAttendancePct": att_recent, "earlierAttendancePct": att_earlier,
            "averageScorePct": avg, "scoreDeclinePoints": round(decline, 1), "factors": factors, "action": action}


def analyze(students, today=None):
    """students: [{id, enrollment_no, branch_id, attendance:[{date,status}], scores:[{date,percent}]}]
    Returns (recommendations, logs)."""
    today = today or date.today()
    recs, high, medium, judged = [], 0, 0, 0
    for st in students:
        a = assess(st, today)
        if a is None:
            continue
        judged += 1
        if a["risk"] >= HIGH:
            priority, high = "HIGH", high + 1
        elif a["risk"] >= MEDIUM:
            priority, medium = "MEDIUM", medium + 1
        else:
            continue
        label = "academic support recommended" if priority == "HIGH" else "early warning"
        details = f"Risk score {a['risk']}/100. " + ("; ".join(a["factors"]) + ". " if a["factors"] else "") + "Suggested action: " + a["action"]
        recs.append({
            "agentName": AGENT, "recommendationType": "STUDENT_SUPPORT",
            "title": f"{st['enrollment_no']}: {label}", "details": details, "priority": priority,
            "branchId": st["branch_id"], "targetBranchId": None, "studentId": st["id"],
            "actionType": "NONE", "actionPayload": None,
            "evidence": {"riskScore": a["risk"], **{k: a[k] for k in ("attendancePct", "recentAttendancePct", "earlierAttendancePct", "averageScorePct", "scoreDeclinePoints", "factors")}},
            "dedupeKey": f"SSG:{st['id']}",
        })
    recs.sort(key=lambda r: -r["evidence"]["riskScore"])
    logs = [{"agentName": AGENT, "activityType": "ANALYSIS_COMPLETED", "branchId": None,
             "description": f"Analysed {judged} active students: {high} high-risk, {medium} early-warning"}]
    return recs, logs


def risk_flag(student, as_of):
    """True if the student would have been flagged (risk >= MEDIUM) as of the given date."""
    view = {**student, "scores": [x for x in student["scores"] if x["date"] <= as_of],
            "attendance": [r for r in student["attendance"] if r["date"] <= as_of]}
    a = assess(view, as_of)
    return a is not None and a["risk"] >= MEDIUM


def support_shares(students, today, lookback_days=14):
    """Per branch: share of active students needing support now versus lookback_days ago."""
    out = {}
    for st in students:
        b = out.setdefault(st["branch_id"], {"n": 0, "nowCount": 0, "beforeCount": 0})
        b["n"] += 1
        b["nowCount"] += 1 if risk_flag(st, today) else 0
        b["beforeCount"] += 1 if risk_flag(st, today - timedelta(days=lookback_days)) else 0
    for b in out.values():
        b["now"], b["before"] = b["nowCount"] / b["n"], b["beforeCount"] / b["n"]
    return out
