package com.edusynapse.dto;

import com.edusynapse.entity.ExpenseCategory;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;

public final class ExpenseDto {
    private ExpenseDto() {}
    public record Request(
        @NotNull(message = "Branch is required") Long branchId,
        @NotNull(message = "Category is required") ExpenseCategory category,
        @NotNull(message = "Amount is required") @DecimalMin(value = "0.0", message = "Amount cannot be negative") @Digits(integer = 10, fraction = 2) BigDecimal amount,
        @NotNull(message = "Date is required") @PastOrPresent(message = "Date cannot be in the future") LocalDate expenseDate,
        @Size(max = 255) String description) {}
    public record Response(Long id, Long branchId, String branchName, ExpenseCategory category, BigDecimal amount, LocalDate expenseDate, String description) {}
}
