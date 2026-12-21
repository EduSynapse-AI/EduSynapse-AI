package com.edusynapse.repository;

import com.edusynapse.entity.Expense;
import com.edusynapse.entity.ExpenseCategory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface ExpenseRepository extends JpaRepository<Expense, Long> {
    @Query("select e from Expense e where (:branchId is null or e.branch.id = :branchId) and (:category is null or e.category = :category) "
         + "and lower(coalesce(e.description, '')) like lower(concat('%', :q, '%')) order by e.expenseDate desc, e.id desc")
    List<Expense> search(@Param("q") String q, @Param("branchId") Long branchId, @Param("category") ExpenseCategory category);
}
