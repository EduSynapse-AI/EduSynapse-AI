package com.edusynapse.controller;

import com.edusynapse.dto.ChatDto;
import com.edusynapse.service.ChatService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

/** Available to every signed-in role; what the assistant can say is limited by the facts built for that role in ChatService. */
@RestController
@RequestMapping("/api/chat")
public class ChatController {
    private final ChatService service;
    public ChatController(ChatService service) { this.service = service; }

    @PostMapping
    public ChatDto.Response ask(@Valid @RequestBody ChatDto.Request req) { return service.ask(req); }
}
