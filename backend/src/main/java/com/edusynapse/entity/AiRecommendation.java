package com.edusynapse.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "ai_recommendations")
@Getter
@Setter
@NoArgsConstructor
public class AiRecommendation {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne @JoinColumn(name = "branch_id") private Branch branch;
    @ManyToOne @JoinColumn(name = "target_branch_id") private Branch targetBranch;
    @ManyToOne @JoinColumn(name = "student_id") private Student student;
    @Column(name = "agent_name", nullable = false, length = 60) private String agentName;
    @Column(name = "recommendation_type", nullable = false, length = 40) private String recommendationType;
    @Column(nullable = false, length = 200) private String title;
    @Column(columnDefinition = "TEXT") private String details;
    @Column(columnDefinition = "TEXT") private String evidence;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20) private Priority priority = Priority.MEDIUM;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20) private RecommendationStatus status = RecommendationStatus.PENDING;
    @Column(name = "action_type", nullable = false, length = 40) private String actionType = "NONE";
    @Column(name = "action_payload", columnDefinition = "TEXT") private String actionPayload;
    @Column(name = "dedupe_key", length = 150) private String dedupeKey;
    @Column(name = "run_id", length = 40) private String runId;
    @ManyToOne @JoinColumn(name = "decided_by") private User decidedBy;
    @Column(name = "decided_at") private LocalDateTime decidedAt;
    @Column(name = "decision_note", length = 255) private String decisionNote;
    @Column(name = "outcome_status", length = 20) private String outcomeStatus;
    @Column(name = "outcome_note", length = 255) private String outcomeNote;
    @Column(name = "outcome_evaluated_at") private LocalDateTime outcomeEvaluatedAt;

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    void onCreate() { createdAt = LocalDateTime.now(); }
}
