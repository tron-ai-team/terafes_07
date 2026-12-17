package com.tronai.usage;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AiUserUsageOverrideRepository extends JpaRepository<AiUserUsageOverrideEntity, Long> {
    Optional<AiUserUsageOverrideEntity> findByUserId(Long userId);
    List<AiUserUsageOverrideEntity> findAllByOrderByUpdatedAtDesc();
}
