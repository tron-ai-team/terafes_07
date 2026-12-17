package com.tronai.usage;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface AiUsageIdempotencyRepository extends JpaRepository<AiUsageIdempotencyEntity, Long> {

    Optional<AiUsageIdempotencyEntity> findByPrincipalTypeAndPrincipalIdAndFeatureAndIdempotencyKey(
            String principalType, String principalId, String feature, String idempotencyKey);

    List<AiUsageIdempotencyEntity> findByStatusAndCreatedAtBefore(String status, Instant cutoff);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = "INSERT IGNORE INTO ai_usage_idempotency "
            + "(principal_type, principal_id, feature, idempotency_key, usage_day, amount, credits_amount, status, created_at, updated_at) "
            + "VALUES (:principalType, :principalId, :feature, :idempotencyKey, :day, :amount, :creditsAmount, :status, :now, :now)",
            nativeQuery = true)
    int insertIfAbsent(
            @Param("principalType") String principalType,
            @Param("principalId") String principalId,
            @Param("feature") String feature,
            @Param("idempotencyKey") String idempotencyKey,
            @Param("day") LocalDate day,
            @Param("amount") int amount,
            @Param("creditsAmount") int creditsAmount,
            @Param("status") String status,
            @Param("now") Instant now);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update AiUsageIdempotencyEntity e set e.status = :nextStatus, e.updatedAt = :now "
            + "where e.id = :id and e.status = :expectedStatus")
    int transitionStatus(
            @Param("id") Long id,
            @Param("expectedStatus") String expectedStatus,
            @Param("nextStatus") String nextStatus,
            @Param("now") Instant now);
}
