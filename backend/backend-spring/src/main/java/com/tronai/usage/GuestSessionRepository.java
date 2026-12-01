package com.tronai.usage;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;

public interface GuestSessionRepository extends JpaRepository<GuestSessionEntity, Long> {

    Optional<GuestSessionEntity> findByGuestId(String guestId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update GuestSessionEntity g set g.requestsUsed = g.requestsUsed + 1, g.lastSeenAt = :now "
            + "where g.guestId = :guestId and g.revoked = false and g.requestsUsed < :limit")
    int consumeOne(@Param("guestId") String guestId, @Param("limit") int limit, @Param("now") Instant now);
}
