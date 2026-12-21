package com.edusynapse.service;

import com.edusynapse.dto.SimulationDto;
import com.edusynapse.entity.Branch;
import com.edusynapse.entity.SimulationResult;
import com.edusynapse.exception.BadRequestException;
import com.edusynapse.exception.ForbiddenException;
import com.edusynapse.exception.ResourceNotFoundException;
import com.edusynapse.repository.BranchRepository;
import com.edusynapse.repository.SimulationResultRepository;
import com.edusynapse.repository.UserRepository;
import com.edusynapse.security.AccessScope;
import com.edusynapse.util.CurrentUser;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Educational digital twin: runs what-if scenarios through the AI service's Simulation Agent and keeps the results for comparison. */
@Service
public class SimulationService {
    private static final Set<String> TYPES = Set.of("FEE_CHANGE", "NEW_COURSE", "ADD_FACULTY", "ADD_CLASSROOM");
    private static final TypeReference<Map<String, Object>> MAP = new TypeReference<>() {};

    private final AiClient client;
    private final SimulationResultRepository repo;
    private final BranchRepository branches;
    private final UserRepository users;
    private final ActivityService activity;
    private final AccessScope access;
    private final ObjectMapper mapper;

    public SimulationService(AiClient client, SimulationResultRepository repo, BranchRepository branches, UserRepository users,
                             ActivityService activity, AccessScope access, ObjectMapper mapper) {
        this.client = client; this.repo = repo; this.branches = branches; this.users = users; this.activity = activity; this.access = access; this.mapper = mapper;
    }

    /** Not transactional as a whole: the HTTP call must not hold a database transaction open. */
    public SimulationDto.Response run(SimulationDto.Request r) {
        if (!TYPES.contains(r.scenarioType())) throw new BadRequestException("Unknown scenario type. Use one of: " + String.join(", ", TYPES));
        Long scope = access.branchId();
        if (scope != null && !scope.equals(r.branchId())) throw new ForbiddenException("You can only simulate your own branch");
        if (!branches.existsById(r.branchId())) throw new BadRequestException("Selected branch does not exist");
        Map<String, Object> params = r.params() == null ? new HashMap<>() : r.params();
        Map<String, Object> result = new LinkedHashMap<>(client.simulate(r.scenarioType(), r.branchId(), params));
        Object logs = result.remove("logs");
        return store(r, params, result, logs);
    }

    private SimulationDto.Response store(SimulationDto.Request r, Map<String, Object> params, Map<String, Object> result, Object logs) {
        SimulationResult s = new SimulationResult();
        s.setScenarioName(r.name().trim());
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("scenarioType", r.scenarioType()); p.put("branchId", r.branchId()); p.put("params", params);
        s.setParameters(json(p)); s.setResults(json(result));
        s.setCreatedBy(users.findByEmailIgnoreCase(CurrentUser.email()).orElse(null));
        s = repo.save(s);
        Branch b = branches.findById(r.branchId()).orElse(null);
        activity.logAgent("SIMULATION_AGENT", "SIMULATION_RUN", "Scenario '" + s.getScenarioName() + "' (" + r.scenarioType() + ") simulated for " + (b == null ? "a branch" : b.getName()), b);
        return toResponse(s);
    }

    @Transactional(readOnly = true)
    public List<SimulationDto.Response> list() {
        Long scope = access.branchId();
        return repo.findAllByOrderByCreatedAtDescIdDesc().stream().map(this::toResponse)
                .filter(x -> scope == null || scope.equals(x.branchId())).toList();
    }

    @Transactional
    public void delete(Long id) {
        SimulationResult s = repo.findById(id).orElseThrow(() -> new ResourceNotFoundException("Scenario " + id + " not found"));
        SimulationDto.Response r = toResponse(s);
        access.requireVisible(r.branchId());
        repo.delete(s);
    }

    private String json(Object o) {
        try { return mapper.writeValueAsString(o); } catch (Exception e) { throw new BadRequestException("Scenario data could not be stored"); }
    }

    private Map<String, Object> parse(String j) {
        try { return j == null ? Map.of() : mapper.readValue(j, MAP); } catch (Exception e) { return Map.of(); }
    }

    @SuppressWarnings("unchecked")
    private SimulationDto.Response toResponse(SimulationResult s) {
        Map<String, Object> p = parse(s.getParameters());
        Object bid = p.get("branchId");
        Long branchId = bid instanceof Number ? ((Number) bid).longValue() : null;
        Object params = p.get("params");
        Branch b = branchId == null ? null : branches.findById(branchId).orElse(null);
        return new SimulationDto.Response(s.getId(), s.getScenarioName(), String.valueOf(p.get("scenarioType")), branchId, b == null ? null : b.getName(),
                s.getCreatedBy() == null ? null : s.getCreatedBy().getName(), s.getCreatedAt(),
                params instanceof Map ? (Map<String, Object>) params : Map.of(), parse(s.getResults()));
    }
}
