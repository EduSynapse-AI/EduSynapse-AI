package com.edusynapse.controller;

import com.edusynapse.dto.ForecastDto;
import com.edusynapse.service.ForecastService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/forecasts")
public class ForecastController {
    private final ForecastService service;
    public ForecastController(ForecastService service) { this.service = service; }

    @GetMapping
    public ForecastDto.View view(@RequestParam(required = false) Long branchId) { return service.view(branchId); }
}
