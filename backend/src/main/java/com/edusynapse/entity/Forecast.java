package com.edusynapse.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "forecasts")
@Getter
@Setter
@NoArgsConstructor
public class Forecast {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "run_id", length = 40) private String runId;
    @ManyToOne @JoinColumn(name = "branch_id") private Branch branch;
    @ManyToOne @JoinColumn(name = "course_id") private Course course;
    @Column(name = "period_start", nullable = false) private LocalDate periodStart;
    @Column(name = "predicted_applications", nullable = false, precision = 8, scale = 1) private BigDecimal predictedApplications;
    @Column(name = "lower_applications", nullable = false, precision = 8, scale = 1) private BigDecimal lowerApplications;
    @Column(name = "upper_applications", nullable = false, precision = 8, scale = 1) private BigDecimal upperApplications;
    @Column(name = "predicted_admissions", nullable = false, precision = 8, scale = 1) private BigDecimal predictedAdmissions;
    @Column(nullable = false, length = 40) private String method;

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    void onCreate() { createdAt = LocalDateTime.now(); }
}
