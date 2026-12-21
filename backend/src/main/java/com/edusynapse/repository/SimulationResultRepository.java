package com.edusynapse.repository;

import com.edusynapse.entity.SimulationResult;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SimulationResultRepository extends JpaRepository<SimulationResult, Long> {
    List<SimulationResult> findAllByOrderByCreatedAtDescIdDesc();
}
