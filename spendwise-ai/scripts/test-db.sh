#!/usr/bin/env bash
# Applies supabase/migrations to a throwaway PostgreSQL 15 container and runs
# supabase/tests/security_test.sql (RLS, constraints, triggers, cascades).
# Free: needs only Docker. The container is removed afterwards.
set -euo pipefail
cd "$(dirname "$0")/.."
NAME="spendwise-dbtest-$$"
docker run --rm -d --name "$NAME" -e POSTGRES_PASSWORD=test postgres:15 >/dev/null
trap 'docker stop "$NAME" >/dev/null 2>&1 || true' EXIT
for _ in $(seq 1 60); do docker exec "$NAME" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
sleep 1
run() { docker exec -i "$NAME" psql -U postgres -v ON_ERROR_STOP=1 -q -X "$@"; }
run < supabase/tests/00_auth_stub.sql
for f in supabase/migrations/*.sql; do echo "applying $f"; run < "$f"; done
run < supabase/tests/security_test.sql
