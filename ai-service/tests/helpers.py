"""Shared builders for tests."""
from datetime import date, timedelta

from app.core.util import add_months, first_of_month, last_complete_months

TODAY = date(2026, 11, 20)


def applications(branch_id, counts, today=TODAY, rate=0.5, course=1):
    """counts = applications per complete month, oldest first (12 values for the full year)."""
    months = last_complete_months(today, len(counts))
    rows = []
    for m, n in zip(months, counts):
        for i in range(n):
            rows.append({"branch_id": branch_id, "course_id": course, "status": "ADMITTED" if i < round(n * rate) else "REJECTED", "applied_on": m.replace(day=min(1 + i, 27))})
    return rows


def expenses(branch_id, category, amounts, today=TODAY):
    months = last_complete_months(today, len(amounts))
    return [{"branch_id": branch_id, "category": category, "amount": a, "expense_date": m.replace(day=4)} for m, a in zip(months, amounts)]


def student(i, branch, att_ok, scores, today=TODAY, days=42):
    """att_ok: probability pattern as list of statuses cycled over the last `days` days."""
    att = [{"date": today - timedelta(days=d), "status": att_ok[d % len(att_ok)]} for d in range(days)]
    sc = [{"date": today - timedelta(days=(len(scores) - k) * 20), "percent": v} for k, v in enumerate(scores)]
    return {"id": i, "enrollment_no": f"S{i:03d}", "branch_id": branch, "attendance": att, "scores": sc}


GOOD = ["PRESENT"] * 9 + ["LATE"]
POOR = ["PRESENT", "ABSENT", "ABSENT", "PRESENT", "ABSENT"]

BRANCHES = [
    {"id": 1, "name": "Chennai", "capacity": 220, "active_students": 12, "faculty_count": 2},
    {"id": 2, "name": "Bengaluru", "capacity": 180, "active_students": 9, "faculty_count": 3},
    {"id": 3, "name": "Hyderabad", "capacity": 150, "active_students": 8, "faculty_count": 2},
    {"id": 4, "name": "Coimbatore", "capacity": 100, "active_students": 5, "faculty_count": 3},
    {"id": 5, "name": "Trichy", "capacity": 90, "active_students": 4, "faculty_count": 2},
]


def res(i, b, t, n, q, a):
    return {"id": i, "branch_id": b, "resource_type": t, "name": n, "quantity": q, "available_quantity": a}


RESOURCES = [res(1, 1, "PROJECTOR", "Projector", 6, 1), res(2, 4, "PROJECTOR", "Projector", 3, 3), res(3, 1, "COMPUTER", "Desktop Computer", 60, 8),
             res(4, 4, "COMPUTER", "Desktop Computer", 30, 24), res(5, 1, "LAB", "Computer Lab", 4, 0), res(6, 4, "LAB", "Computer Lab", 3, 3)]

TREND = {1: [6, 7, 8, 9, 9, 10, 12, 13, 14, 16, 17, 18], 2: [12, 11, 13, 12, 12, 13, 11, 12, 13, 12, 12, 13],
         3: [16, 16, 15, 14, 13, 12, 10, 9, 8, 7, 6, 5], 4: [5, 5, 6, 5, 4, 5, 5, 6, 5, 5, 4, 5], 5: [7, 7, 6, 6, 5, 5, 4, 4, 3, 2, 2, 1]}


def all_applications():
    rows = []
    for b, counts in TREND.items():
        rows += applications(b, counts)
    return rows
