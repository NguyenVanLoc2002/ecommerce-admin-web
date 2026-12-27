#!/usr/bin/env bash
set -euo pipefail
umask 077
root=$PWD
out="$RUNNER_TEMP/loyalty-pilot"
priv=$(mktemp -d)
mkdir -p "$out"
project="loyalty-pilot-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
export PILOT_PROJECT="$project" PILOT_COMPOSE="$root/customer/ci/integration/compose.yml"
compose=(docker compose -p "$project" -f "$root/customer/ci/integration/compose.yml")
api= adm= cust=
cleanup() {
  rc=$?
  trap - EXIT
  for pid in "$api" "$adm" "$cust"; do [[ -z "$pid" ]] || kill "$pid" 2>/dev/null || true; done
  if "${compose[@]}" down --volumes --remove-orphans >"$priv/cleanup.log" 2>&1; then echo "cleanup PASS" >> "$out/steps.txt"; else echo "cleanup FAIL" >> "$out/steps.txt"; rc=1; fi
  [[ -z $(docker ps -aq --filter "label=com.docker.compose.project=$project") ]] || rc=1
  [[ -z $(docker volume ls -q --filter "label=com.docker.compose.project=$project") ]] || rc=1
  (cd "$out"; find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum >SHA256SUMS)
  rm -rf "$priv"
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
for spec in "backend:$BACKEND_SHA" "admin:$ADMIN_SHA" "customer:$CUSTOMER_SHA"; do
  repo=${spec%%:*}; sha=${spec#*:}
  [[ $(git -C "$repo" rev-parse HEAD) == "$sha" ]]
  [[ -z $(git -C "$repo" status --porcelain) ]]
done
printf '{"backend":"%s","admin":"%s","customer":"%s","runner":"%s","database":"MariaDB 11.4","redis":"Redis 7.2","purpose":"synthetic-only isolated paired UI pilot","flags":"ephemeral local UI pilot only; no provider automation"}\n' "$BACKEND_SHA" "$ADMIN_SHA" "$CUSTOMER_SHA" "$GITHUB_SHA" > "$out/manifest.json"
export INTEGRATION_DB_PASSWORD=$(openssl rand -hex 24)
echo "::add-mask::$INTEGRATION_DB_PASSWORD"
"${compose[@]}" up -d --wait --wait-timeout 90 > "$priv/compose.log" 2>&1
db=$("${compose[@]}" port db 3306)
redis=$("${compose[@]}" port redis 6379)
sql() {
  "${compose[@]}" exec -T db sh -c 'MYSQL_PWD="$MARIADB_PASSWORD" exec mariadb --user="$MARIADB_USER" --batch "$MARIADB_DATABASE" "$@"' sh "$@"
}
sql -e 'SELECT VERSION() AS mariadb_version;' > "$out/service-versions.txt"
"${compose[@]}" exec -T redis redis-server --version >> "$out/service-versions.txt"
(cd backend; bash ./mvnw -B -ntp -DskipTests package > "$priv/package.log" 2>&1) || { echo "BE package FAIL"; exit 1; }
jar=$(find "$root/backend/target" -maxdepth 1 -name '*.jar' -type f -print -quit)
[[ -n "$jar" ]]
export SPRING_PROFILES_ACTIVE=dev SERVER_ADDRESS=127.0.0.1 SERVER_PORT=8080
export SPRING_DATASOURCE_URL="jdbc:mariadb://$db/integration" SPRING_DATASOURCE_USERNAME=integration SPRING_DATASOURCE_PASSWORD="$INTEGRATION_DB_PASSWORD"
export SPRING_DATA_REDIS_HOST=127.0.0.1 SPRING_DATA_REDIS_PORT="${redis##*:}" SPRING_DATA_REDIS_DATABASE=0 SPRING_CACHE_TYPE=redis
export SPRING_FLYWAY_ENABLED=true SPRING_FLYWAY_VALIDATE_ON_MIGRATE=true SPRING_JPA_HIBERNATE_DDL_AUTO=none
export APP_JWT_SECRET=$(openssl rand -hex 32) APP_AUTH_REFRESH_COOKIE_SECURE=false
export APP_CORS_ALLOWED_ORIGINS=http://127.0.0.1:4173,http://127.0.0.1:4174
export APP_PAYMENT_MOCK_ENABLED=false APP_PAYMENT_BASE_CALLBACK_URL=http://127.0.0.1:8080/api/v1/payments
export APP_PAYMENT_PAYPAL_ENABLED=false APP_PAYMENT_MOMO_ENABLED=false APP_STORAGE_R2_ENABLED=false APP_EMAIL_SMTP_ENABLED=false APP_CARRIER_AHAMOVE_ENABLED=false APP_CARRIER_GHN_ENABLED=false
echo "::add-mask::$APP_JWT_SECRET"
start_api() {
 (
 cd "$priv"
 exec java -Dspring.jpa.properties.hibernate.type.preferred_uuid_jdbc_type=CHAR -jar "$jar"
 ) > "$priv/api.log" 2>&1 &
 api=$!
 for i in $(seq 1 90); do
   if curl -fsS --noproxy '*' http://127.0.0.1:8080/actuator/health 2>/dev/null | grep -q '"status":"UP"'; then return; fi
   kill -0 "$api" 2>/dev/null || { echo 'API exited'; return 1; }
   sleep 2
 done
 return 1
}
start_api
sql -e 'SELECT version,success FROM flyway_schema_history ORDER BY installed_rank;' > "$out/flyway.tsv"
export E2E_BRONZE_EMAIL=pilot-bronze@example.test E2E_SILVER_EMAIL=pilot-silver@example.test E2E_GOLD_EMAIL=pilot-gold@example.test E2E_DIAMOND_EMAIL=pilot-diamond@example.test
export E2E_ADMIN_EMAIL=pilot-admin@example.test E2E_CUSTOMER_EMAIL=pilot-customer@example.test E2E_OTHER_EMAIL=pilot-other@example.test E2E_WAREHOUSE_EMAIL=pilot-warehouse@example.test E2E_SUPPORT_EMAIL=pilot-support@example.test E2E_DENIED_EMAIL=pilot-denied@example.test
for role in ADMIN CUSTOMER OTHER WAREHOUSE SUPPORT DENIED BRONZE SILVER GOLD DIAMOND; do
 var=E2E_${role}_PASSWORD
 printf -v "$var" 'Aa1!%s' "$(openssl rand -hex 20)"
 export "$var"
 echo "::add-mask::${!var}"
done
python3 - <<'PY'
import json, os, urllib.request
for role in ("ADMIN","CUSTOMER","OTHER","WAREHOUSE","SUPPORT","DENIED","BRONZE","SILVER","GOLD","DIAMOND"):
    req=urllib.request.Request("http://127.0.0.1:8080/api/v1/auth/register",data=json.dumps({"email":os.environ[f"E2E_{role}_EMAIL"],"password":os.environ[f"E2E_{role}_PASSWORD"],"firstName":"Pilot","lastName":"Synthetic"}).encode(),headers={"Content-Type":"application/json"})
    with urllib.request.urlopen(req) as r: assert r.status == 201
PY
sql <<'SQL'
START TRANSACTION;
INSERT INTO user_roles (user_id, role_id)
SELECT u.id,r.id FROM users u JOIN roles r ON r.name = 'ADMIN' WHERE u.email='pilot-admin@example.test';
INSERT INTO user_roles (user_id, role_id)
SELECT u.id,r.id FROM users u JOIN roles r ON r.name = 'STAFF' WHERE u.email IN ('pilot-warehouse@example.test','pilot-support@example.test','pilot-denied@example.test');
DELETE ur FROM user_roles ur JOIN users u ON u.id=ur.user_id JOIN roles r ON r.id=ur.role_id WHERE u.email IN ('pilot-admin@example.test','pilot-warehouse@example.test','pilot-support@example.test','pilot-denied@example.test') AND r.name='CUSTOMER';
UPDATE customers c JOIN users u ON u.id=c.user_id SET c.loyalty_points=500,c.qualifying_points=600,c.membership_recovery_points=0 WHERE u.email IN ('pilot-customer@example.test','pilot-other@example.test');
UPDATE customers c JOIN users u ON c.user_id=u.id SET c.loyalty_points=500,c.qualifying_points=CASE u.email WHEN 'pilot-bronze@example.test' THEN 1 WHEN 'pilot-silver@example.test' THEN 500 WHEN 'pilot-gold@example.test' THEN 1500 ELSE 3000 END,c.membership_recovery_points=0 WHERE u.email IN ('pilot-bronze@example.test','pilot-silver@example.test','pilot-gold@example.test','pilot-diamond@example.test');
INSERT INTO addresses(id,customer_id,receiver_name,phone_number,street_address,ward,city,province_code,ward_code,is_default,created_at,updated_at)
SELECT UUID(),c.id,'Pilot Synthetic','0900000000','100 Test Street','QC Ward','QC City','79','00001',TRUE,NOW(),NOW()
FROM customers c JOIN users u ON u.id=c.user_id WHERE u.email IN ('pilot-customer@example.test','pilot-other@example.test','pilot-bronze@example.test','pilot-silver@example.test','pilot-gold@example.test','pilot-diamond@example.test');
COMMIT;
SQL
for role in BRONZE SILVER GOLD DIAMOND; do
  email=E2E_${role}_EMAIL
  addr=PILOT_${role}_ADDRESS
  printf -v "$addr" "%s" "$(sql -N -e "SELECT a.id FROM addresses a JOIN customers c ON a.customer_id=c.id JOIN users u ON u.id=c.user_id WHERE u.email='${!email}';")"
  export "$addr"
done
export APP_LOYALTY_STAFF_WAREHOUSE=$(sql -N -e "SELECT id FROM users WHERE email='pilot-warehouse@example.test';")
export APP_LOYALTY_STAFF_SUPPORT=$(sql -N -e "SELECT id FROM users WHERE email='pilot-support@example.test';")
export PILOT_ADDRESS=$(sql -N -e "SELECT a.id FROM addresses a JOIN customers c ON c.id=a.customer_id JOIN users u ON u.id=c.user_id WHERE u.email='pilot-customer@example.test';")
# Restart isolated process only to apply fixture actor allowlists.
kill "$api"; wait "$api" || true
start_api
export VITE_API_BASE_URL=http://127.0.0.1:8080/api/v1
export VITE_SITE_URL=http://127.0.0.1:4173 VITE_ENABLE_LOYALTY_PILOT=true VITE_LOYALTY_PILOT_ENABLED=true
(cd admin; npm ci --no-audit --no-fund > "$priv/admin-install.log" 2>&1; npm run build > "$priv/admin-build.log" 2>&1)
(cd customer; npm ci --no-audit --no-fund > "$priv/customer-install.log" 2>&1; npm run build > "$priv/customer-build.log" 2>&1; npx playwright install --with-deps chromium > "$priv/chromium.log" 2>&1)
(cd admin; exec ./node_modules/.bin/vite preview --host 127.0.0.1 --port 4174 --strictPort) > "$priv/admin.log" 2>&1 & adm=$!
(cd customer; exec ./node_modules/.bin/vite preview --host 127.0.0.1 --port 4173 --strictPort) > "$priv/customer.log" 2>&1 & cust=$!
for port in 4173 4174; do
  for i in $(seq 1 30); do curl -fsS "http://127.0.0.1:$port/" >/dev/null 2>&1 && break; sleep 1; done
  curl -fsS "http://127.0.0.1:$port/" >/dev/null
done
snapshot() {
sql <<'SQL'
SELECT c.id,c.loyalty_points,c.qualifying_points,c.membership_recovery_points FROM customers c JOIN users u ON c.user_id=u.id WHERE u.email='pilot-customer@example.test';
SELECT id,available_stock,customer_limit,version FROM loyalty_rewards ORDER BY id;
SELECT id,reward_id,customer_id,points,status,accepted_at,target_at,received_at,restock_pending FROM loyalty_redemptions ORDER BY accepted_at;
SELECT id,redemption_id,source_type,available_before,available_delta,available_after,qualifying_delta,recovery_delta,original_debit_id,tier_before,tier_after FROM customer_membership_ledger WHERE redemption_id IS NOT NULL ORDER BY id;
SELECT redemption_id,action,actor_id,document_ref,occurred_at,available_before,available_after FROM loyalty_redemption_events ORDER BY id;
SELECT customer_id,reward_id,program_id,SUM(status<>'CANCELLED') AS quota_used FROM loyalty_redemptions GROUP BY customer_id,reward_id,program_id;
SELECT COUNT(*) AS order_count FROM orders;
SQL
}
# Fixture seed and UI execution run separately, snapshot before/after.
cp qa/loyalty-pilot/pilot.mjs customer/.loyalty-pilot.mjs
export PILOT_OUT="$out"
(cd customer; node .loyalty-pilot.mjs seed)
snapshot > "$out/before.tsv"
rc=0
(cd customer; node .loyalty-pilot.mjs run) || rc=$?
snapshot > "$out/after.tsv"
if ((rc==0)); then
 # two redemptions must each have a single debit and at most one reversal; no negative balances or orders.
 sql -N -e "SELECT IF(COUNT(*)=2 AND SUM(d=1)=2 AND SUM(r=1)=2,1,0) FROM (SELECT redemption_id,SUM(source_type='REDEMPTION_DEBIT') d,SUM(source_type='REDEMPTION_REVERSAL') r FROM customer_membership_ledger WHERE redemption_id IS NOT NULL GROUP BY redemption_id) q;" | grep -qx 1
 sql -N -e "SELECT IF(COUNT(*)=0,1,0) FROM customers WHERE loyalty_points<0;" | grep -qx 1
 sql -N -e "SELECT IF(COUNT(*)=0,1,0) FROM loyalty_rewards WHERE available_stock<0;" | grep -qx 1
 sql -N -e "SELECT IF(COUNT(*)=0,1,0) FROM orders;" | grep -qx 1
 sql -N -e "SELECT IF(c.loyalty_points=500 AND c.qualifying_points=600 AND c.membership_recovery_points=0,1,0) FROM customers c JOIN users u ON u.id=c.user_id WHERE u.email='pilot-customer@example.test';" | grep -qx 1
 sql -N -e "SELECT IF(COUNT(*)=1,1,0) FROM loyalty_redemptions WHERE status<>'CANCELLED';" | grep -qx 1
 # Independently compare browser API readbacks to committed ledger columns, without exporting PII.
 sql -e "SELECT id,redemption_id,source_type,available_before,available_delta,available_after,qualifying_delta,recovery_delta,original_debit_id,tier_before,tier_after FROM customer_membership_ledger WHERE redemption_id IS NOT NULL ORDER BY id;" > "$out/ledger-canonical.tsv"
 python3 - "$out" <<'PY'
import csv,json,pathlib,sys
p=pathlib.Path(sys.argv[1])
observed=json.loads((p/'ui-ledger-readback.json').read_text())
ids=json.loads((p/'redemption-ids.json').read_text())
keys={'id':'id','redemptionId':'redemption_id','type':'source_type','availableBefore':'available_before','availableDelta':'available_delta','availableAfter':'available_after','qualifyingDelta':'qualifying_delta','recoveryDelta':'recovery_delta','originalDebitId':'original_debit_id','tierBefore':'tier_before','tierAfter':'tier_after'}
numeric={'id','availableBefore','availableDelta','availableAfter','qualifyingDelta','recoveryDelta','originalDebitId'}
def cast(k,v): return None if v=='NULL' else int(v) if k in numeric else v
with (p/'ledger-canonical.tsv').open() as f:
    db=[{k:cast(k,r[v]) for k,v in keys.items()} for r in csv.DictReader(f,delimiter='\t')]
assert len(db)==4 and len({row['id'] for row in db})==4
canonical={r['id']:r for r in db}
ledger=observed['ledger']
assert len(ledger)==5
assert sum(len(item['rows']) for item in ledger)==9
for item in ledger:
    for row in item['rows']:
        assert canonical[row['id']]==row, (item['surface'],item['redemptionId'],row['id'])
for surface in ('admin','customer'):
    for id in ids.values():
        assert any(r['surface']==surface and r['redemptionId']==id and len(r['rows'])==2 for r in ledger)
assert {r['redemptionId']:r['status'] for r in observed['history']}=={ids['cancelled']:'CANCELLED',ids['refunded']:'REFUNDED'}
assert all(r['points']==80 for r in observed['history'])
for row in ledger:
    assert (p/row['screenshot']).stat().st_size>0
assert (p/'14-customer-history.png').stat().st_size>0
proof={'status':'PASS','canonical_rows':len(db),'browser_api_readbacks':len(ledger),'row_comparisons':sum(len(item['rows']) for item in ledger),'same_redemption_ids_in_history':list(ids.values()),'assertions':'Actual rendered rows before screenshots; API and committed canonical DB match all recorded row fields.'}
(p/'ledger-comparison.json').write_text(json.dumps(proof,indent=2)+'\n')
PY
 echo "UI actual ledger/API/canonical DB match PASS" >> "$out/steps.txt"
 echo "canonical database invariants PASS" >> "$out/steps.txt"
 (cd customer; node .loyalty-pilot.mjs tiers)
 sql -e "SELECT l.redemption_id,l.source_type,l.available_delta,l.qualifying_delta,l.recovery_delta,l.tier_before,l.tier_after FROM customer_membership_ledger l JOIN customers c ON c.id=l.customer_id JOIN users u ON u.id=c.user_id WHERE u.email IN ('pilot-bronze@example.test','pilot-silver@example.test','pilot-gold@example.test','pilot-diamond@example.test') ORDER BY l.id;" > "$out/tier-ledger.tsv"
fi
exit "$rc"
