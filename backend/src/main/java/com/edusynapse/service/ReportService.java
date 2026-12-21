package com.edusynapse.service;

import com.edusynapse.dto.ReportDto;
import com.edusynapse.entity.*;
import com.edusynapse.repository.*;
import com.edusynapse.security.AccessScope;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Comparator;
import java.util.List;
import java.util.OptionalDouble;

/** Branch-wise performance report. Figures are computed live from the operational data. */
@Service
@Transactional(readOnly = true)
public class ReportService {
    private final BranchRepository branches;
    private final StudentRepository students;
    private final FacultyRepository faculty;
    private final AttendanceRepository attendance;
    private final AssessmentRepository assessments;
    private final AdmissionRepository admissions;
    private final ResourceRepository resources;
    private final ExpenseRepository expenses;
    private final EnrollmentRepository enrollments;
    private final AccessScope access;

    public ReportService(BranchRepository branches, StudentRepository students, FacultyRepository faculty, AttendanceRepository attendance,
                         AssessmentRepository assessments, AdmissionRepository admissions, ResourceRepository resources, ExpenseRepository expenses,
                         EnrollmentRepository enrollments, AccessScope access) {
        this.branches = branches; this.students = students; this.faculty = faculty; this.attendance = attendance; this.assessments = assessments;
        this.admissions = admissions; this.resources = resources; this.expenses = expenses; this.enrollments = enrollments; this.access = access;
    }

    public ReportDto.BranchReport branchReport() {
        Long scope = access.branchId();
        LocalDate today = LocalDate.now();
        YearMonth lastMonth = YearMonth.from(today).minusMonths(1);
        List<Branch> bl = branches.findAll().stream().filter(b -> scope == null || scope.equals(b.getId())).sorted(Comparator.comparing(Branch::getName)).toList();

        List<Student> allStudents = students.findAll();
        List<Faculty> allFaculty = faculty.findAll();
        List<Attendance> att = attendance.search(null, scope, today.minusDays(29), today);
        List<Assessment> asm = assessments.search("", null, scope, null);
        List<Admission> adm = admissions.search("", scope, null, null);
        List<Resource> res = resources.search("", scope, null);
        List<Expense> exp = expenses.search("", scope, null);
        List<Enrollment> enr = enrollments.findAll();

        List<ReportDto.BranchRow> rows = bl.stream().map(b -> {
            long active = allStudents.stream().filter(s -> s.getBranch().getId().equals(b.getId()) && s.getStatus() == StudentStatus.ACTIVE).count();
            long fac = allFaculty.stream().filter(f -> f.getBranch().getId().equals(b.getId()) && f.getStatus() == Status.ACTIVE).count();

            List<Attendance> myAtt = att.stream().filter(a -> a.getStudent().getBranch().getId().equals(b.getId())).toList();
            boolean hasAtt = myAtt.stream().anyMatch(a -> a.getStatus() != AttendanceStatus.EXCUSED);

            OptionalDouble avg = asm.stream().filter(a -> a.getStudent().getBranch().getId().equals(b.getId()) && a.getScore() != null
                    && a.getMaxScore().signum() > 0 && a.getAssessedOn() != null && !a.getAssessedOn().isBefore(today.minusDays(180)))
                    .mapToDouble(a -> a.getScore().doubleValue() * 100 / a.getMaxScore().doubleValue()).average();

            List<Admission> myAdm = adm.stream().filter(a -> a.getBranch().getId().equals(b.getId()) && !a.getAppliedOn().isBefore(today.minusMonths(12))).toList();
            long admitted = myAdm.stream().filter(a -> a.getStatus() == AdmissionStatus.ADMITTED).count();

            int qty = res.stream().filter(r -> r.getBranch().getId().equals(b.getId())).mapToInt(Resource::getQuantity).sum();
            int free = res.stream().filter(r -> r.getBranch().getId().equals(b.getId())).mapToInt(Resource::getAvailableQuantity).sum();

            double revenue = enr.stream().filter(e -> e.getStatus() == EnrollmentStatus.ACTIVE && e.getStudent().getStatus() == StudentStatus.ACTIVE
                    && e.getStudent().getBranch().getId().equals(b.getId()))
                    .mapToDouble(e -> e.getCourse().getFee().doubleValue() / Math.max(1, e.getCourse().getDurationMonths())).sum();
            double spent = exp.stream().filter(e -> e.getBranch().getId().equals(b.getId()) && YearMonth.from(e.getExpenseDate()).equals(lastMonth))
                    .map(Expense::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add).doubleValue();

            return new ReportDto.BranchRow(b.getId(), b.getName(), b.getCity(), active, b.getCapacity(),
                    b.getCapacity() > 0 ? r1(active * 100.0 / b.getCapacity()) : null, fac, fac > 0 ? Math.round(active * 100.0 / fac) / 100.0 : null,
                    hasAtt ? com.edusynapse.util.AttendanceMath.percentage(myAtt) : null, avg.isPresent() ? r1(avg.getAsDouble()) : null,
                    myAdm.size(), myAdm.isEmpty() ? null : r1(admitted * 100.0 / myAdm.size()), qty > 0 ? r1(free * 100.0 / qty) : null,
                    Math.round(revenue), Math.round(spent), Math.round(revenue - spent));
        }).toList();
        return new ReportDto.BranchReport(today.toString(), lastMonth.toString(), rows);
    }

    private static double r1(double v) { return Math.round(v * 10.0) / 10.0; }
}
