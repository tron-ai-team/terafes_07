package com.tronai.ai.pool;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AiPoolEntryRepository extends JpaRepository<AiPoolEntryEntity, Long> {

    List<AiPoolEntryEntity> findByPoolOrderByPositionAsc(String pool);

    long countByPool(String pool);
}
