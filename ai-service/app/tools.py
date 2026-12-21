"""Read-only data tools the agents use. Agents never write to the database: they only propose.
Approval and execution happen in the Spring Boot backend, which owns all writes."""
from datetime import date, timedelta

from .core.util import add_months, first_of_month

import pymysql

ATTENDANCE_DAYS = 42        # 28-day window plus 14 days of look-back for the support-trend comparison
SCORE_DAYS = 180


class DbTools:
    def __init__(self, settings):
        self.s = settings

    def _query(self, sql, params=()):
        conn = pymysql.connect(host=self.s.db_host, port=self.s.db_port, user=self.s.db_user, password=self.s.db_password,
                               database=self.s.db_name, cursorclass=pymysql.cursors.DictCursor,
                               connect_timeout=5, read_timeout=30, autocommit=True)
        try:
            with conn.cursor() as cur:
                cur.execute(sql, params)
                return list(cur.fetchall())
        finally:
            conn.close()

    def active_students(self, today=None):
        today = today or date.today()
        students = {r["id"]: {**r, "attendance": [], "scores": []} for r in self._query(
            "SELECT id, enrollment_no, branch_id FROM students WHERE status = 'ACTIVE'")}
        for r in self._query("SELECT student_id, attendance_date, status FROM attendance WHERE attendance_date >= %s",
                             (today - timedelta(days=ATTENDANCE_DAYS),)):
            if r["student_id"] in students:
                students[r["student_id"]]["attendance"].append({"date": r["attendance_date"], "status": r["status"]})
        for r in self._query("SELECT student_id, assessed_on, score, max_score FROM assessments "
                             "WHERE score IS NOT NULL AND max_score > 0 AND assessed_on IS NOT NULL AND assessed_on >= %s",
                             (today - timedelta(days=SCORE_DAYS),)):
            if r["student_id"] in students:
                students[r["student_id"]]["scores"].append({"date": r["assessed_on"], "percent": float(r["score"]) * 100.0 / float(r["max_score"])})
        return list(students.values())

    def branches(self):
        return [{"id": r["id"], "name": r["name"], "capacity": int(r["capacity"]), "active_students": int(r["active_students"]), "faculty_count": int(r["faculty_count"])}
                for r in self._query(
                    "SELECT b.id, b.name, b.capacity, "
                    "(SELECT COUNT(*) FROM students s WHERE s.branch_id = b.id AND s.status = 'ACTIVE') AS active_students, "
                    "(SELECT COUNT(*) FROM faculty f WHERE f.branch_id = b.id AND f.status = 'ACTIVE') AS faculty_count "
                    "FROM branches b WHERE b.status = 'ACTIVE'")]

    def resources(self):
        return [{"id": r["id"], "branch_id": r["branch_id"], "resource_type": r["resource_type"], "name": r["name"],
                 "quantity": int(r["quantity"]), "available_quantity": int(r["available_quantity"])}
                for r in self._query("SELECT id, branch_id, resource_type, name, quantity, available_quantity FROM resources WHERE status = 'AVAILABLE'")]

    # ---- milestone 3-4 tools ----
    def applications(self, today=None):
        today = today or date.today()
        return self._query("SELECT branch_id, course_id, status, applied_on FROM admissions WHERE applied_on >= %s", (today - timedelta(days=400),))

    def expenses(self, today=None):
        today = today or date.today()
        return [{**r, "amount": float(r["amount"])} for r in self._query(
            "SELECT branch_id, category, amount, expense_date FROM expenses WHERE expense_date >= %s", (today - timedelta(days=250),))]

    def snapshots(self, today=None):
        today = today or date.today()
        rows = self._query("SELECT branch_id, snapshot_date, attendance_pct, avg_score_pct, students_per_faculty, resource_availability_pct "
                           "FROM branch_kpi_snapshots WHERE snapshot_date >= %s", (today - timedelta(days=200),))
        return [{k: (float(v) if k not in ("branch_id", "snapshot_date") and v is not None else v) for k, v in r.items()} for r in rows]

    def decided_recommendations(self):
        return self._query("SELECT id, branch_id, recommendation_type, status, decided_at FROM ai_recommendations "
                           "WHERE status IN ('APPROVED', 'EXECUTED') AND outcome_status IS NULL AND decided_at IS NOT NULL")

    def feedback_stats(self):
        rows = self._query("SELECT recommendation_type AS t, "
                           "SUM(CASE WHEN status IN ('APPROVED', 'EXECUTED') THEN 1 ELSE 0 END) AS approved, "
                           "SUM(CASE WHEN status IN ('APPROVED', 'EXECUTED', 'REJECTED') THEN 1 ELSE 0 END) AS decided "
                           "FROM ai_recommendations GROUP BY recommendation_type")
        return {r["t"]: {"approved": int(r["approved"] or 0), "decided": int(r["decided"] or 0)} for r in rows}

    def simulation_baseline(self, branch_id, today=None):
        """Real figures of one branch for the digital twin, or None if the branch does not exist."""
        today = today or date.today()
        b = self._query("SELECT id, name, capacity FROM branches WHERE id = %s", (branch_id,))
        if not b:
            return None
        active = self._query("SELECT COUNT(*) AS n FROM students WHERE branch_id = %s AND status = 'ACTIVE'", (branch_id,))[0]["n"]
        fac = self._query("SELECT COUNT(*) AS n FROM faculty WHERE branch_id = %s AND status = 'ACTIVE'", (branch_id,))[0]["n"]
        rooms = self._query("SELECT COALESCE(SUM(quantity), 0) AS n FROM resources WHERE branch_id = %s AND resource_type = 'CLASSROOM'", (branch_id,))[0]["n"]
        courses = self._query("SELECT c.id AS course_id, c.name, c.fee, c.duration_months, COUNT(s.id) AS students FROM enrollments e "
                              "JOIN students s ON s.id = e.student_id JOIN courses c ON c.id = e.course_id "
                              "WHERE e.status = 'ACTIVE' AND s.status = 'ACTIVE' AND s.branch_id = %s GROUP BY c.id, c.name, c.fee, c.duration_months", (branch_id,))
        start, end = add_months(first_of_month(today), -3), first_of_month(today)
        exp = self._query("SELECT category, SUM(amount) / 3 AS monthly FROM expenses WHERE branch_id = %s AND expense_date >= %s AND expense_date < %s GROUP BY category",
                          (branch_id, start, end))
        return {"branchId": b[0]["id"], "name": b[0]["name"], "capacity": int(b[0]["capacity"]), "activeStudents": int(active), "facultyCount": int(fac),
                "classrooms": int(rooms),
                "courses": [{"courseId": c["course_id"], "name": c["name"], "fee": float(c["fee"]), "durationMonths": int(c["duration_months"]), "students": int(c["students"])} for c in courses],
                "monthlyExpenses": {r["category"]: float(r["monthly"]) for r in exp}}
