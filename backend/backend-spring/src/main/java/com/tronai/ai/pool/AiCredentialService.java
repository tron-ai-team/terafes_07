package com.tronai.ai.pool;

import com.tronai.ai.gateway.GatewayProviderId;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Single place that resolves provider secrets. Secrets are never returned to callers
 * other than the provider HTTP clients, and never logged.
 */
@Service
public class AiCredentialService {

    public enum Source { PROPERTY, ENV, ENCRYPTED }

    public record View(
            Long id,
            String alias,
            String provider,
            String source,
            String secretRef,
            String maskedHint,
            boolean enabled,
            String status,
            int position,
            Instant lastCheckedAt,
            Instant updatedAt) {
    }

    private static final Pattern ALIAS_PATTERN = Pattern.compile("[A-Z][A-Z0-9_]{2,63}");
    private static final Pattern ENV_PATTERN = Pattern.compile("[A-Z][A-Z0-9_]{1,127}");
    private static final Pattern PROPERTY_PATTERN = Pattern.compile("[a-z][a-z0-9.\\-]{2,254}");

    private final AiCredentialSlotRepository repository;
    private final AiCredentialCipher cipher;
    private final Environment environment;

    public AiCredentialService(
            AiCredentialSlotRepository repository,
            AiCredentialCipher cipher,
            Environment environment) {
        this.repository = repository;
        this.cipher = cipher;
        this.environment = environment;
    }

    // ---------------------------------------------------------------- resolution

    @Transactional(readOnly = true)
    public List<String> keysFor(GatewayProviderId provider) {
        Set<String> keys = new LinkedHashSet<>();
        for (AiCredentialSlotEntity slot : enabledSlots(provider)) {
            resolve(slot).filter(value -> !value.isBlank()).ifPresent(value -> keys.add(value.trim()));
        }
        return new ArrayList<>(keys);
    }

    @Transactional(readOnly = true)
    public Optional<String> primaryKey(GatewayProviderId provider) {
        List<String> keys = keysFor(provider);
        return keys.isEmpty() ? Optional.empty() : Optional.of(keys.get(0));
    }

    @Transactional(readOnly = true)
    public boolean hasCredential(GatewayProviderId provider) {
        return !keysFor(provider).isEmpty();
    }

    /** Resolves a single slot; never throws on a missing/invalid secret. */
    public Optional<String> resolve(AiCredentialSlotEntity slot) {
        if (slot == null || !slot.isEnabled()) {
            return Optional.empty();
        }
        Source source;
        try {
            source = Source.valueOf(slot.getSource());
        } catch (IllegalArgumentException ex) {
            return Optional.empty();
        }
        String value = switch (source) {
            case PROPERTY -> slot.getSecretRef() == null ? null : environment.getProperty(slot.getSecretRef());
            case ENV -> slot.getSecretRef() == null ? null : System.getenv(slot.getSecretRef());
            case ENCRYPTED -> cipher.decrypt(slot.getEncryptedSecret());
        };
        return value == null || value.isBlank() ? Optional.empty() : Optional.of(value);
    }

    private List<AiCredentialSlotEntity> enabledSlots(GatewayProviderId provider) {
        return repository.findByProviderAndEnabledTrueOrderByPositionAsc(provider.name());
    }

    // ---------------------------------------------------------------- lifecycle

    @Transactional
    public void markInvalid(String alias) {
        repository.findByAlias(alias).ifPresent(slot -> {
            slot.setStatus("INVALID");
            slot.setLastCheckedAt(Instant.now());
            repository.save(slot);
        });
    }

    @Transactional
    public void markValid(String alias) {
        repository.findByAlias(alias).ifPresent(slot -> {
            slot.setStatus("VALID");
            slot.setLastCheckedAt(Instant.now());
            repository.save(slot);
        });
    }

    // ---------------------------------------------------------------- admin

    @Transactional(readOnly = true)
    public List<View> listAll() {
        return repository.findAll().stream()
                .sorted((a, b) -> {
                    int byProvider = a.getProvider().compareTo(b.getProvider());
                    return byProvider != 0 ? byProvider : Integer.compare(a.getPosition(), b.getPosition());
                })
                .map(this::view)
                .toList();
    }

    @Transactional
    public View create(
            GatewayProviderId provider,
            String alias,
            String source,
            String secretRef,
            String secretValue,
            Integer position) {
        if (provider == null) {
            throw new IllegalArgumentException("Unknown provider");
        }
        String cleanAlias = normalizeAlias(alias);
        if (repository.existsByAlias(cleanAlias)) {
            throw new IllegalArgumentException("Credential alias already exists: " + cleanAlias);
        }
        Source cleanSource = parseSource(source);
        AiCredentialSlotEntity slot = AiCredentialSlotEntity.builder()
                .alias(cleanAlias)
                .provider(provider.name())
                .source(cleanSource.name())
                .enabled(true)
                .status("UNVERIFIED")
                .position(position != null ? Math.max(0, position) : (int) repository.countByProvider(provider.name()))
                .build();
        applySecret(slot, cleanSource, secretRef, secretValue);
        AiCredentialSlotEntity saved = repository.save(slot);
        saved.setStatus(resolve(saved).isPresent() ? "UNVERIFIED" : "MISSING");
        return view(repository.save(saved));
    }

    @Transactional
    public View replaceSecret(Long id, String secretValue, String secretRef) {
        AiCredentialSlotEntity slot = repository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Credential slot not found"));
        Source source = parseSource(slot.getSource());
        applySecret(slot, source, secretRef, secretValue);
        slot.setLastCheckedAt(Instant.now());
        slot.setStatus(resolve(slot).isPresent() ? "UNVERIFIED" : "MISSING");
        return view(repository.save(slot));
    }

    @Transactional
    public View setEnabled(Long id, boolean enabled) {
        AiCredentialSlotEntity slot = repository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Credential slot not found"));
        slot.setEnabled(enabled);
        if (!enabled) {
            slot.setStatus("DISABLED");
        }
        return view(repository.save(slot));
    }

    @Transactional
    public View move(Long id, int position) {
        AiCredentialSlotEntity slot = repository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Credential slot not found"));
        slot.setPosition(Math.max(0, position));
        return view(repository.save(slot));
    }

    private void applySecret(AiCredentialSlotEntity slot, Source source, String secretRef, String secretValue) {
        switch (source) {
            case ENCRYPTED -> {
                if (!cipher.isAvailable()) {
                    throw new AiSecretStorageUnavailableException(
                            "Encrypted credential storage is not configured. Set "
                                    + AiCredentialCipher.MASTER_KEY_ENV
                                    + " on the backend host, or create an ENV/PROPERTY slot.");
                }
                if (secretValue == null || secretValue.isBlank()) {
                    throw new IllegalArgumentException("Secret value is required");
                }
                slot.setEncryptedSecret(cipher.encrypt(secretValue));
                slot.setSecretRef(null);
                slot.setMaskedHint(mask(secretValue));
            }
            case ENV -> {
                String ref = requireRef(secretRef, ENV_PATTERN, "Environment variable name");
                slot.setSecretRef(ref);
                slot.setEncryptedSecret(null);
                slot.setMaskedHint(mask(System.getenv(ref)));
            }
            case PROPERTY -> {
                String ref = requireRef(secretRef, PROPERTY_PATTERN, "Property name");
                slot.setSecretRef(ref);
                slot.setEncryptedSecret(null);
                slot.setMaskedHint(mask(environment.getProperty(ref)));
            }
        }
    }

    private static String requireRef(String value, Pattern pattern, String label) {
        if (value == null || !pattern.matcher(value.trim()).matches()) {
            throw new IllegalArgumentException(label + " is invalid");
        }
        return value.trim();
    }

    private static String normalizeAlias(String alias) {
        String clean = alias == null ? "" : alias.trim().toUpperCase(Locale.ROOT);
        if (!ALIAS_PATTERN.matcher(clean).matches()) {
            throw new IllegalArgumentException(
                    "Alias must be 3-64 characters: A-Z, 0-9 and underscore, starting with a letter");
        }
        return clean;
    }

    private static Source parseSource(String source) {
        if (source == null || source.isBlank()) {
            throw new IllegalArgumentException("Credential source is required (PROPERTY, ENV or ENCRYPTED)");
        }
        try {
            return Source.valueOf(source.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Unsupported credential source: " + source);
        }
    }

    private static String mask(String secret) {
        if (secret == null || secret.isBlank()) {
            return "";
        }
        String trimmed = secret.trim();
        if (trimmed.length() <= 4) {
            return "****";
        }
        return "****" + trimmed.substring(trimmed.length() - 4);
    }

    private View view(AiCredentialSlotEntity slot) {
        String status = slot.getStatus();
        if (slot.isEnabled() && resolve(slot).isEmpty() && !"INVALID".equals(status)) {
            status = "MISSING";
        }
        return new View(
                slot.getId(),
                slot.getAlias(),
                slot.getProvider(),
                slot.getSource(),
                slot.getSecretRef(),
                slot.getMaskedHint(),
                slot.isEnabled(),
                status,
                slot.getPosition(),
                slot.getLastCheckedAt(),
                slot.getUpdatedAt());
    }
}
