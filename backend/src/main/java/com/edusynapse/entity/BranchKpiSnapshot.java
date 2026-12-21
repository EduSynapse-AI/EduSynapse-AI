package com.edusynapse.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "branch_kpi_snapshots")
@Getter
@Setter
@NoArgsConstructor
public class BranchKpiSnapshot {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false) @JoinColumn(name = "branch_id", nullable = false) private Branch branch;
    @Column(name = "snapshot_date", nullable = false) private LocalDate snapshotDate;
    @Column(name = "active_students", nullable = false) private Integer activeStudents = 0;
    @Column(name = "attendance_pct", precision = 5, scale = 1) private BigDecimal attendancePct;
    @Column(name = "avg_score_pct", precision = 5, scale = 1) private BigDecimal avgScorePct;
    @Column(name = "capacity_utilization_pct", precision = 5, scale = 1) private BigDecimal capacityUtilizationPct;
    @Column(name = "students_per_faculty", precision = 6, scale = 2) private BigDecimal studentsPerFaculty;
    @Column(name = "admission_conversion_pct", precision = 5, scale = 1) private BigDecimal admissionConversionPct;
    @Column(name = "resource_availability_pct", precision = 5, scale = 1) private BigDecimal resourceAvailabilityPct;
    @Column(name = "run_id", length = 40) private String runId;

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    void onCreate() { createdAt = LocalDateTime.now(); }
}
