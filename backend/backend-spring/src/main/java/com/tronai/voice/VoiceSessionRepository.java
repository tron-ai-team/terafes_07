package com.tronai.voice;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface VoiceSessionRepository extends JpaRepository<VoiceSessionEntity, String> {
    Optional<VoiceSessionEntity> findByIdAndUserId(String id, Long userId);

    @Query("SELECT v FROM VoiceSessionEntity v LEFT JOIN FETCH v.user WHERE v.id = :id")
    Optional<VoiceSessionEntity> findWithUserById(@Param("id") String id);
}
