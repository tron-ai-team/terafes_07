#!/usr/bin/env bash
# Local verification launcher — H2 only, or an isolated MySQL 8 container.
#
# Reads variable NAMES/values from temporary-provider-keys.env at runtime.
# No secret is stored in this file. Never use this launcher for production.
#
#   bash scripts/start-verify-backend.sh                    # H2 file database
#   VERIFY_DB=mysql bash scripts/start-verify-backend.sh    # MySQL on 127.0.0.1:3307
set -euo pipefail

cd "$(dirname "$0")/.."
ENV_FILE="${1:-temporary-provider-keys.env}"

if [ ! -f "$ENV_FILE" ]; then
  echo "missing env file: $ENV_FILE" >&2
  exit 1
fi

while IFS= read -r line || [ -n "$line" ]; do
  case "$line" in
    ''|\#*) continue ;;
  esac
  key="${line%%=*}"
  value="${line#*=}"
  # Strip Windows CRLF and one layer of matching surrounding quotes.
  key="${key%$'\r'}"
  value="${value%$'\r'}"
  case "$value" in
    \'*\') value="${value#\'}"; value="${value%\'}" ;;
    \"*\") value="${value#\"}"; value="${value%\"}" ;;
  esac
  case "$key" in
    [A-Z_]*) export "$key=$value" ;;
  esac
done < "$ENV_FILE"

# Map the temporary credential names onto the property names the backend reads.
export GROQ_API_KEY="${GROQ_API_KEY:-}"
export OPENROUTER_API_KEY_1="${OPENROUTER_API_KEY_1:-${OPENROUTER_API_KEY:-}}"
export GEMINI_API_KEY_1="${GEMINI_API_KEY_1:-${GEMINI_API_KEY:-}}"
export MISTRAL_API_KEY="${MISTRAL_API_KEY:-}"
export CEREBRAS_API_KEY="${CEREBRAS_API_KEY:-}"
export COHERE_API_KEY="${COHERE_API_KEY:-}"

export JAVA_HOME="${JAVA_HOME:-/c/Program Files/Eclipse Adoptium/jdk-21.0.13.10002-hotspot}"
export PATH="$JAVA_HOME/bin:$PATH"

if [ "${VERIFY_DB:-h2}" = "mysql" ]; then
  DB_URL="jdbc:mysql://127.0.0.1:${VERIFY_DB_PORT:-3307}/tron_ai?useSSL=false&serverTimezone=UTC&allowPublicKeyRetrieval=true"
  DB_DRIVER="com.mysql.cj.jdbc.Driver"
  DB_USER="tronai"
  DB_PASS="tronai_pass"
  DB_DIALECT="org.hibernate.dialect.MySQLDialect"
else
  DB_URL="jdbc:h2:file:./target/verify/tron;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_ON_EXIT=FALSE"
  DB_DRIVER="org.h2.Driver"
  DB_USER="sa"
  DB_PASS=""
  DB_DIALECT="org.hibernate.dialect.H2Dialect"
fi

SPRING_APPLICATION_JSON=$(cat <<JSON
{
  "spring": {
    "datasource": {
      "url": "$DB_URL",
      "driver-class-name": "$DB_DRIVER",
      "username": "$DB_USER",
      "password": "$DB_PASS"
    },
    "jpa": {
      "properties": {
        "hibernate": { "dialect": "$DB_DIALECT" }
      }
    },
    "rabbitmq": {
      "listener": { "simple": { "auto-startup": false } }
    }
  },
  "management": { "health": { "rabbit": { "enabled": false } } },
  "tron": {
    "rabbitmq": { "enabled": false },
    "usage": { "interview-daily-limit": 3 },
    "ai": { "live-provider-smoke-test": true }
  },
  "stt": { "base-url": "http://127.0.0.1:8091", "prefer-local": false },
  "tts": { "gemini": { "enabled": ${VERIFY_TTS_GEMINI:-false} } },
  "logging": { "level": { "root": "INFO", "com.tronai": "INFO" } }
}
JSON
)
export SPRING_APPLICATION_JSON

cd backend/backend-spring

# A packaged jar is the reliable path for the MySQL run: mvnw spring-boot:run can
# recompile incrementally and lose Lombok-generated methods mid-session.
JAR="target/tronai-backend-0.1.0-SNAPSHOT.jar"
if [ "${VERIFY_USE_JAR:-0}" = "1" ] && [ -f "$JAR" ]; then
  exec java -jar "$JAR"
fi

exec ./mvnw -B -q spring-boot:run -Dspring-boot.run.useTestClasspath=true
