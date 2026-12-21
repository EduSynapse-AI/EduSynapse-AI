package com.edusynapse.service;

import com.edusynapse.dto.ForecastDto;
import com.edusynapse.entity.Admission;
import com.edusynapse.entity.AdmissionStatus;
import com.edusynapse.entity.Branch;
import com.edusynapse.entity.Forecast;
import com.edusynapse.exception.ResourceNotFoundException;
import com.edusynapse.repository.AdmissionRepository;
import com.edusynapse.repository.BranchRepository;
import com.edusynapse.repository.ForecastRepository;
import com.edusynapse.security.AccessScope;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.*;

/** Read side of the Forecast Agent: last 12 complete months of applications plus the stored forecast. */
@Service
@Transactional(readOnly = true)
public class ForecastService {
    private final ForecastRepository forecasts;
    private final AdmissionRepository admissions;
    private final BranchRepository branches;
    private final AccessScope access;

    public ForecastService(ForecastRepository forecasts, AdmissionRepository admissions, BranchRepository branches, AccessScope access) {
        this.forecasts = forecasts; this.admissions = admissions; this.branches = branches; this.access = access;
    }

    /** branchId null = the whole network (administrators only; others always get their own branch). */
    public ForecastDto.View view(Long branchId) {
        Long scope = access.branchId();
        if (scope != null) branchId = scope;
        Branch b = branchId == null ? null : branches.findById(branchId).orElseThrow(() -> new ResourceNotFoundException("Branch " + scope + " not found"));
        List<Admission> apps = admissions.search("", branchId, null, null);

        YearMonth cur = YearMonth.now();
        List<ForecastDto.HistoryPoint> history = new ArrayList<>();
        for (int k = 12; k >= 1; k--) {
            YearMonth ym = cur.minusMonths(k);
            long n = apps.stream().filter(a -> YearMonth.from(a.getAppliedOn()).equals(ym)).count();
            long adm = apps.stream().filter(a -> YearMonth.from(a.getAppliedOn()).equals(ym) && a.getStatus() == AdmissionStatus.ADMITTED).count();
            history.add(new ForecastDto.HistoryPoint(ym.atDay(1), n, adm));
        }

        List<Forecast> rows = branchId != null ? forecasts.findByBranchIdOrderByPeriodStart(branchId) : forecasts.findByBranchIsNotNullAndCourseIsNullOrderByPeriodStart();
        // Network view: sum the branch forecasts per month (the summed band is a conservative, wider band)
        Map<LocalDate, double[]> byPeriod = new TreeMap<>();
        String method = "linear-trend";
        for (Forecast f : rows) {
            double[] a = byPeriod.computeIfAbsent(f.getPeriodStart(), k -> new double[4]);
            a[0] += f.getPredictedApplications().doubleValue(); a[1] += f.getLowerApplications().doubleValue();
            a[2] += f.getUpperApplications().doubleValue(); a[3] += f.getPredictedAdmissions().doubleValue();
            method = f.getMethod();
        }
        List<ForecastDto.ForecastPoint> forecast = new ArrayList<>();
        byPeriod.forEach((p, a) -> forecast.add(new ForecastDto.ForecastPoint(p, round(a[0]), round(a[1]), round(a[2]), round(a[3]))));

        List<ForecastDto.CourseOutlook> courses = new ArrayList<>();
        if (branchId == null) {
            Map<Long, double[]> byCourse = new LinkedHashMap<>();
            Map<Long, String> names = new HashMap<>();
            for (Forecast f : forecasts.findByBranchIsNullAndCourseIsNotNullOrderByPeriodStart()) {
                byCourse.computeIfAbsent(f.getCourse().getId(), k -> new double[1])[0] += f.getPredictedApplications().doubleValue();
                names.put(f.getCourse().getId(), f.getCourse().getName());
            }
            byCourse.forEach((id, a) -> courses.add(new ForecastDto.CourseOutlook(id, names.get(id), round(a[0]))));
            courses.sort(Comparator.comparingDouble(ForecastDto.CourseOutlook::nextThreeMonthsApplications).reversed());
        }
        return new ForecastDto.View(branchId, b == null ? "All branches" : b.getName(), history, forecast, courses, method);
    }

    private static double round(double v) { return Math.round(v * 10.0) / 10.0; }
}
