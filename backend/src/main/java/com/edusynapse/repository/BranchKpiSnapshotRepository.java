package com.edusynapse.repository;

import com.edusynapse.entity.BranchKpiSnapshot;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.Optional;

public interface BranchKpiSnapshotRepository extends JpaRepository<BranchKpiSnapshot, Long> {
    Optional<BranchKpiSnapshot> findByBranchIdAndSnapshotDate(Long branchId, LocalDate date);
}
