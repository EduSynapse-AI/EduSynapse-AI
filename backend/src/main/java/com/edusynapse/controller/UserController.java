package com.edusynapse.controller;

import com.edusynapse.dto.UserDto;
import com.edusynapse.entity.Role;
import com.edusynapse.service.UserAdminService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import java.util.List;

/** Administrator-only (enforced in SecurityConfig). Accounts are deactivated, never deleted, so history stays intact. */
@RestController
@RequestMapping("/api/users")
public class UserController {
    private final UserAdminService service;
    public UserController(UserAdminService service) { this.service = service; }

    @GetMapping
    public List<UserDto.Response> list(@RequestParam(required = false) String q, @RequestParam(required = false) Role role) { return service.list(q, role); }

    @GetMapping("/{id}")
    public UserDto.Response get(@PathVariable Long id) { return service.get(id); }

    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public UserDto.Response create(@Valid @RequestBody UserDto.Request r) { return service.create(r); }

    @PutMapping("/{id}")
    public UserDto.Response update(@PathVariable Long id, @Valid @RequestBody UserDto.Request r) { return service.update(id, r); }
}
