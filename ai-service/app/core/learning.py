"""The learning loop of Branch Intelligence.

1. evaluate_outcomes: for recommendations the administrator approved at least 7 days ago, compare the branch KPI before the decision
   with the latest KPI snapshot and record whether things IMPROVED, stayed the SAME or WORSENED.
   (A branch-level KPI moves for many reasons, so this is evidence of association, not proof of cause.)
2. apply_feedback: when administrators have rejected most recommendations of one type (at least 5 decisions, under 30% approved),
   later recommendations of that type are shown one priority level lower, with a note saying why.
"""
from datetime import date, datetime, timedelta

MIN_DAYS = 7
MIN_DECISIONS, LOW_RATE = 5, 0.30
PRIORITY_DOWN = {"HIGH": "MEDIUM", "MEDIUM": "LOW", "LOW": "LOW"}
# recommendation type -> (snapshot field, direction: +1 higher is better / -1 lower is better, change that counts, label)
METRICS = {
    "STUDENT_SUPPORT": ("attendance_pct", 1, 2.0, "branch attendance %"),
    "FACULTY_REALLOCATION": ("students_per_faculty", -1, 0.3, "students per faculty"),
    "RESOURCE_TRANSFER": ("resource_availability_pct", 1, 2.0, "resource availability %"),
    "RESOURCE_PRESSURE": ("resource_availability_pct", 1, 2.0, "resource availability %"),
}


def _d(x):
    return x.date() if isinstance(x, datetime) else x


def evaluate_outcomes(decided, snapshots, today):
    """decided: [{id, branch_id, recommendation_type, decided_at, ...}]; snapshots: [{branch_id, snapshot_date, <metric fields>}]."""
    out = []
    for r in decided:
        spec = METRICS.get(r["recommendation_type"])
        if not spec or r.get("decided_at") is None or r.get("branch_id") is None:
            continue
        field, direction, threshold, label = spec
        decided_on = _d(r["decided_at"])
        if decided_on > today - timedelta(days=MIN_DAYS):
            continue
        mine = sorted([s for s in snapshots if s["branch_id"] == r["branch_id"] and s.get(field) is not None], key=lambda s: s["snapshot_date"])
        before = [s for s in mine if s["snapshot_date"] <= decided_on]
        after = [s for s in mine if s["snapshot_date"] >= decided_on + timedelta(days=MIN_DAYS)]
        if not before or not after:
            continue
        b, a = float(before[-1][field]), float(after[-1][field])
        change = (a - b) * direction
        status = "IMPROVED" if change >= threshold else "WORSENED" if change <= -threshold else "NO_CHANGE"
        out.append({"recommendationId": r["id"], "outcomeStatus": status,
                    "outcomeNote": f"{label.capitalize()} went from {b:g} to {a:g} between {before[-1]['snapshot_date']} and {after[-1]['snapshot_date']}"})
    return out


def apply_feedback(recs, stats):
    """stats: {recommendation_type: {"decided": n, "approved": m}}. Lowers priority for types that are mostly rejected. Returns how many changed."""
    changed = 0
    for r in recs:
        s = stats.get(r["recommendationType"])
        if not s or s["decided"] < MIN_DECISIONS or s["approved"] / s["decided"] >= LOW_RATE:
            continue
        new = PRIORITY_DOWN[r["priority"]]
        if new != r["priority"]:
            r["priority"] = new
            r["details"] += f" (Priority lowered: administrators approved only {s['approved']} of {s['decided']} similar recommendations.)"
            changed += 1
    return changed
