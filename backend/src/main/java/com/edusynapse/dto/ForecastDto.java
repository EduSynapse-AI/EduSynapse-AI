package com.edusynapse.dto;

import java.time.LocalDate;
import java.util.List;

public final class ForecastDto {
    private ForecastDto() {}
    public record HistoryPoint(LocalDate period, long applications, long admitted) {}
    public record ForecastPoint(LocalDate period, double predictedApplications, double lowerApplications, double upperApplications, double predictedAdmissions) {}
    public record CourseOutlook(Long courseId, String courseName, double nextThreeMonthsApplications) {}
    /** branchId null = whole network. */
    public record View(Long branchId, String branchName, List<HistoryPoint> history, List<ForecastPoint> forecast, List<CourseOutlook> courses, String method) {}
}
