package com.tronai.migration;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Proves the V23–V25 migrations are additive and do not damage representative V22 data.
 *
 * <p>Runs only against a disposable MySQL schema supplied by the operator, e.g.</p>
 * <pre>
 * TRON_IT_MYSQL_URL='jdbc:mysql://127.0.0.1:3307/tron_ai_v22?useSSL=false&amp;allowPublicKeyRetrieval=true'
 * TRON_IT_MYSQL_USER=tronai TRON_IT_MYSQL_PASSWORD=tronai_pass
 * </pre>
 * <p>The schema is cleaned first. Never point this test at production.</p>
 */
@EnabledIfEnvironmentVariable(named = "TRON_IT_MYSQL_URL", matches = ".+")
class FlywayV22ToLatestUpgradeIT {

    private static final String SESSION_ID = "11111111-2222-3333-4444-555555555555";

    @Test
    void migratesFromV22WithoutLosingData() throws Exception {
        String url = System.getenv("TRON_IT_MYSQL_URL");
        String user = System.getenv().getOrDefault("TRON_IT_MYSQL_USER", "tronai");
        String password = System.getenv().getOrDefault("TRON_IT_MYSQL_PASSWORD", "tronai_pass");

        Flyway baseline = Flyway.configure()
                .dataSource(url, user, password)
                .cleanDisabled(false)
                .load();
        baseline.clean();

        Flyway toV22 = Flyway.configure()
                .dataSource(url, user, password)
                .target(MigrationVersion.fromVersion("22"))
                .load();
        assertThat(toV22.migrate().migrationsExecuted).isEqualTo(22);

        insertRepresentativeV22Data(url, user, password);

        Flyway toLatest = Flyway.configure()
                .dataSource(url, user, password)
                .load();
        assertThat(toLatest.migrate().migrationsExecuted).isEqualTo(3);

        try (Connection connection = DriverManager.getConnection(url, user, password)) {
            assertThat(count(connection,
                    "select count(*) from users where email = 'legacy-v22@tron.local'")).isEqualTo(1);
            assertThat(text(connection,
                    "select config_json from interview_sessions where id = '" + SESSION_ID + "'"))
                    .contains("Legacy session");
            assertThat(count(connection,
                    "select count(*) from interview_messages where session_id = '" + SESSION_ID + "'"))
                    .isEqualTo(2);
            assertThat(count(connection,
                    "select count(*) from interview_analysis where session_id = '" + SESSION_ID + "'"))
                    .isEqualTo(1);

            // New tables exist and are empty, not derived from or destructive to old rows.
            assertThat(count(connection, "select count(*) from ai_pool_entries")).isZero();
            assertThat(count(connection, "select count(*) from ai_credential_slots")).isZero();
            assertThat(count(connection, "select count(*) from ai_usage_ledger")).isZero();

            // V25 added nullable guidance columns; the legacy analysis row survives.
            assertThat(count(connection,
                    "select count(*) from interview_analysis where suggestions_json is null")).isEqualTo(1);
            assertThat(count(connection,
                    "select count(*) from flyway_schema_history where success = 1")).isEqualTo(25);
        }
    }

    private void insertRepresentativeV22Data(String url, String user, String password) throws Exception {
        try (Connection connection = DriverManager.getConnection(url, user, password)) {
            long userId;
            try (PreparedStatement statement = connection.prepareStatement(
                    "insert into users (email, password_hash, display_name) values (?, ?, ?)",
                    Statement.RETURN_GENERATED_KEYS)) {
                statement.setString(1, "legacy-v22@tron.local");
                statement.setString(2, "$2a$10$legacyhashlegacyhashlegacyhashlegacyhashlegacyha");
                statement.setString(3, "Legacy V22 User");
                statement.executeUpdate();
                try (ResultSet keys = statement.getGeneratedKeys()) {
                    keys.next();
                    userId = keys.getLong(1);
                }
            }
            try (PreparedStatement statement = connection.prepareStatement(
                    "insert into interview_sessions "
                            + "(id, user_id, config_json, current_question_index, question_count, finished, engine_state_json) "
                            + "values (?, ?, ?, ?, ?, ?, ?)")) {
                statement.setString(1, SESSION_ID);
                statement.setLong(2, userId);
                statement.setString(3, "{\"companyName\":\"Legacy session\",\"language\":\"japanese\"}");
                statement.setInt(4, 1);
                statement.setInt(5, 5);
                statement.setBoolean(6, false);
                statement.setString(7, "{\"turns\":[]}");
                statement.executeUpdate();
            }
            for (int index = 0; index < 2; index++) {
                try (PreparedStatement statement = connection.prepareStatement(
                        "insert into interview_messages "
                                + "(session_id, role, question_index, message_type, text) values (?, ?, ?, ?, ?)")) {
                    statement.setString(1, SESSION_ID);
                    statement.setString(2, index == 0 ? "interviewer" : "candidate");
                    statement.setInt(3, index);
                    statement.setString(4, "text");
                    statement.setString(5, "legacy message " + index);
                    statement.executeUpdate();
                }
            }
            try (PreparedStatement statement = connection.prepareStatement(
                    "insert into interview_analysis (session_id, overall_score, feedback) values (?, ?, ?)")) {
                statement.setString(1, SESSION_ID);
                statement.setInt(2, 72);
                statement.setString(3, "legacy feedback");
                statement.executeUpdate();
            }
        }
    }

    private static long count(Connection connection, String sql) throws Exception {
        try (Statement statement = connection.createStatement();
             ResultSet rows = statement.executeQuery(sql)) {
            rows.next();
            return rows.getLong(1);
        }
    }

    private static String text(Connection connection, String sql) throws Exception {
        try (Statement statement = connection.createStatement();
             ResultSet rows = statement.executeQuery(sql)) {
            rows.next();
            return rows.getString(1);
        }
    }
}
