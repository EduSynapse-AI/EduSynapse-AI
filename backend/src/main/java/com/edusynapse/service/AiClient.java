
package com.edusynapse.service;

import com.edusynapse.dto.AiDto;
import com.edusynapse.exception.BadRequestException;
import com.edusynapse.exception.ServiceUnavailableException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.time.Duration;
import java.util.List;
import java.util.Map;

@Component
public class AiClient {

    private final RestClient client;
    private final String baseUrl;
    private final String apiKey;

    public AiClient(
            @Value("${edusynapse.ai.base-url}") String baseUrl,
            @Value("${edusynapse.ai.api-key:}") String apiKey,
            @Value("${edusynapse.ai.timeout-seconds:120}") int timeoutSeconds) {

        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(timeoutSeconds));

        this.baseUrl = baseUrl;
        this.apiKey = apiKey;

        this.client = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(factory)
                .defaultHeader("X-API-Key", apiKey)
                .build();
    }

    public Map<String, Object> simulate(
            String scenarioType,
            Long branchId,
            Map<String, Object> params) {

        if (apiKey == null || apiKey.isBlank()) {
            throw new ServiceUnavailableException(
                    "AI integration is not configured: set EDUSYNAPSE_AI_API_KEY.");
        }

        Map<String, Object> body = Map.of(
                "scenarioType", scenarioType,
                "branchId", branchId,
                "params", params == null ? Map.of() : params
        );

        try {
            Map<String, Object> r = client.post()
                    .uri("/simulate")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});

            if (r == null) {
                throw new ServiceUnavailableException(
                        "AI service returned an empty response");
            }

            return r;

        } catch (ResourceAccessException e) {
            throw new ServiceUnavailableException(
                    "AI service is not reachable at " + baseUrl
                            + ". Start it first (see README).");

        } catch (RestClientResponseException e) {

            int code = e.getStatusCode().value();

            if (code == 400) {
                String detail = "The scenario is not valid";

                try {
                    JsonNode node = new ObjectMapper()
                            .readTree(e.getResponseBodyAsString());

                    JsonNode d = node.get("detail");

                    if (d != null && d.isTextual()) {
                        detail = d.asText();
                    }

                } catch (Exception ignored) {
                }

                throw new BadRequestException(detail);
            }

            throw new ServiceUnavailableException(
                    code == 401
                            ? "AI service rejected the request (401). Check API keys."
                            : "AI service returned an error (HTTP " + code
                                    + "). Check the AI service log.");
        }
    }

    public Map<String, Object> chat(Map<String, Object> body) {

        if (apiKey == null || apiKey.isBlank()) {
            throw new ServiceUnavailableException(
                    "The assistant is not configured: set EDUSYNAPSE_AI_API_KEY.");
        }

        try {
            Map<String, Object> r = client.post()
                    .uri("/chat")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});

            if (r == null) {
                throw new ServiceUnavailableException(
                        "The assistant returned an empty response");
            }

            return r;

        } catch (ResourceAccessException e) {
            throw new ServiceUnavailableException(
                    "The assistant is offline: AI service is not reachable at "
                            + baseUrl);

        } catch (RestClientResponseException e) {
            int code = e.getStatusCode().value();

            throw new ServiceUnavailableException(
                    code == 401
                            ? "AI service rejected the request (401). Check API keys."
                            : "The assistant ran into an error (HTTP " + code
                                    + "). Check the AI service log.");
        }
    }

    public AiDto.PyResponse analyze(List<String> agents) {

        if (apiKey == null || apiKey.isBlank()) {
            throw new ServiceUnavailableException(
                    "AI integration is not configured: set EDUSYNAPSE_AI_API_KEY.");
        }

        try {
            AiDto.PyResponse r = client.post()
                    .uri("/analyze")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(new AiDto.AnalyzeRequest(agents))
                    .retrieve()
                    .body(AiDto.PyResponse.class);

            if (r == null) {
                throw new ServiceUnavailableException(
                        "AI service returned an empty response");
            }

            return r;

        } catch (ResourceAccessException e) {
            throw new ServiceUnavailableException(
                    "AI service is not reachable at " + baseUrl
                            + ". Start it first.");

        } catch (RestClientResponseException e) {
            int code = e.getStatusCode().value();

            throw new ServiceUnavailableException(
                    code == 401
                            ? "AI service rejected the request (401). Check API keys."
                            : "AI service returned an error (HTTP " + code
                                    + "). Check the AI service log.");
        }
    }
}
