package com.edusynapse.dto;

import jakarta.validation.constraints.*;
import java.time.LocalDateTime;
import java.util.Map;

public final class SimulationDto {
    private SimulationDto() {}
    public record Request(
        @NotBlank(message = "Scenario name is required") @Size(max = 150) String name,
        @NotBlank(message = "Scenario type is required") String scenarioType,
        @NotNull(message = "Branch is required") Long branchId,
        Map<String, Object> params) {}
    public record Response(Long id, String name, String scenarioType, Long branchId, String branchName, String createdBy, LocalDateTime createdAt,
                           Map<String, Object> params, Map<String, Object> result) {}
}
