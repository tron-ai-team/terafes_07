package com.tronai.ai.pool;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AiCredentialSlotRepository extends JpaRepository<AiCredentialSlotEntity, Long> {

    List<AiCredentialSlotEntity> findByProviderOrderByPositionAsc(String provider);

    List<AiCredentialSlotEntity> findByProviderAndEnabledTrueOrderByPositionAsc(String provider);

    Optional<AiCredentialSlotEntity> findByAlias(String alias);

    boolean existsByAlias(String alias);

    long countByProvider(String provider);
}
