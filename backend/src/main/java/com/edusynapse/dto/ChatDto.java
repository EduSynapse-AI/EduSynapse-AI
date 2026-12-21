package com.edusynapse.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;

public final class ChatDto {
    private ChatDto() {}
    /** role is "user" or "assistant". Only the last few turns are used. */
    public record Turn(@Size(max = 20) String role, @Size(max = 1000) String text) {}
    public record Request(@NotBlank(message = "Type a question") @Size(max = 500, message = "Keep the question under 500 characters") String message,
                          @Size(max = 20) List<@Valid Turn> history) {}
    /** source = "gemini" (AI wrote the answer) or "rules" (built-in answer engine). */
    public record Response(String answer, String source, String assistant) {}
}
