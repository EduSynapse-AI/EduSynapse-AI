package com.edusynapse.repository;

import com.edusynapse.entity.Forecast;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ForecastRepository extends JpaRepository<Forecast, Long> {
    List<Forecast> findByBranchIdOrderByPeriodStart(Long branchId);
    List<Forecast> findByBranchIsNullAndCourseIsNotNullOrderByPeriodStart();
    List<Forecast> findByBranchIsNotNullAndCourseIsNullOrderByPeriodStart();
}
