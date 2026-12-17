package com.tronai.ai.gateway.usage;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Repository
public interface AiUsageEventRepository extends JpaRepository<AiUsageEventEntity, Long> {

    Optional<AiUsageEventEntity> findByRequestId(String requestId);

    List<AiUsageEventEntity> findByCreatedAtGreaterThanEqualOrderByCreatedAtDesc(Instant since);

    long countByCreatedAtAfter(Instant after);

    /** Token total (prompt + completion) for spend estimation. */
    @Query("select coalesce(sum(e.promptTokens + e.completionTokens), 0) from AiUsageEventEntity e "
            + "where e.createdAt >= :since and e.status = :status")
    long totalTokensSince(@Param("since") Instant since, @Param("status") String status);

    @Query("select coalesce(sum(e.promptTokens + e.completionTokens), 0) from AiUsageEventEntity e "
            + "where e.createdAt >= :since and e.status = :status "
            + "and e.provider = :provider and e.modelId = :modelId")
    long totalTokensSinceForProviderModel(
            @Param("since") Instant since,
            @Param("status") String status,
            @Param("provider") String provider,
            @Param("modelId") String modelId);
}
