package com.edusynapse.controller;

import com.edusynapse.dto.AiDto;
import com.edusynapse.dto.DashboardDto;
import com.edusynapse.entity.RecommendationStatus;
import com.edusynapse.service.AiService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import java.util.List;

/** All endpoints are ADMIN-only (enforced in SecurityConfig). */
@RestController
@RequestMapping("/api/ai")
public class AiController {
    private final AiService service;
    public AiController(AiService service) { this.service = service; }

    @PostMapping("/run")
    public AiDto.RunResult run(@RequestBody(required = false) AiDto.RunRequest req) { return service.run(req == null ? null : req.agents()); }

    @GetMapping("/recommendations")
    public List<AiDto.RecommendationResponse> list(@RequestParam(required = false) RecommendationStatus status,
                                                   @RequestParam(required = false) String agent, @RequestParam(required = false) String type) {
        return service.list(status, agent, type);
    }

    @GetMapping("/recommendations/{id}")
    public AiDto.RecommendationResponse get(@PathVariable Long id) { return service.get(id); }

    @PostMapping("/recommendations/{id}/approve")
    public AiDto.RecommendationResponse approve(@PathVariable Long id, @Valid @RequestBody(required = false) AiDto.DecisionRequest req) {
        return service.approve(id, req == null ? null : req.note());
    }

    @PostMapping("/recommendations/{id}/reject")
    public AiDto.RecommendationResponse reject(@PathVariable Long id, @Valid @RequestBody(required = false) AiDto.DecisionRequest req) {
        return service.reject(id, req == null ? null : req.note());
    }

    @GetMapping("/overview")
    public AiDto.Overview overview() { return service.overview(); }

    @GetMapping("/learning")
    public List<AiDto.LearningStat> learning() { return service.learning(); }

    @GetMapping("/activities")
    public List<DashboardDto.ActivityItem> activities() { return service.agentActivities(); }
}
