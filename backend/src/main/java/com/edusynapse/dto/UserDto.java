package com.edusynapse.dto;

import com.edusynapse.entity.Role;
import jakarta.validation.constraints.*;
import java.time.LocalDateTime;

public final class UserDto {
    private UserDto() {}
    /** password is required when creating a user and optional when editing (blank = keep the current one). */
    public record Request(
        @NotBlank(message = "Name is required") @Size(max = 100) String name,
        @NotBlank(message = "Email is required") @Email(message = "Enter a valid email") @Size(max = 150) String email,
        @NotNull(message = "Role is required") Role role,
        Long branchId,
        @NotNull(message = "Status is required") Boolean active,
        @Size(max = 72, message = "Password must be at most 72 characters") String password) {}
    public record Response(Long id, String name, String email, Role role, Long branchId, String branchName, boolean active, LocalDateTime createdAt) {}
}
