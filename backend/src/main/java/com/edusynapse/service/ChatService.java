package com.edusynapse.service;

import com.edusynapse.dto.AiDto;
import com.edusynapse.dto.ChatDto;
import com.edusynapse.dto.ForecastDto;
import com.edusynapse.dto.ReportDto;
import com.edusynapse.entity.RecommendationStatus;
import com.edusynapse.entity.Role;
import com.edusynapse.entity.User;
import com.edusynapse.exception.ResourceNotFoundException;
import com.edusynapse.exception.ServiceUnavailableException;
import com.edusynapse.repository.UserRepository;
import com.edusynapse.util.CurrentUser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The assistant. SECURITY MODEL: this class decides what the model may know. It builds a "facts" snapshot from the same services (and the
 * same branch scoping) that protect the rest of the API, strips personal details (students appear only by enrollment number), and sends
 * only that snapshot to the AI service. The assistant can answer from the facts and nothing more, whatever the user types.
 */
@Service
public class ChatService {
    private static final Logger log = LoggerFactory.getLogger(ChatService.class);
    private static final int MAX_HISTORY = 6, MAX_TURN = 500;

    private final AiClient client;
    private final ReportService reports;
    private final AiService ai;
    private final ForecastService forecasts;
    private final UserRepository users;
    private final ChatRateLimiter limiter;
    private final String assistantName;

    public ChatService(AiClient client, ReportService reports, AiService ai, ForecastService forecasts, UserRepository users, ChatRateLimiter limiter,
                       @Value("${edusynapse.assistant.name:Syna}") String assistantName) {
        this.client = client; this.reports = reports; this.ai = ai; this.forecasts = forecasts; this.users = users; this.limiter = limiter; this.assistantName = assistantName;
    }

    public ChatDto.Response ask(ChatDto.Request req) {
        String email = CurrentUser.email();
        limiter.check(email);
        User u = users.findByEmailIgnoreCase(email).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("question", req.message().trim());
        body.put("history", cleanHistory(req.history()));
        body.put("facts", buildFacts(u));
        Map<String, Object> reply = client.chat(body);
        String answer = reply.get("answer") instanceof String x ? x : null;
        if (answer == null || answer.isBlank()) throw new ServiceUnavailableException("The assistant returned an empty answer. Please try again.");
        String source = reply.get("source") instanceof String y ? y : "rules";
        return new ChatDto.Response(answer, source, assistantName);
    }

    private List<Map<String, String>> cleanHistory(List<ChatDto.Turn> history) {
        List<Map<String, String>> out = new ArrayList<>();
        if (history == null) return out;
        for (ChatDto.Turn t : history.subList(Math.max(0, history.size() - MAX_HISTORY), history.size())) {
            if (t == null || t.text() == null || t.text().isBlank()) continue;
            String text = t.text().trim();
            out.add(Map.of("role", "assistant".equals(t.role()) ? "assistant" : "user", "text", text.length() > MAX_TURN ? text.substring(0, MAX_TURN) : text));
        }
        return out;
    }

    private Map<String, Object> buildFacts(User u) {
        boolean admin = u.getRole() == Role.ADMIN;
        boolean finance = admin || u.getRole() == Role.BRANCH_MANAGER;       // faculty never receive financial figures, alerts, forecasts or AI data
        Map<String, Object> f = new LinkedHashMap<>();
        f.put("assistant", assistantName);
        f.put("today", LocalDate.now().toString());
        String branch = u.getBranch() == null ? "all branches" : u.getBranch().getName();
        f.put("user", Map.of("role", u.getRole().name(), "branch", branch));
        f.put("scope", admin ? "all branches" : (u.getBranch() == null ? "no branch assigned" : branch));
        f.put("financeVisible", finance);

        safe("branch report", () -> {
            ReportDto.BranchReport rep = reports.branchReport();       // already limited to the user's branch by AccessScope
            List<Map<String, Object>> rows = new ArrayList<>();
            for (ReportDto.BranchRow r : rep.branches()) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("name", r.branchName()); m.put("city", r.city()); m.put("activeStudents", r.activeStudents()); m.put("capacity", r.capacity());
                m.put("capacityUtilizationPct", r.capacityUtilizationPct()); m.put("faculty", r.faculty()); m.put("studentsPerFaculty", r.studentsPerFaculty());
                m.put("attendancePct30d", r.attendancePct30d()); m.put("avgScorePct", r.avgScorePct()); m.put("applicationsLast12Months", r.applicationsLast12Months());
                m.put("admissionConversionPct", r.admissionConversionPct()); m.put("resourceAvailabilityPct", r.resourceAvailabilityPct());
                if (finance) {
                    m.put("estimatedMonthlyRevenue", r.estimatedMonthlyRevenue()); m.put("lastMonthExpenses", r.lastMonthExpenses());
                    m.put("estimatedMonthlyProfit", r.estimatedMonthlyProfit());
                }
                rows.add(m);
            }
            f.put("branches", rows);
            f.put("expensePeriod", rep.expensePeriod());
        });

        if (finance) {
            safe("student alerts", () -> {
                List<AiDto.RecommendationResponse> alerts = ai.studentAlerts();
                List<Map<String, Object>> top = new ArrayList<>();
                for (AiDto.RecommendationResponse a : alerts.stream().limit(8).toList()) {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("student", a.enrollmentNo());                 // enrollment number only: no names reach the model
                    m.put("priority", a.priority().name());
                    m.put("branch", a.branchName());
                    if (a.evidence() != null && a.evidence().get("factors") instanceof List<?> fs && !fs.isEmpty()) m.put("reason", String.valueOf(fs.get(0)));
                    top.add(m);
                }
                f.put("alerts", Map.of("count", alerts.size(), "top", top));
            });
            safe("forecast", () -> {
                ForecastDto.View v = forecasts.view(null);               // scoped to the user's branch for managers
                List<Map<String, Object>> recent = new ArrayList<>();
                List<ForecastDto.HistoryPoint> h = v.history();
                for (ForecastDto.HistoryPoint p : h.subList(Math.max(0, h.size() - 3), h.size()))
                    recent.add(Map.of("month", p.period().toString().substring(0, 7), "applications", p.applications()));
                List<Map<String, Object>> next = new ArrayList<>();
                for (ForecastDto.ForecastPoint p : v.forecast())
                    next.add(Map.of("month", p.period().toString().substring(0, 7), "predictedApplications", p.predictedApplications(),
                            "lower", p.lowerApplications(), "upper", p.upperApplications()));
                f.put("forecast", Map.of("scope", v.branchName(), "recent", recent, "next3", next, "method", v.method()));
            });
        }

        if (admin) {
            safe("AI overview", () -> {
                AiDto.Overview o = ai.overview();
                List<Map<String, Object>> top = new ArrayList<>();
                for (AiDto.RecommendationResponse r : ai.list(RecommendationStatus.PENDING, null, null).stream().limit(5).toList())
                    top.add(Map.of("title", r.title(), "priority", r.priority().name(), "type", r.recommendationType()));
                f.put("ai", Map.of("pending", o.pending(), "highPriorityPending", o.highPriorityPending(), "top", top));
            });
        }
        return f;
    }

    /** One missing piece of context must not break the whole chat; the assistant simply will not know that topic. */
    private void safe(String what, Runnable r) {
        try { r.run(); } catch (RuntimeException e) { log.warn("Assistant context '{}' unavailable: {}", what, e.getMessage()); }
    }
}
