package com.edusynapse.config;

import com.edusynapse.exception.ApiError;
import com.edusynapse.security.JwtAuthFilter;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import java.util.Arrays;
import java.util.List;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(); }

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http, JwtAuthFilter jwtFilter, ObjectMapper mapper) throws Exception {
        http.csrf(c -> c.disable())
            .cors(Customizer.withDefaults())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a -> a
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/auth/login").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/auth/config").permitAll()
                .requestMatchers("/error").permitAll()
                // AI Center (run agents, view and decide recommendations): administrators only
                .requestMatchers("/api/ai/**", "/api/users/**").hasRole("ADMIN")
                // Reads: dashboard, faculty, courses, resources and admissions are for admin and branch manager only
                .requestMatchers(HttpMethod.GET, "/api/dashboard/**", "/api/faculty/**", "/api/courses/**", "/api/resources/**", "/api/admissions/**", "/api/notifications/**",
                        "/api/expenses/**", "/api/forecasts/**", "/api/reports/**", "/api/alerts/**", "/api/simulations/**").hasAnyRole("ADMIN", "BRANCH_MANAGER")
                // Other reads (branches, students, attendance) need sign-in; services restrict non-admins to their own branch
                .requestMatchers(HttpMethod.GET, "/api/**").authenticated()
                // The assistant: any signed-in user (its answers are limited server-side to that user's role and branch)
                .requestMatchers(HttpMethod.POST, "/api/chat").authenticated()
                // Writes (POST/PUT/DELETE)
                .requestMatchers("/api/attendance/**", "/api/assessments/**").hasAnyRole("ADMIN", "BRANCH_MANAGER", "FACULTY")
                .requestMatchers("/api/students/**", "/api/faculty/**", "/api/resources/**", "/api/admissions/**", "/api/expenses/**", "/api/simulations/**").hasAnyRole("ADMIN", "BRANCH_MANAGER")
                .requestMatchers("/api/branches/**", "/api/courses/**").hasRole("ADMIN")
                .anyRequest().denyAll())
            .exceptionHandling(e -> e
                .authenticationEntryPoint((req, res, ex) -> write(res, mapper, 401, "Unauthorized", "Authentication required or token expired", req.getRequestURI()))
                .accessDeniedHandler((req, res, ex) -> write(res, mapper, 403, "Forbidden", "You do not have permission to perform this action", req.getRequestURI())))
            .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    private void write(HttpServletResponse res, ObjectMapper mapper, int status, String error, String msg, String path) throws java.io.IOException {
        res.setStatus(status);
        res.setContentType(MediaType.APPLICATION_JSON_VALUE);
        mapper.writeValue(res.getOutputStream(), ApiError.of(status, error, msg, path, null));
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(@Value("${edusynapse.cors.allowed-origins}") String origins) {
        CorsConfiguration cfg = new CorsConfiguration();
        cfg.setAllowedOrigins(Arrays.stream(origins.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList());
        cfg.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS"));
        cfg.setAllowedHeaders(List.of("Authorization", "Content-Type"));
        cfg.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource src = new UrlBasedCorsConfigurationSource();
        src.registerCorsConfiguration("/api/**", cfg);
        return src;
    }
}
