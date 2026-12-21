import unittest
from datetime import date

from app.core import branch_intelligence as bi, forecast as fc, institution_guardian as ig, learning, simulation, student_guardian as sg
from app.core.util import add_months, first_of_month, linear_fit, monthly_counts
from tests.helpers import (BRANCHES, GOOD, POOR, RESOURCES, TODAY, TREND, all_applications, applications, expenses, student)


class UtilTests(unittest.TestCase):
    def test_add_months_wraps_year(self):
        self.assertEqual(add_months(date(2026, 11, 20), 3), date(2027, 2, 1))
        self.assertEqual(add_months(date(2026, 1, 5), -2), date(2025, 11, 1))

    def test_monthly_counts_excludes_current_month(self):
        dates = [date(2026, 10, 3), date(2026, 10, 9), date(2026, 9, 1), date(2026, 11, 2)]
        c = monthly_counts(dates, TODAY, months=3)
        self.assertEqual(c, [0, 1, 2])          # Aug, Sep, Oct 2026; November (current) ignored

    def test_linear_fit_exact_line(self):
        slope, intercept, sd = linear_fit([2, 4, 6, 8])
        self.assertAlmostEqual(slope, 2.0); self.assertAlmostEqual(intercept, 2.0); self.assertAlmostEqual(sd, 0.0)


class ForecastTests(unittest.TestCase):
    def test_exact_trend_is_extended(self):
        out = fc.forecast_series([2, 4, 6, 8, 10, 12, 14, 16])
        self.assertEqual([p for p, _, _ in out], [18.0, 20.0, 22.0])
        self.assertTrue(all(lo == p == hi for p, lo, hi in out))

    def test_too_little_history(self):
        self.assertIsNone(fc.forecast_series([5, 6, 7]))

    def test_never_negative_and_band_orders(self):
        for p, lo, hi in fc.forecast_series([9, 7, 6, 4, 3, 2, 1, 0, 0, 0]):
            self.assertGreaterEqual(lo, 0); self.assertLessEqual(lo, p); self.assertLessEqual(p, hi)

    def test_analyze_rising_branch(self):
        r = fc.analyze(BRANCHES, all_applications(), TODAY)
        mine = [f for f in r["forecasts"] if f["branchId"] == 1]
        self.assertEqual([f["periodStart"] for f in mine], ["2026-11-01", "2026-12-01", "2027-01-01"])
        self.assertGreater(mine[0]["predictedApplications"], 18)                      # rising from 18 in October
        rising = [x for x in r["recs"] if x["branchId"] == 1 and x["dedupeKey"] == "FA:UP:1"]
        self.assertEqual(len(rising), 1)
        self.assertEqual(rising[0]["recommendationType"], "DEMAND_FORECAST")
        self.assertEqual(len(r["projections"][1]), 3)

    def test_steady_and_falling_branches_not_flagged_as_rising(self):
        keys = {x["dedupeKey"] for x in fc.analyze(BRANCHES, all_applications(), TODAY)["recs"]}
        for b in (2, 3, 4, 5):
            self.assertNotIn(f"FA:UP:{b}", keys)

    def test_course_level_forecast_has_no_branch(self):
        rows = [f for f in fc.analyze(BRANCHES, all_applications(), TODAY)["forecasts"] if f["branchId"] is None]
        self.assertEqual({f["courseId"] for f in rows}, {1}); self.assertEqual(len(rows), 3)

    def test_capacity_risk(self):
        small = [{"id": 1, "name": "Tiny", "capacity": 40, "active_students": 30, "faculty_count": 2}]
        r = fc.analyze(small, applications(1, TREND[1], rate=0.9), TODAY)
        cap = [x for x in r["recs"] if x["dedupeKey"] == "FA:CAP:1"]
        self.assertEqual(len(cap), 1); self.assertEqual(cap[0]["priority"], "HIGH")


class InstitutionGuardianTests(unittest.TestCase):
    def setUp(self):
        self.f = fc.analyze(BRANCHES, all_applications(), TODAY)

    def test_declining_admissions(self):
        keys = {r["dedupeKey"]: r for r in ig.declining_admissions(BRANCHES, self.f["history"])}
        self.assertIn("IG:ADM:3", keys); self.assertIn("IG:ADM:5", keys)
        for b in (1, 2, 4):
            self.assertNotIn(f"IG:ADM:{b}", keys)
        self.assertEqual(keys["IG:ADM:5"]["priority"], "HIGH")

    def test_rising_support(self):
        support = {1: {"n": 10, "nowCount": 5, "beforeCount": 2, "now": 0.5, "before": 0.2}, 2: {"n": 10, "nowCount": 2, "beforeCount": 2, "now": 0.2, "before": 0.2},
                   3: {"n": 3, "nowCount": 3, "beforeCount": 0, "now": 1.0, "before": 0.0}}
        keys = {r["dedupeKey"] for r in ig.rising_support(BRANCHES, support)}
        self.assertEqual(keys, {"IG:SUP:1"})            # branch 2 unchanged, branch 3 has too few students to judge

    def test_faculty_shortage_uses_projection(self):
        keys = {r["dedupeKey"] for r in ig.faculty_shortage(BRANCHES, self.f["projections"])}
        self.assertIn("IG:FAC:1", keys)
        self.assertNotIn("IG:FAC:5", keys)

    def test_unusual_expense_flagged_but_normal_is_not(self):
        spike = expenses(2, "MAINTENANCE", [2000, 2100, 1950, 2050, 2000, 2020, 2000, 2010, 1990, 2030, 2000, 8500])
        normal = expenses(1, "MAINTENANCE", [2000, 2100, 1950, 2050, 2000, 2020, 2000, 2010, 1990, 2030, 2000, 2150])
        recs = ig.unusual_expenses(BRANCHES, spike + normal, TODAY)
        self.assertEqual([r["dedupeKey"] for r in recs], ["IG:EXP:2:MAINTENANCE:2026-10-01"])
        self.assertEqual(recs[0]["priority"], "HIGH"); self.assertGreater(recs[0]["evidence"]["increasePct"], 200)

    def test_expense_needs_enough_history(self):
        self.assertEqual(ig.unusual_expenses(BRANCHES, expenses(2, "RENT", [100, 100, 900]), TODAY), [])

    def test_analyze_orders_by_priority(self):
        recs, logs = ig.analyze(BRANCHES, self.f["history"], self.f["projections"], {}, expenses(2, "MAINTENANCE", [2000] * 11 + [9000]), TODAY)
        pr = [r["priority"] for r in recs]
        self.assertEqual(pr, sorted(pr, key=lambda p: {"HIGH": 0, "MEDIUM": 1}[p]))
        self.assertIn("finding", logs[0]["description"])

    def test_support_shares_detects_a_worsening_branch(self):
        # 6 students, all fine until 14 days ago, then 3 stop attending
        studs = []
        for i in range(6):
            st = student(i, 1, GOOD, [80, 82, 85, 84])
            if i < 3:
                for r in st["attendance"]:
                    if (TODAY - r["date"]).days < 14:
                        r["status"] = "ABSENT"
            studs.append(st)
        s = sg.support_shares(studs, TODAY)[1]
        self.assertEqual((s["n"], s["beforeCount"]), (6, 0)); self.assertGreaterEqual(s["nowCount"], 3)


class BranchIntelligenceTests(unittest.TestCase):
    def setUp(self):
        branches = [{"id": 1, "name": "Alpha", "capacity": 100, "active_students": 4, "faculty_count": 2},
                    {"id": 2, "name": "Beta", "capacity": 100, "active_students": 4, "faculty_count": 1}]
        studs = [student(i, 1, GOOD, [85, 88, 90, 87]) for i in range(1, 5)] + [student(i, 2, POOR, [45, 50, 48, 52]) for i in range(5, 9)]
        apps = applications(1, [10] * 6, rate=0.8) + applications(2, [10] * 6, rate=0.4)
        res = [{"id": 1, "branch_id": 1, "resource_type": "LAB", "name": "L", "quantity": 4, "available_quantity": 3},
               {"id": 2, "branch_id": 2, "resource_type": "LAB", "name": "L", "quantity": 4, "available_quantity": 0}]
        self.recs, self.logs, self.kpis = bi.analyze(branches, studs, apps, res, TODAY)

    def test_kpis(self):
        a, b = self.kpis
        self.assertGreater(a["attendancePct"], 90); self.assertLess(b["attendancePct"], 60)
        self.assertEqual((a["studentsPerFaculty"], b["studentsPerFaculty"]), (2.0, 4.0))
        self.assertEqual((a["admissionConversionPct"], b["admissionConversionPct"]), (80.0, 40.0))
        self.assertEqual((a["resourceAvailabilityPct"], b["resourceAvailabilityPct"]), (75.0, 0.0))

    def test_recommendations_point_from_laggard_to_benchmark(self):
        self.assertEqual(len(self.recs), 3)                                         # attendance, score and conversion gaps
        for r in self.recs:
            self.assertEqual((r["branchId"], r["targetBranchId"]), (2, 1))
            self.assertEqual(r["recommendationType"], "BRANCH_PRACTICE")
            self.assertIn("Alpha", r["details"])
        self.assertEqual(len({r["dedupeKey"] for r in self.recs}), 3)

    def test_no_recommendation_when_branches_are_close(self):
        k = [{"branchId": 1, "name": "A", "attendancePct": 90.0, "avgScorePct": 70.0, "admissionConversionPct": 60.0, "studentsPerFaculty": 3, "resourceAvailabilityPct": 50, "capacityUtilizationPct": 10},
             {"branchId": 2, "name": "B", "attendancePct": 88.0, "avgScorePct": 68.0, "admissionConversionPct": 55.0, "studentsPerFaculty": 3, "resourceAvailabilityPct": 50, "capacityUtilizationPct": 10}]
        self.assertEqual(bi.practice_recommendations(k), [])

    def test_missing_metrics_are_tolerated(self):
        k = [{"branchId": 1, "name": "A", "attendancePct": None, "avgScorePct": None, "admissionConversionPct": None},
             {"branchId": 2, "name": "B", "attendancePct": None, "avgScorePct": None, "admissionConversionPct": None}]
        self.assertEqual(bi.practice_recommendations(k), [])


class LearningTests(unittest.TestCase):
    def snap(self, b, d, att=None, ratio=None, res=None):
        return {"branch_id": b, "snapshot_date": d, "attendance_pct": att, "avg_score_pct": None, "students_per_faculty": ratio, "resource_availability_pct": res}

    def rec(self, i, typ, decided, branch=1):
        return {"id": i, "branch_id": branch, "recommendation_type": typ, "decided_at": decided}

    def test_improved_worsened_and_unchanged(self):
        decided = [self.rec(1, "STUDENT_SUPPORT", date(2026, 11, 1)), self.rec(2, "STUDENT_SUPPORT", date(2026, 11, 1), branch=2),
                   self.rec(3, "STUDENT_SUPPORT", date(2026, 11, 1), branch=3)]
        snaps = [self.snap(1, date(2026, 10, 30), att=70), self.snap(1, date(2026, 11, 19), att=78),
                 self.snap(2, date(2026, 10, 30), att=80), self.snap(2, date(2026, 11, 19), att=70),
                 self.snap(3, date(2026, 10, 30), att=80), self.snap(3, date(2026, 11, 19), att=80.5)]
        got = {o["recommendationId"]: o["outcomeStatus"] for o in learning.evaluate_outcomes(decided, snaps, TODAY)}
        self.assertEqual(got, {1: "IMPROVED", 2: "WORSENED", 3: "NO_CHANGE"})

    def test_lower_is_better_for_faculty_ratio(self):
        out = learning.evaluate_outcomes([self.rec(1, "FACULTY_REALLOCATION", date(2026, 11, 1))],
                                         [self.snap(1, date(2026, 10, 31), ratio=6.0), self.snap(1, date(2026, 11, 19), ratio=4.5)], TODAY)
        self.assertEqual(out[0]["outcomeStatus"], "IMPROVED")

    def test_too_recent_or_no_baseline_or_unmeasurable_is_skipped(self):
        snaps = [self.snap(1, date(2026, 10, 30), att=70), self.snap(1, date(2026, 11, 19), att=90)]
        self.assertEqual(learning.evaluate_outcomes([self.rec(1, "STUDENT_SUPPORT", date(2026, 11, 18))], snaps, TODAY), [])
        self.assertEqual(learning.evaluate_outcomes([self.rec(1, "STUDENT_SUPPORT", date(2026, 11, 1))], [self.snap(1, date(2026, 11, 19), att=90)], TODAY), [])
        self.assertEqual(learning.evaluate_outcomes([self.rec(1, "DEMAND_FORECAST", date(2026, 11, 1))], snaps, TODAY), [])

    def test_feedback_lowers_priority_of_mostly_rejected_types(self):
        recs = [{"recommendationType": "BRANCH_PRACTICE", "priority": "MEDIUM", "details": "x"}, {"recommendationType": "STUDENT_SUPPORT", "priority": "HIGH", "details": "y"}]
        n = learning.apply_feedback(recs, {"BRANCH_PRACTICE": {"decided": 6, "approved": 1}, "STUDENT_SUPPORT": {"decided": 6, "approved": 5}})
        self.assertEqual(n, 1)
        self.assertEqual(recs[0]["priority"], "LOW"); self.assertIn("Priority lowered", recs[0]["details"]); self.assertEqual(recs[1]["priority"], "HIGH")

    def test_feedback_needs_enough_decisions(self):
        recs = [{"recommendationType": "BRANCH_PRACTICE", "priority": "MEDIUM", "details": "x"}]
        self.assertEqual(learning.apply_feedback(recs, {"BRANCH_PRACTICE": {"decided": 4, "approved": 0}}), 0)
        self.assertEqual(recs[0]["priority"], "MEDIUM")


BASE = {"branchId": 1, "name": "Chennai", "capacity": 200, "activeStudents": 100, "facultyCount": 20, "classrooms": 8,
        "courses": [{"courseId": 1, "name": "A", "fee": 12000, "durationMonths": 6, "students": 50},
                    {"courseId": 2, "name": "B", "fee": 6000, "durationMonths": 3, "students": 50}],
        "monthlyExpenses": {"SALARY": 60000, "RENT": 30000, "UTILITIES": 10000}}


class SimulationTests(unittest.TestCase):
    def test_baseline_metrics(self):
        r = simulation.simulate(BASE, "ADD_FACULTY", {"count": 1})
        b = r["baseline"]
        self.assertEqual((b["monthlyRevenue"], b["monthlyExpenses"], b["monthlyProfit"]), (200000.0, 100000.0, 100000.0))
        self.assertEqual((b["capacityUtilizationPct"], b["studentsPerFaculty"], b["profitMarginPct"]), (50.0, 5.0, 50.0))

    def test_fee_increase_with_elasticity(self):
        r = simulation.simulate(BASE, "FEE_CHANGE", {"changePercent": 10})
        self.assertEqual(r["scenario"]["students"], 92)                  # -8% students (elasticity -0.8)
        self.assertEqual(r["scenario"]["monthlyRevenue"], 202400.0)
        self.assertEqual(r["delta"]["monthlyRevenue"], 2400.0)

    def test_fee_change_single_course_and_inputs_not_mutated(self):
        before = [dict(c) for c in BASE["courses"]]
        r = simulation.simulate(BASE, "FEE_CHANGE", {"changePercent": -10, "courseId": 1, "elasticity": 0})
        self.assertEqual(r["scenario"]["students"], 100)
        self.assertEqual(r["scenario"]["monthlyRevenue"], 200000.0 - 50 * 200)       # only course A: 2000 -> 1800 per student
        self.assertEqual(BASE["courses"], before)

    def test_big_fee_rise_warns_about_enrolment_loss(self):
        self.assertTrue(simulation.simulate(BASE, "FEE_CHANGE", {"changePercent": 50})["warnings"])

    def test_new_course(self):
        r = simulation.simulate(BASE, "NEW_COURSE", {"courseName": "AI", "fee": 24000, "durationMonths": 6, "expectedStudents": 30})
        s = r["scenario"]
        self.assertEqual((s["students"], s["faculty"], s["monthlyRevenue"], s["monthlyExpenses"], s["monthlyProfit"]), (130, 22, 320000.0, 111000.0, 209000.0))

    def test_new_course_over_capacity_warns(self):
        r = simulation.simulate(BASE, "NEW_COURSE", {"fee": 12000, "durationMonths": 6, "expectedStudents": 150})
        self.assertTrue(any("exceed" in w for w in r["warnings"]))

    def test_add_faculty(self):
        r = simulation.simulate(BASE, "ADD_FACULTY", {"count": 2, "extraStudents": 10})
        s = r["scenario"]
        self.assertEqual((s["faculty"], s["students"], s["monthlyExpenses"], s["monthlyRevenue"], s["monthlyProfit"]), (22, 110, 106000.0, 220000.0, 114000.0))

    def test_add_classroom(self):
        s = simulation.simulate(BASE, "ADD_CLASSROOM", {"count": 2})["scenario"]
        self.assertEqual((s["capacity"], s["monthlyExpenses"], s["capacityUtilizationPct"]), (250, 116000.0, 40.0))

    def test_loss_warning(self):
        loss = {**BASE, "monthlyExpenses": {"SALARY": 196000}}      # profit 4000; one more classroom (8000) tips it into a loss
        self.assertTrue(any("loss" in w for w in simulation.simulate(loss, "ADD_CLASSROOM", {"count": 1})["warnings"]))

    def test_invalid_input_rejected(self):
        for t, p in [("NOPE", {}), ("FEE_CHANGE", {}), ("FEE_CHANGE", {"changePercent": 500}), ("NEW_COURSE", {"fee": -1, "durationMonths": 6, "expectedStudents": 5}),
                     ("ADD_FACULTY", {"count": 0}), ("ADD_CLASSROOM", {"count": "x"}), ("FEE_CHANGE", {"changePercent": 5, "courseId": 99})]:
            with self.assertRaises(ValueError, msg=f"{t} {p}"):
                simulation.simulate(BASE, t, p)

    def test_zero_students_does_not_crash(self):
        empty = {**BASE, "activeStudents": 0, "courses": []}
        r = simulation.simulate(empty, "ADD_FACULTY", {"count": 1, "extraStudents": 5})
        self.assertIsNone(r["baseline"]["profitMarginPct"])


if __name__ == "__main__":
    unittest.main()
