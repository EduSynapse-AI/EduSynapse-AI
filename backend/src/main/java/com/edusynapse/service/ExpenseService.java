package com.edusynapse.service;

import com.edusynapse.dto.ExpenseDto;
import com.edusynapse.entity.Branch;
import com.edusynapse.entity.Expense;
import com.edusynapse.entity.ExpenseCategory;
import com.edusynapse.exception.BadRequestException;
import com.edusynapse.exception.ForbiddenException;
import com.edusynapse.exception.ResourceNotFoundException;
import com.edusynapse.repository.BranchRepository;
import com.edusynapse.repository.ExpenseRepository;
import com.edusynapse.security.AccessScope;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

@Service
@Transactional
public class ExpenseService {
    private static final int LIST_LIMIT = 500;
    private final ExpenseRepository repo;
    private final BranchRepository branches;
    private final ActivityService activity;
    private final AccessScope access;

    public ExpenseService(ExpenseRepository repo, BranchRepository branches, ActivityService activity, AccessScope access) {
        this.repo = repo; this.branches = branches; this.activity = activity; this.access = access;
    }

    @Transactional(readOnly = true)
    public List<ExpenseDto.Response> list(String q, Long branchId, ExpenseCategory category) {
        Long scope = access.branchId();
        if (scope != null) branchId = scope;
        return repo.search(q == null ? "" : q.trim(), branchId, category).stream().limit(LIST_LIMIT).map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public ExpenseDto.Response get(Long id) { return toResponse(find(id)); }

    public ExpenseDto.Response create(ExpenseDto.Request r) {
        Expense e = new Expense();
        apply(e, r);
        e = repo.save(e);
        activity.log("EXPENSE_RECORDED", "Recorded " + e.getCategory() + " expense of " + e.getAmount() + " for " + e.getBranch().getName(), e.getBranch());
        return toResponse(e);
    }

    public ExpenseDto.Response update(Long id, ExpenseDto.Request r) {
        Expense e = find(id);
        apply(e, r);
        e = repo.save(e);
        activity.log("EXPENSE_UPDATED", "Updated " + e.getCategory() + " expense for " + e.getBranch().getName(), e.getBranch());
        return toResponse(e);
    }

    public void delete(Long id) {
        Expense e = find(id);
        repo.delete(e);
        activity.log("EXPENSE_DELETED", "Deleted " + e.getCategory() + " expense for " + e.getBranch().getName(), e.getBranch());
    }

    private Expense find(Long id) {
        Expense e = repo.findById(id).orElseThrow(() -> new ResourceNotFoundException("Expense " + id + " not found"));
        access.requireVisible(e.getBranch().getId());
        return e;
    }

    private void apply(Expense e, ExpenseDto.Request r) {
        Branch b = branches.findById(r.branchId()).orElseThrow(() -> new BadRequestException("Selected branch does not exist"));
        Long scope = access.branchId();
        if (scope != null && !scope.equals(b.getId())) throw new ForbiddenException("You can only manage expenses of your own branch");
        e.setBranch(b); e.setCategory(r.category()); e.setAmount(r.amount()); e.setExpenseDate(r.expenseDate());
        e.setDescription(BranchService.blank(r.description()));
    }

    private ExpenseDto.Response toResponse(Expense e) {
        return new ExpenseDto.Response(e.getId(), e.getBranch().getId(), e.getBranch().getName(), e.getCategory(), e.getAmount(), e.getExpenseDate(), e.getDescription());
    }
}
