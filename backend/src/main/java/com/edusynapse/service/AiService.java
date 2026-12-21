package com.edusynapse.service;

import com.edusynapse.dto.AiDto;
import com.edusynapse.entity.*;
import com.edusynapse.exception.BadRequestException;
import com.edusynapse.exception.ConflictException;
import com.edusynapse.exception.ResourceNotFoundException;
import com.edusynapse.repository.*;
import com.edusynapse.security.AccessScope;
import com.edusynapse.util.CurrentUser;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.TreeMap;
import java.util.Map;
import java.util.Set;

/**
 * AI recommendation workflow: run the agents (via the Python service), store their proposals, and let an administrator
 * approve or reject each one. Only an approval can change data, and only through the vetted executors below.
 */
@Service
public class AiService {
    private static final Set<String> VALID_AGENTS = Set.of("FORECAST_AGENT", "STUDENT_SUCCESS_GUARDIAN", "BRANCH_COORDINATOR", "BRANCH_INTELLIGENCE", "INSTITUTION_GUARDIAN");
    private static final Set<String> OUTCOMES = Set.of("IMPROVED", "NO_CHANGE", "WORSENED");
    private static final Set<ResourceType> TRANSFERABLE = Set.of(ResourceType.PROJECTOR, ResourceType.COMPUTER, ResourceType.OTHER);
    private static final double RESERVE_RATIO = 0.30;      // the source branch must keep at least 30% of its units
    private static final int DEDUPE_DAYS = 7;

    private final AiClient client;
    private final AiRecommendationRepository repo;
    private final BranchRepository branches;
    private final StudentRepository students;
    private final ResourceRepository resources;
    private final UserRepository users;
    private final AgentActivityRepository activities;
    private final ActivityService activity;
    private final ObjectMapper mapper;
    private final TransactionTemplate tx;
    private final CourseRepository courseRepo;
    private final ForecastRepository forecastRepo;
    private final BranchKpiSnapshotRepository snapshotRepo;
    private final AccessScope access;

    public AiService(AiClient client, AiRecommendationRepository repo, BranchRepository branches, StudentRepository students,
                     ResourceRepository resources, UserRepository users, AgentActivityRepository activities,
                     ActivityService activity, ObjectMapper mapper, PlatformTransactionManager txManager,
                     CourseRepository courseRepo, ForecastRepository forecastRepo, BranchKpiSnapshotRepository snapshotRepo, AccessScope access) {
        this.courseRepo = courseRepo; this.forecastRepo = forecastRepo; this.snapshotRepo = snapshotRepo; this.access = access;
        this.client = client; this.repo = repo; this.branches = branches; this.students = students; this.resources = resources;
        this.users = users; this.activities = activities; this.activity = activity; this.mapper = mapper;
        this.tx = new TransactionTemplate(txManager);
    }

    // ------------------------------------------------------------------ run
    /** The HTTP call is made outside any database transaction; storing the results is one atomic transaction. */
    public AiDto.RunResult run(List<String> agents) {
        if (agents != null) {
            if (agents.isEmpty()) agents = null;
            else for (String a : agents) if (!VALID_AGENTS.contains(a)) throw new BadRequestException("Unknown agent: " + a);
        }
        AiDto.PyResponse resp = client.analyze(agents);
        return tx.execute(status -> persist(resp));
    }

    private AiDto.RunResult persist(AiDto.PyResponse resp) {
        int created = 0, skipped = 0, invalid = 0;
        LocalDateTime since = LocalDateTime.now().minusDays(DEDUPE_DAYS);
        for (AiDto.PyRecommendation p : resp.recommendations() == null ? List.<AiDto.PyRecommendation>of() : resp.recommendations()) {
            if (!valid(p)) { invalid++; continue; }
            String key = trim(p.dedupeKey(), 150);
            if (key != null && (repo.existsByDedupeKeyAndStatus(key, RecommendationStatus.PENDING) || repo.existsByDedupeKeyAndCreatedAtAfter(key, since))) { skipped++; continue; }
            AiRecommendation r = new AiRecommendation();
            r.setAgentName(p.agentName()); r.setRecommendationType(trim(p.recommendationType(), 40)); r.setTitle(trim(p.title(), 200));
            r.setDetails(trim(p.details(), 4000)); r.setPriority(parsePriority(p.priority()));
            r.setBranch(p.branchId() == null ? null : branches.findById(p.branchId()).orElse(null));
            r.setTargetBranch(p.targetBranchId() == null ? null : branches.findById(p.targetBranchId()).orElse(null));
            r.setStudent(p.studentId() == null ? null : students.findById(p.studentId()).orElse(null));
            r.setActionType(p.actionType() == null ? "NONE" : p.actionType());
            r.setEvidence(toJson(p.evidence())); r.setActionPayload(toJson(p.actionPayload()));
            r.setDedupeKey(key); r.setRunId(trim(resp.runId(), 40));
            repo.save(r);
            created++;
        }
        if (resp.logs() != null) {
            for (AiDto.PyLog l : resp.logs()) {
                if (l == null || l.description() == null) continue;
                String agent = l.agentName() != null && l.agentName().matches("[A-Z_]{1,60}") ? l.agentName() : "AI_SERVICE";
                Branch b = l.branchId() == null ? null : branches.findById(l.branchId()).orElse(null);
                activity.logAgent(agent, trim(l.activityType() == null ? "LOG" : l.activityType(), 60), l.description(), b);
            }
        }
        int forecastsStored = 0;
        if (resp.forecasts() != null && !resp.forecasts().isEmpty()) {
            forecastRepo.deleteAllInBatch();                       // the newest forecast replaces the previous one
            for (AiDto.PyForecast f : resp.forecasts()) {
                if (f == null || f.periodStart() == null || f.predictedApplications() == null || f.lowerApplications() == null
                        || f.upperApplications() == null || f.predictedAdmissions() == null) continue;
                Branch b = f.branchId() == null ? null : branches.findById(f.branchId()).orElse(null);
                Course c = f.courseId() == null ? null : courseRepo.findById(f.courseId()).orElse(null);
                if ((f.branchId() != null && b == null) || (f.courseId() != null && c == null)) continue;
                Forecast row = new Forecast();
                row.setRunId(trim(resp.runId(), 40)); row.setBranch(b); row.setCourse(c); row.setPeriodStart(f.periodStart());
                row.setPredictedApplications(dec(f.predictedApplications(), 1)); row.setLowerApplications(dec(f.lowerApplications(), 1));
                row.setUpperApplications(dec(f.upperApplications(), 1)); row.setPredictedAdmissions(dec(f.predictedAdmissions(), 1));
                row.setMethod(trim(f.method() == null ? "unknown" : f.method(), 40));
                forecastRepo.save(row);
                forecastsStored++;
            }
        }
        if (resp.snapshots() != null) {
            for (AiDto.PyKpi k : resp.snapshots()) {
                if (k == null || k.branchId() == null || k.snapshotDate() == null) continue;
                Branch b = branches.findById(k.branchId()).orElse(null);
                if (b == null) continue;
                BranchKpiSnapshot s = snapshotRepo.findByBranchIdAndSnapshotDate(b.getId(), k.snapshotDate()).orElseGet(BranchKpiSnapshot::new);
                s.setBranch(b); s.setSnapshotDate(k.snapshotDate()); s.setActiveStudents(k.activeStudents() == null ? 0 : k.activeStudents());
                s.setAttendancePct(dec(k.attendancePct(), 1)); s.setAvgScorePct(dec(k.avgScorePct(), 1));
                s.setCapacityUtilizationPct(dec(k.capacityUtilizationPct(), 1)); s.setStudentsPerFaculty(dec(k.studentsPerFaculty(), 2));
                s.setAdmissionConversionPct(dec(k.admissionConversionPct(), 1)); s.setResourceAvailabilityPct(dec(k.resourceAvailabilityPct(), 1));
                s.setRunId(trim(resp.runId(), 40));
                snapshotRepo.save(s);
            }
        }
        int outcomes = 0;
        if (resp.outcomes() != null) {
            for (AiDto.PyOutcome o : resp.outcomes()) {
                if (o == null || o.recommendationId() == null || !OUTCOMES.contains(o.outcomeStatus())) continue;
                AiRecommendation r = repo.findById(o.recommendationId()).orElse(null);
                if (r == null || r.getOutcomeStatus() != null) continue;
                r.setOutcomeStatus(o.outcomeStatus()); r.setOutcomeNote(trim(o.outcomeNote(), 255)); r.setOutcomeEvaluatedAt(LocalDateTime.now());
                repo.save(r);
                outcomes++;
            }
        }
        activity.logAgent("PLATFORM", "AI_RUN_STORED", CurrentUser.email() + ": stored " + created + " new recommendation(s), skipped " + skipped + " duplicate(s)", null);
        return new AiDto.RunResult(resp.runId(), created, skipped, invalid, resp.llmUsed(), resp.engine(), forecastsStored, outcomes);
    }

    /** Defensive check of AI output before anything is stored. */
    private boolean valid(AiDto.PyRecommendation p) {
        if (p == null || p.title() == null || p.title().isBlank() || p.recommendationType() == null) return false;
        if (p.agentName() == null || !VALID_AGENTS.contains(p.agentName())) return false;
        String type = p.actionType() == null ? "NONE" : p.actionType();
        if (type.equals("NONE")) return true;
        if (!type.equals("TRANSFER_RESOURCE")) return false;
        Map<String, Object> pl = p.actionPayload();
        return pl != null && pl.get("resourceId") instanceof Number && pl.get("toBranchId") instanceof Number
                && pl.get("quantity") instanceof Number && ((Number) pl.get("quantity")).intValue() > 0;
    }

    // ------------------------------------------------------------------ read
    @Transactional(readOnly = true)
    public List<AiDto.RecommendationResponse> list(RecommendationStatus status, String agent, String type) {
        return repo.search(status, blank(agent), blank(type)).stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public AiDto.RecommendationResponse get(Long id) { return toResponse(find(id)); }

    @Transactional(readOnly = true)
    public AiDto.Overview overview() {
        LocalDateTime last = activities.findFirstByAgentNameAndActivityTypeOrderByCreatedAtDesc("ORCHESTRATOR", "RUN_COMPLETED")
                .map(AgentActivity::getCreatedAt).orElse(null);
        return new AiDto.Overview(repo.countByStatus(RecommendationStatus.PENDING), repo.countByStatus(RecommendationStatus.APPROVED),
                repo.countByStatus(RecommendationStatus.EXECUTED), repo.countByStatus(RecommendationStatus.REJECTED),
                repo.countByStatusAndPriority(RecommendationStatus.PENDING, Priority.HIGH), last);
    }

    @Transactional(readOnly = true)
    public List<com.edusynapse.dto.DashboardDto.ActivityItem> agentActivities() {
        return activities.findTop50ByAgentNameNotOrderByCreatedAtDescIdDesc("PLATFORM").stream()
                .map(a -> new com.edusynapse.dto.DashboardDto.ActivityItem(a.getId(), a.getAgentName(), a.getActivityType(), a.getDescription(),
                        a.getBranch() == null ? null : a.getBranch().getName(), a.getCreatedAt())).toList();
    }

    /** Approval and outcome statistics per recommendation type: what the administrators accept and whether it helped. */
    @Transactional(readOnly = true)
    public List<AiDto.LearningStat> learning() {
        Map<String, long[]> m = new TreeMap<>();            // [pending, approved, executed, rejected, improved, noChange, worsened]
        for (Object[] row : repo.countByTypeAndStatus()) {
            long[] a = m.computeIfAbsent((String) row[0], k -> new long[7]);
            long n = (Long) row[2];
            switch ((RecommendationStatus) row[1]) {
                case PENDING -> a[0] += n;
                case APPROVED -> a[1] += n;
                case EXECUTED -> a[2] += n;
                case REJECTED -> a[3] += n;
            }
        }
        for (Object[] row : repo.countOutcomesByType()) {
            long[] a = m.computeIfAbsent((String) row[0], k -> new long[7]);
            long n = (Long) row[2];
            switch ((String) row[1]) {
                case "IMPROVED" -> a[4] += n;
                case "NO_CHANGE" -> a[5] += n;
                case "WORSENED" -> a[6] += n;
                default -> { }
            }
        }
        return m.entrySet().stream().map(e -> {
            long[] a = e.getValue();
            long decided = a[1] + a[2] + a[3];
            return new AiDto.LearningStat(e.getKey(), a[0], a[1], a[2], a[3], a[4], a[5], a[6], decided == 0 ? null : Math.round((a[1] + a[2]) * 1000.0 / decided) / 10.0);
        }).toList();
    }

    /** Student academic alerts for the signed-in user's branch(es): open Student Success Guardian recommendations. */
    @Transactional(readOnly = true)
    public List<AiDto.RecommendationResponse> studentAlerts() {
        Long scope = access.branchId();
        return repo.search(null, "STUDENT_SUCCESS_GUARDIAN", "STUDENT_SUPPORT").stream()
                .filter(r -> r.getStatus() == RecommendationStatus.PENDING || r.getStatus() == RecommendationStatus.APPROVED)
                .filter(r -> scope == null || (r.getBranch() != null && scope.equals(r.getBranch().getId())))
                .map(this::toResponse).toList();
    }

    // ------------------------------------------------------------------ decide
    @Transactional
    public AiDto.RecommendationResponse approve(Long id, String note) {
        AiRecommendation r = pending(find(id));
        if ("TRANSFER_RESOURCE".equals(r.getActionType())) {
            executeTransfer(r);
            r.setStatus(RecommendationStatus.EXECUTED);
        } else {
            r.setStatus(RecommendationStatus.APPROVED);     // advisory recommendation accepted; no system change
        }
        stamp(r, note);
        repo.save(r);
        activity.log("RECOMMENDATION_" + r.getStatus(), "Approved AI recommendation: " + r.getTitle(), r.getBranch());
        return toResponse(r);
    }

    @Transactional
    public AiDto.RecommendationResponse reject(Long id, String note) {
        AiRecommendation r = pending(find(id));
        r.setStatus(RecommendationStatus.REJECTED);
        stamp(r, note);
        repo.save(r);
        activity.log("RECOMMENDATION_REJECTED", "Rejected AI recommendation: " + r.getTitle(), r.getBranch());
        return toResponse(r);
    }

    private AiRecommendation pending(AiRecommendation r) {
        if (r.getStatus() != RecommendationStatus.PENDING) throw new ConflictException("This recommendation was already " + r.getStatus().name().toLowerCase());
        return r;
    }

    private void stamp(AiRecommendation r, String note) {
        r.setDecidedBy(users.findByEmailIgnoreCase(CurrentUser.email()).orElse(null));
        r.setDecidedAt(LocalDateTime.now());
        r.setDecisionNote(note == null || note.isBlank() ? null : note.trim());
    }

    /** Moves equipment between branches. Re-validates everything at execution time because data may have changed since the AI ran. */
    private void executeTransfer(AiRecommendation r) {
        Map<String, Object> p;
        try { p = mapper.readValue(r.getActionPayload(), new TypeReference<Map<String, Object>>() {}); }
        catch (Exception e) { throw new ConflictException("The action data of this recommendation is invalid"); }
        long resourceId = ((Number) p.get("resourceId")).longValue(), toBranchId = ((Number) p.get("toBranchId")).longValue();
        int qty = ((Number) p.get("quantity")).intValue();
        if (qty <= 0) throw new ConflictException("Invalid transfer quantity");
        Resource from = resources.findById(resourceId).orElseThrow(() -> new ConflictException("The source resource no longer exists. Re-run the analysis."));
        Branch to = branches.findById(toBranchId).orElseThrow(() -> new ConflictException("The receiving branch no longer exists. Re-run the analysis."));
        if (from.getBranch().getId().equals(toBranchId)) throw new ConflictException("Source and receiving branch are the same");
        if (!TRANSFERABLE.contains(from.getResourceType())) throw new ConflictException("Only equipment can be transferred, not rooms or labs");
        int reserve = (int) Math.ceil(RESERVE_RATIO * from.getQuantity());
        if (from.getAvailableQuantity() - qty < reserve)
            throw new ConflictException("The source branch no longer has enough free units (" + from.getAvailableQuantity() + " free, " + reserve + " must stay in reserve). Re-run the analysis.");
        from.setQuantity(from.getQuantity() - qty);
        from.setAvailableQuantity(from.getAvailableQuantity() - qty);
        Resource dest = resources.findByBranchIdAndResourceTypeAndNameIgnoreCase(toBranchId, from.getResourceType(), from.getName()).orElseGet(() -> {
            Resource n = new Resource();
            n.setBranch(to); n.setResourceType(from.getResourceType()); n.setName(from.getName()); n.setQuantity(0); n.setAvailableQuantity(0);
            n.setStatus(ResourceStatus.AVAILABLE);
            return n;
        });
        dest.setQuantity(dest.getQuantity() + qty);
        dest.setAvailableQuantity(dest.getAvailableQuantity() + qty);
        resources.save(from);
        resources.save(dest);
        activity.log("RESOURCE_TRANSFERRED", "Moved " + qty + " x " + from.getName() + " from " + from.getBranch().getName() + " to " + to.getName(), to);
    }

    // ------------------------------------------------------------------ helpers
    private AiRecommendation find(Long id) { return repo.findById(id).orElseThrow(() -> new ResourceNotFoundException("Recommendation " + id + " not found")); }

    private static Priority parsePriority(String s) {
        try { return s == null ? Priority.MEDIUM : Priority.valueOf(s.toUpperCase()); } catch (IllegalArgumentException e) { return Priority.MEDIUM; }
    }

    private static BigDecimal dec(Double v, int scale) {
        return v == null || v.isNaN() || v.isInfinite() ? null : BigDecimal.valueOf(v).setScale(scale, RoundingMode.HALF_UP);
    }

    private static String trim(String s, int max) { return s == null ? null : (s.length() > max ? s.substring(0, max) : s); }
    private static String blank(String s) { return s == null || s.isBlank() ? null : s.trim(); }

    private String toJson(Object o) {
        if (o == null) return null;
        try { return mapper.writeValueAsString(o); } catch (JsonProcessingException e) { return null; }
    }

    private Map<String, Object> parse(String json) {
        if (json == null || json.isBlank()) return null;
        try { return mapper.readValue(json, new TypeReference<Map<String, Object>>() {}); } catch (Exception e) { return null; }
    }

    private AiDto.RecommendationResponse toResponse(AiRecommendation r) {
        Student s = r.getStudent();
        return new AiDto.RecommendationResponse(r.getId(), r.getAgentName(), r.getRecommendationType(), r.getTitle(), r.getDetails(), parse(r.getEvidence()),
                r.getPriority(), r.getStatus(), r.getActionType(),
                r.getBranch() == null ? null : r.getBranch().getId(), r.getBranch() == null ? null : r.getBranch().getName(),
                r.getTargetBranch() == null ? null : r.getTargetBranch().getId(), r.getTargetBranch() == null ? null : r.getTargetBranch().getName(),
                s == null ? null : s.getId(), s == null ? null : s.getName(), s == null ? null : s.getEnrollmentNo(),
                r.getDecidedBy() == null ? null : r.getDecidedBy().getName(), r.getDecidedAt(), r.getDecisionNote(), r.getCreatedAt(),
                r.getOutcomeStatus(), r.getOutcomeNote(), r.getOutcomeEvaluatedAt());
    }
}
