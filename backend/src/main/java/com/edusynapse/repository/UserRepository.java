package com.edusynapse.repository;

import com.edusynapse.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCaseAndIdNot(String email, Long id);

    @org.springframework.data.jpa.repository.Query("select u from User u where (:role is null or u.role = :role) and (lower(u.name) like lower(concat('%', :q, '%')) or lower(u.email) like lower(concat('%', :q, '%'))) order by u.name")
    java.util.List<User> search(@org.springframework.data.repository.query.Param("q") String q, @org.springframework.data.repository.query.Param("role") com.edusynapse.entity.Role role);

    Optional<User> findFirstByRoleAndActiveTrueOrderByIdAsc(com.edusynapse.entity.Role role);
}
