package com.edusynapse.dto;

import java.util.List;

public final class ReportDto {
    private ReportDto() {}
    public record BranchRow(Long branchId, String branchName, String city, long activeStudents, int capacity, Double capacityUtilizationPct, long faculty,
                            Double studentsPerFaculty, Double attendancePct30d, Double avgScorePct, long applicationsLast12Months,
                            Double admissionConversionPct, Double resourceAvailabilityPct, double estimatedMonthlyRevenue,
                            double lastMonthExpenses, double estimatedMonthlyProfit) {}
    public record BranchReport(String generatedOn, String expensePeriod, List<BranchRow> branches) {}
}
