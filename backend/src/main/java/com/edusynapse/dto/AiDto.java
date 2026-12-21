package com.edusynapse.dto;

import com.edusynapse.entity.Priority;
import com.edusynapse.entity.RecommendationStatus;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public final class AiDto {
    private AiDto() {}

    // ---- wire format of the Python AI service (/analyze) ----
    public record AnalyzeRequest(List<String> agents) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record PyRecommendation(String agentName, String recommendationType, String title, String details, String priority,
                                   Long branchId, Long targetBranchId, Long studentId, String actionType,
                                   Map<String, Object> actionPayload, Map<String, Object> evidence, String dedupeKey) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record PyLog(String agentName, String activityType, String description, Long branchId) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record PyForecast(Long branchId, Long courseId, LocalDate periodStart, Double predictedApplications, Double lowerApplications,
                             Double upperApplications, Double predictedAdmissions, String method) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record PyKpi(Long branchId, LocalDate snapshotDate, Integer activeStudents, Double attendancePct, Double avgScorePct,
                        Double capacityUtilizationPct, Double studentsPerFaculty, Double admissionConversionPct, Double resourceAvailabilityPct) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record PyOutcome(Long recommendationId, String outcomeStatus, String outcomeNote) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record PyResponse(String runId, List<PyRecommendation> recommendations, List<PyLog> logs, boolean llmUsed, String engine,
                             List<PyForecast> forecasts, List<PyKpi> snapshots, List<PyOutcome> outcomes) {}

    // ---- public API ----
    public record RunRequest(List<String> agents) {}
    public record RunResult(String runId, int created, int skippedDuplicates, int rejectedInvalid, boolean llmUsed, String engine, int forecastsStored, int outcomesEvaluated) {}
    public record DecisionRequest(@Size(max = 255, message = "Note must be at most 255 characters") String note) {}
    public record RecommendationResponse(Long id, String agentName, String recommendationType, String title, String details,
                                         Map<String, Object> evidence, Priority priority, RecommendationStatus status, String actionType,
                                         Long branchId, String branchName, Long targetBranchId, String targetBranchName,
                                         Long studentId, String studentName, String enrollmentNo,
                                         String decidedBy, LocalDateTime decidedAt, String decisionNote, LocalDateTime createdAt,
                                         String outcomeStatus, String outcomeNote, LocalDateTime outcomeEvaluatedAt) {}
    public record Overview(long pending, long approved, long executed, long rejected, long highPriorityPending, LocalDateTime lastRunAt) {}
    public record LearningStat(String recommendationType, long pending, long approved, long executed, long rejected, long improved, long noChange, long worsened,
                               Double approvalRatePct) {}
}
