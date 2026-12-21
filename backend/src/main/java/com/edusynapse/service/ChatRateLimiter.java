package com.edusynapse.service;

import com.edusynapse.exception.TooManyRequestsException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Sliding one-minute window per user, so one account cannot flood the AI service (or run up Gemini usage). */
@Component
public class ChatRateLimiter {
    private final int maxPerMinute;
    private final Map<String, Deque<Long>> hits = new ConcurrentHashMap<>();

    public ChatRateLimiter(@Value("${edusynapse.assistant.max-messages-per-minute:20}") int maxPerMinute) { this.maxPerMinute = maxPerMinute; }

    public void check(String user) {
        long now = System.currentTimeMillis();
        Deque<Long> d = hits.computeIfAbsent(user, k -> new ArrayDeque<>());
        synchronized (d) {
            while (!d.isEmpty() && now - d.peekFirst() > 60_000) d.pollFirst();
            if (d.size() >= maxPerMinute) throw new TooManyRequestsException("You are sending messages too quickly. Please wait a moment and try again.");
            d.addLast(now);
        }
    }
}
