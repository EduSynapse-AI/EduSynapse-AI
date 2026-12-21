package com.edusynapse.controller;

import com.edusynapse.dto.AiDto;
import com.edusynapse.service.AiService;
import org.springframework.web.bind.annotation.*;
import java.util.List;

/** Read-only academic alerts for administrators and branch managers (a manager sees only their branch). */
@RestController
@RequestMapping("/api/alerts")
public class AlertController {
    private final AiService service;
    public AlertController(AiService service) { this.service = service; }

    @GetMapping("/students")
    public List<AiDto.RecommendationResponse> students() { return service.studentAlerts(); }
}
