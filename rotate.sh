#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SECRET_FILE="${ROOT_DIR}/secrets/db_password"
COMPOSE="docker compose"

NEW_PASSWORD="$(openssl rand -base64 24 | tr -d '\n')"

echo "Rotating database password..."

# 1. ALTER ROLE in Postgres
${COMPOSE} exec -T postgres psql -U app -d app -v ON_ERROR_STOP=1 \
  -c "ALTER ROLE app PASSWORD '${NEW_PASSWORD}';"

# 2. Update secret file immediately after ALTER ROLE
printf '%s' "${NEW_PASSWORD}" > "${SECRET_FILE}"

# 3. Terminate old connections so pool opens fresh ones with new password
${COMPOSE} exec -T postgres psql -U app -d app -v ON_ERROR_STOP=1 \
  -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = 'app' AND pid <> pg_backend_pid();"

echo "Password rotated. Secret file updated: ${SECRET_FILE}"
