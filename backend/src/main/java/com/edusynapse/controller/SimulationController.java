package com.edusynapse.controller;

import com.edusynapse.dto.SimulationDto;
import com.edusynapse.service.SimulationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import java.util.List;

/** ADMIN and BRANCH_MANAGER (own branch only; enforced in the service). */
@RestController
@RequestMapping("/api/simulations")
public class SimulationController {
    private final SimulationService service;
    public SimulationController(SimulationService service) { this.service = service; }

    @GetMapping
    public List<SimulationDto.Response> list() { return service.list(); }

    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public SimulationDto.Response run(@Valid @RequestBody SimulationDto.Request r) { return service.run(r); }

    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) { service.delete(id); }
}
