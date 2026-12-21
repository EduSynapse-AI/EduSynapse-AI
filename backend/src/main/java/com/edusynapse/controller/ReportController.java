package com.edusynapse.controller;

import com.edusynapse.dto.ReportDto;
import com.edusynapse.service.ReportService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/reports")
public class ReportController {
    private final ReportService service;
    public ReportController(ReportService service) { this.service = service; }

    @GetMapping("/branches")
    public ReportDto.BranchReport branches() { return service.branchReport(); }
}
