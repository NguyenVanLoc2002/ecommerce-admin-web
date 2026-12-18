#!/usr/bin/env bash
set -euo pipefail

cd -- "${ADMIN_PROJECT_DIR:-$(dirname "$0")/..}"
backend=$(realpath "${1:?Pass the path to the pinned backend checkout}")
expected=${ADMIN_BACKEND_REF:-$(cat ci/backend-ref)}
[[ $expected =~ ^[0-9a-f]{40}$ ]]
jar="$backend/target/ecommerce-backend-0.0.1-SNAPSHOT.jar"

if [[ $(git -C "$backend" rev-parse HEAD) != "$expected" ]] ||
   [[ -n $(git -C "$backend" status --porcelain) ]] ||
   [[ ! -f $jar ]]; then
  echo "Build the pinned backend ($expected) in a clean checkout before running tests." >&2
  exit 1
fi
if [[ -n $(ss -H -ltn 'sport = :8080') ]]; then
  echo 'Port 8080 is in use. The suite requires its own local backend.' >&2
  exit 1
fi

umask 077
sandbox=$(mktemp -d)
db="admin-auth-db-${sandbox##*.}"
redis="admin-auth-redis-${sandbox##*.}"
backend_pid=
db_id=
redis_id=
cleanup() {
  if [[ -n $backend_pid ]]; then
    kill "$backend_pid" 2>/dev/null || true
    wait "$backend_pid" 2>/dev/null || true
  fi
  if [[ -n $db_id ]]; then docker rm -fv "$db_id" >/dev/null; fi
  if [[ -n $redis_id ]]; then docker rm -fv "$redis_id" >/dev/null; fi
  rm -r "$sandbox"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

wait_for() {
  local seconds=$1 message=$2
  shift 2
  local deadline=$((SECONDS + seconds))
  until "$@" >/dev/null 2>&1; do
    if (( SECONDS >= deadline )); then
      echo "$message" >&2
      return 1
    fi
    sleep 1
  done
}

export MARIADB_DATABASE=admin_auth MARIADB_USER=admin_auth
export MARIADB_PASSWORD MARIADB_ROOT_PASSWORD
MARIADB_PASSWORD=$(openssl rand -hex 24)
MARIADB_ROOT_PASSWORD=$(openssl rand -hex 24)
db_id=$(docker run -d --name "$db" -p 127.0.0.1::3306 \
  -e MARIADB_DATABASE -e MARIADB_USER -e MARIADB_PASSWORD -e MARIADB_ROOT_PASSWORD mariadb:11.4)
redis_id=$(docker run -d --name "$redis" -p 127.0.0.1::6379 redis:7.2-alpine)
wait_for 60 'MariaDB did not finish initializing.' \
  docker exec "$db_id" healthcheck.sh --connect --innodb_initialized
wait_for 30 'Redis is unavailable.' docker exec "$redis_id" redis-cli ping
db_addr=$(docker port "$db_id" 3306/tcp)
redis_addr=$(docker port "$redis_id" 6379/tcp)

(
  cd "$sandbox"
  exec env -i PATH="$PATH" HOME="$sandbox" \
    TZ=UTC SPRING_PROFILES_ACTIVE=dev SERVER_ADDRESS=127.0.0.1 SERVER_PORT=8080 \
    SPRING_DATASOURCE_URL="jdbc:mariadb://$db_addr/$MARIADB_DATABASE" \
    SPRING_DATASOURCE_USERNAME="$MARIADB_USER" SPRING_DATASOURCE_PASSWORD="$MARIADB_PASSWORD" \
    SPRING_DATA_REDIS_HOST=127.0.0.1 SPRING_DATA_REDIS_PORT="${redis_addr##*:}" SPRING_CACHE_TYPE=redis \
    SPRING_JPA_HIBERNATE_DDL_AUTO=none SPRING_FLYWAY_ENABLED=true \
    SPRING_FLYWAY_VALIDATE_ON_MIGRATE=true APP_JWT_SECRET="$(openssl rand -hex 32)" \
    APP_AUTH_REFRESH_COOKIE_SECURE=false APP_STORAGE_R2_ENABLED=false APP_EMAIL_SMTP_ENABLED=false \
    APP_LOYALTY_STAFF_SUPPORT=71000000-0000-4000-8000-000000000201 \
    APP_CARRIER_AHAMOVE_ENABLED=false APP_PAYMENT_MOCK_ENABLED=false \
    APP_PAYMENT_MOMO_ENABLED=false APP_PAYMENT_PAYPAL_ENABLED=false \
    java -Dspring.jpa.properties.hibernate.type.preferred_uuid_jdbc_type=CHAR -jar "$jar"
) >"$sandbox/backend.log" 2>&1 &
backend_pid=$!

backend_healthy() {
  kill -0 "$backend_pid" &&
    curl --noproxy '*' -fsS --max-time 3 http://127.0.0.1:8080/actuator/health |
    jq -e '.status == "UP"'
}
deadline=$((SECONDS + 90))
until backend_healthy >/dev/null 2>&1; do
  if ! kill -0 "$backend_pid" 2>/dev/null || (( SECONDS >= deadline )); then
    echo "Pinned backend did not become healthy." >&2
    tail -60 "$sandbox/backend.log" >&2
    exit 1
  fi
  sleep 1
done

cat ci/auth-fixture.sql ci/customer-detail-fixture.sql ci/customer-purchase-fixture.sql \
  ci/inventory-excel-fixture.sql ci/customer-membership-fixture.sql ci/staff-permissions-fixture.sql \
  ci/customer-analytics-fixture.sql | docker exec -i "$db_id" sh -c \
  'MYSQL_PWD="$MARIADB_PASSWORD" exec mariadb --user="$MARIADB_USER" "$MARIADB_DATABASE"'
unset MARIADB_PASSWORD MARIADB_ROOT_PASSWORD
printf 'Backend %s healthy on localhost:8080, seeded synthetic admin and customer orders.\n' "$expected"
# These synthetic credentials match ci/auth-fixture.sql in this sandbox.
E2E_ADMIN_EMAIL=admin-ci@example.test E2E_ADMIN_PASSWORD=AdminFixture123 \
  ADMIN_CUSTOMER_FIXTURE=1 ADMIN_INVENTORY_EXCEL_FIXTURE=1 ADMIN_MEMBERSHIP_FIXTURE=1 \
  ADMIN_STAFF_PERMISSIONS_FIXTURE=1 ADMIN_CUSTOMER_ANALYTICS_FIXTURE=1 npm test
