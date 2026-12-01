package com.tronai.usage;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface AiUsagePolicyRepository extends JpaRepository<AiUsagePolicyEntity, Long> {

    Optional<AiUsagePolicyEntity> findByPolicyKey(String policyKey);
}
