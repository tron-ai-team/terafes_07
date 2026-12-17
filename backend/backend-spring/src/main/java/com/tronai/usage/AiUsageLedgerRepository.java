package com.tronai.usage;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface AiUsageLedgerRepository extends JpaRepository<AiUsageLedgerEntity, Long> {

    Optional<AiUsageLedgerEntity> findByPrincipalTypeAndPrincipalIdAndFeatureAndUsageDay(
            String principalType, String principalId, String feature, LocalDate usageDay);

    List<AiUsageLedgerEntity> findByPrincipalTypeAndPrincipalIdAndUsageDay(
            String principalType, String principalId, LocalDate usageDay);

    List<AiUsageLedgerEntity> findByUsageDayOrderByUpdatedAtDesc(LocalDate usageDay);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = "INSERT IGNORE INTO ai_usage_ledger "
            + "(principal_type, principal_id, feature, usage_day, used, updated_at) "
            + "VALUES (:principalType, :principalId, :feature, :day, 0, :now)",
            nativeQuery = true)
    int insertZeroIfAbsent(
            @Param("principalType") String principalType,
            @Param("principalId") String principalId,
            @Param("feature") String feature,
            @Param("day") LocalDate day,
            @Param("now") Instant now);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update AiUsageLedgerEntity e set e.used = e.used + 1, e.updatedAt = :now "
            + "where e.principalType = :principalType and e.principalId = :principalId "
            + "and e.feature = :feature and e.usageDay = :day and e.used < :limit")
    int incrementWithinLimit(
            @Param("principalType") String principalType,
            @Param("principalId") String principalId,
            @Param("feature") String feature,
            @Param("day") LocalDate day,
            @Param("limit") int limit,
            @Param("now") Instant now);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update AiUsageLedgerEntity e set e.used = e.used + :delta, e.updatedAt = :now "
            + "where e.principalType = :principalType and e.principalId = :principalId "
            + "and e.feature = :feature and e.usageDay = :day and (e.used + :delta) <= :limit")
    int incrementByWithinLimit(
            @Param("principalType") String principalType,
            @Param("principalId") String principalId,
            @Param("feature") String feature,
            @Param("day") LocalDate day,
            @Param("delta") int delta,
            @Param("limit") int limit,
            @Param("now") Instant now);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from AiUsageLedgerEntity e where e.principalType = :principalType "
            + "and e.principalId = :principalId and e.feature = :feature and e.usageDay = :day")
    int deleteDay(
            @Param("principalType") String principalType,
            @Param("principalId") String principalId,
            @Param("feature") String feature,
            @Param("day") LocalDate day);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from AiUsageLedgerEntity e where e.principalType = :principalType "
            + "and e.principalId = :principalId and e.usageDay = :day")
    int deleteAllForDay(
            @Param("principalType") String principalType,
            @Param("principalId") String principalId,
            @Param("day") LocalDate day);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update AiUsageLedgerEntity e set e.used = e.used - 1, e.updatedAt = :now "
            + "where e.principalType = :principalType and e.principalId = :principalId "
            + "and e.feature = :feature and e.usageDay = :day and e.used > 0")
    int decrement(
            @Param("principalType") String principalType,
            @Param("principalId") String principalId,
            @Param("feature") String feature,
            @Param("day") LocalDate day,
            @Param("now") Instant now);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update AiUsageLedgerEntity e set e.used = case when e.used >= :delta then e.used - :delta else 0 end, e.updatedAt = :now "
            + "where e.principalType = :principalType and e.principalId = :principalId "
            + "and e.feature = :feature and e.usageDay = :day and e.used > 0")
    int decrementBy(
            @Param("principalType") String principalType,
            @Param("principalId") String principalId,
            @Param("feature") String feature,
            @Param("day") LocalDate day,
            @Param("delta") int delta,
            @Param("now") Instant now);
}
