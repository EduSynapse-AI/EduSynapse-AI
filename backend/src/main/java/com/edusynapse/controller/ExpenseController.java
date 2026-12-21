package com.edusynapse.controller;

import com.edusynapse.dto.ExpenseDto;
import com.edusynapse.entity.ExpenseCategory;
import com.edusynapse.service.ExpenseService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {
    private final ExpenseService service;
    public ExpenseController(ExpenseService service) { this.service = service; }

    @GetMapping
    public List<ExpenseDto.Response> list(@RequestParam(required = false) String q, @RequestParam(required = false) Long branchId,
                                          @RequestParam(required = false) ExpenseCategory category) { return service.list(q, branchId, category); }

    @GetMapping("/{id}")
    public ExpenseDto.Response get(@PathVariable Long id) { return service.get(id); }

    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public ExpenseDto.Response create(@Valid @RequestBody ExpenseDto.Request r) { return service.create(r); }

    @PutMapping("/{id}")
    public ExpenseDto.Response update(@PathVariable Long id, @Valid @RequestBody ExpenseDto.Request r) { return service.update(id, r); }

    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) { service.delete(id); }
}
