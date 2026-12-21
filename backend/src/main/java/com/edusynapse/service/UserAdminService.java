package com.edusynapse.service;

import com.edusynapse.dto.UserDto;
import com.edusynapse.entity.Branch;
import com.edusynapse.entity.Role;
import com.edusynapse.entity.User;
import com.edusynapse.exception.BadRequestException;
import com.edusynapse.exception.ConflictException;
import com.edusynapse.exception.ResourceNotFoundException;
import com.edusynapse.repository.BranchRepository;
import com.edusynapse.repository.UserRepository;
import com.edusynapse.util.CurrentUser;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.regex.Pattern;

/** Administrator-only management of login accounts. Passwords are BCrypt-hashed and never returned. */
@Service
@Transactional
public class UserAdminService {
    private static final Pattern PASSWORD = Pattern.compile("^(?=.*[A-Za-z])(?=.*\\d).{8,72}$");
    private final UserRepository repo;
    private final BranchRepository branches;
    private final PasswordEncoder encoder;
    private final ActivityService activity;

    public UserAdminService(UserRepository repo, BranchRepository branches, PasswordEncoder encoder, ActivityService activity) {
        this.repo = repo; this.branches = branches; this.encoder = encoder; this.activity = activity;
    }

    @Transactional(readOnly = true)
    public List<UserDto.Response> list(String q, Role role) {
        return repo.search(q == null ? "" : q.trim(), role).stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public UserDto.Response get(Long id) { return toResponse(find(id)); }

    public UserDto.Response create(UserDto.Request r) {
        if (r.password() == null || r.password().isBlank()) throw new BadRequestException("Password is required for a new user");
        checkPassword(r.password());
        if (repo.existsByEmailIgnoreCase(r.email().trim())) throw new ConflictException("A user with this email already exists");
        User u = new User();
        apply(u, r);
        u.setPasswordHash(encoder.encode(r.password()));
        u = repo.save(u);
        activity.log("USER_CREATED", "Created " + u.getRole() + " account " + u.getEmail(), u.getBranch());
        return toResponse(u);
    }

    public UserDto.Response update(Long id, UserDto.Request r) {
        User u = find(id);
        if (repo.existsByEmailIgnoreCaseAndIdNot(r.email().trim(), id)) throw new ConflictException("A user with this email already exists");
        boolean self = u.getEmail().equalsIgnoreCase(CurrentUser.email());
        if (self && (r.role() != Role.ADMIN || !r.active())) throw new BadRequestException("You cannot remove your own administrator access or deactivate yourself");
        boolean losesAdmin = u.getRole() == Role.ADMIN && u.isActive() && (r.role() != Role.ADMIN || !r.active());
        if (losesAdmin && repo.findAll().stream().filter(x -> x.getRole() == Role.ADMIN && x.isActive() && !x.getId().equals(id)).findAny().isEmpty())
            throw new BadRequestException("At least one active administrator must remain");
        apply(u, r);
        if (r.password() != null && !r.password().isBlank()) {
            checkPassword(r.password());
            u.setPasswordHash(encoder.encode(r.password()));
        }
        u = repo.save(u);
        activity.log("USER_UPDATED", "Updated account " + u.getEmail() + (r.password() != null && !r.password().isBlank() ? " (password changed)" : ""), u.getBranch());
        return toResponse(u);
    }

    private User find(Long id) { return repo.findById(id).orElseThrow(() -> new ResourceNotFoundException("User " + id + " not found")); }

    private void checkPassword(String p) {
        if (!PASSWORD.matcher(p).matches()) throw new BadRequestException("Password must be 8 to 72 characters and contain at least one letter and one digit");
    }

    private void apply(User u, UserDto.Request r) {
        Branch b = null;
        if (r.role() != Role.ADMIN) {
            if (r.branchId() == null) throw new BadRequestException("A branch is required for branch managers and faculty");
            b = branches.findById(r.branchId()).orElseThrow(() -> new BadRequestException("Selected branch does not exist"));
        }
        u.setName(r.name().trim()); u.setEmail(r.email().trim().toLowerCase()); u.setRole(r.role()); u.setBranch(b); u.setActive(r.active());
    }

    private UserDto.Response toResponse(User u) {
        return new UserDto.Response(u.getId(), u.getName(), u.getEmail(), u.getRole(), u.getBranch() == null ? null : u.getBranch().getId(),
                u.getBranch() == null ? null : u.getBranch().getName(), u.isActive(), u.getCreatedAt());
    }
}
