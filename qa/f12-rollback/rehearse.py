from pathlib import Path
import contextlib, csv, datetime as dt, hashlib, io, json, os, re, secrets, subprocess, tempfile, time, urllib.request, urllib.error, uuid, xml.etree.ElementTree as ET

ROOT=Path.cwd()
OUT=Path(os.environ["RUNNER_TEMP"])/"f12-mixed-rollback"
OUT.mkdir(parents=True,exist_ok=True)
PRIVATE=tempfile.TemporaryDirectory()
PRIV=Path(PRIVATE.name)
ENV=os.environ.copy()
NAMES={"old":"OLD_BACKEND_SHA","new":"NEW_BACKEND_SHA","customer":"CUSTOMER_SHA"}
PROJECT=f"f12-mixed-{ENV['GITHUB_RUN_ID']}-{ENV['GITHUB_RUN_ATTEMPT']}"
COMPOSE=["docker","compose","-p",PROJECT,"-f",str(ROOT/"customer/ci/integration/compose.yml")]
API="http://127.0.0.1:8080/api/v1"
LOY="/admin/loyalty"
ROLES=["SUPER","ADMIN","CUSTOMER","WAREHOUSE"]
ACCOUNTS={r:{"email":"rollback-"+r.lower()+"@example.test","password":"Aa1!"+secrets.token_hex(20)} for r in ROLES}
ENV["INTEGRATION_DB_PASSWORD"]=secrets.token_hex(24)
ENV["APP_JWT_SECRET"]=secrets.token_hex(32)
for s in [ENV["INTEGRATION_DB_PASSWORD"],ENV["APP_JWT_SECRET"],*(r["password"] for r in ACCOUNTS.values())]:
    print(f"::add-mask::{s}",flush=True)
STEPS=[]
PROC=None
phase="setup"
manifest={"runner":ENV["GITHUB_SHA"],"backendOld":ENV["OLD_BACKEND_SHA"],"backendNew":ENV["NEW_BACKEND_SHA"],
          "customerCompose":ENV["CUSTOMER_SHA"],"purpose":"disposable-mixed-version-only; no real data, no production",
          "migration":"V87->V88->old executable on V88->V88 executable; no down migration or repair",
          "java":"17","database":"MariaDB 11.4","redis":"Redis 7.2"}
def save(path,data):
    (OUT/path).write_text(json.dumps(data,indent=2,sort_keys=True)+"\n")
save("manifest.json",manifest)
def run(args, cwd=ROOT, capture=True, **kwargs):
    return subprocess.run(args,cwd=cwd,env=ENV,check=True,text=True,
                          stdout=subprocess.PIPE if capture else None,
                          stderr=subprocess.PIPE if capture else None,**kwargs).stdout
def sql(query):
    return run(COMPOSE+["exec","-T","db","sh","-c",
        'MYSQL_PWD="$MARIADB_PASSWORD" exec mariadb --user="$MARIADB_USER" --batch "$MARIADB_DATABASE" -e "$1"',"sh",query])
def rows(query):
    return [{k:(None if v=="NULL" else v) for k,v in row.items()} for row in csv.DictReader(io.StringIO(sql(query)),delimiter="\t")]
def scalar(query):
    result=rows(query)
    assert len(result)==1 and len(result[0])==1
    return next(iter(result[0].values()))
def uuidv(v):
    return str(uuid.UUID(str(v)))
def q(v):
    return "'"+uuidv(v)+"'"
def now():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="microseconds").replace("+00:00","Z")
def call(token,method,path,expect,body=None,key=None):
    h={"Content-Type":"application/json"}
    if token:h["Authorization"]="Bearer "+token
    if key:h["Idempotency-Key"]=key
    req=urllib.request.Request(API+path,data=None if body is None else json.dumps(body).encode(),headers=h,method=method)
    try:
        with urllib.request.urlopen(req,timeout=30) as r:
            code=r.status; raw=r.read()
    except urllib.error.HTTPError as e:
        code=e.code; raw=e.read()
    # paths used below are safe synthetic UUIDs, do not record token or body.
    with (OUT/"http.tsv").open("a") as f:f.write(f"{phase}\t{method}\t{path}\t{code}\n")
    if code!=expect:
        try:
            err=json.loads(raw); errcode=err.get("code","")
            if not re.fullmatch(r"[0-9A-Za-z_-]{0,80}",str(errcode)):errcode=""
        except Exception:errcode=""
        raise AssertionError(f"{method} {path} expected {expect}, got {code}, code={errcode}")
    data=json.loads(raw).get("data")
    return data
def auth(role):
    return call(None,"POST","/auth/login",200,ACCOUNTS[role])["tokens"]["accessToken"]
def actor(token):
    return uuidv(call(token,"GET","/admin/permissions/me",200)["userId"])
def key():
    return str(uuid.uuid4())
def grant(token,uid,code):
    user="/admin/users/"+uuidv(uid)+"/permissions"
    current=call(token,"GET",user,200)
    changed=call(token,"PUT",user+"/"+code+"/override",200,{"scope":{"type":"GLOBAL","key":""},"mode":"ALLOW","version":current["version"],"reason":"Synthetic rollback permission"})
    assert any(p["code"]==code and p["allowed"] for p in changed["permissions"])
def create_case(token,fixture):
    d=call(token,"POST","/loyalty/redemptions",201,{"rewardId":fixture["rewardId"],"rewardVersion":fixture["rewardVersion"],"addressId":fixture["address"]},key())
    assert d["status"]=="ACCEPTED"
    return uuidv(d["redemptionId"]),d
def op(token,id):
    return call(token,"GET",LOY+"/redemptions/"+uuidv(id)+"/operations",200)
def history(token,id):
    return call(token,"GET",LOY+"/redemptions/"+uuidv(id)+"/operations/history?page=0&size=100",200)
def action(token,id,name,receipt=None):
    body={"action":name,"reason":"Synthetic rollback action","documentRef":"ROLLBACK-QA-"+name,"restockConfirmed":False}
    if receipt:body["receivedAt"]=receipt
    return call(token,"POST",LOY+"/redemptions/"+uuidv(id)+"/actions",200,body,key())
def claim(token,id,mode):
    return call(token,"POST","/loyalty/redemptions/"+uuidv(id)+"/claims",200,{"reason":"Synthetic claim","claimType":mode,"documentRef":"ROLLBACK-QA-"+mode},key())
def cancel(token,id):
    return call(token,"POST","/loyalty/redemptions/"+uuidv(id)+"/cancel",200,{"reason":"Synthetic cancel"},key())
def snapshot(f):
    ids="("+",".join(q(x) for x in f["redemptions"])+")"
    tables={
     "redemptions":f"SELECT id,status,points,received_at,accepted_at,restock_pending FROM loyalty_redemptions WHERE id IN {ids} ORDER BY id",
     "operations":f"SELECT redemption_id,revision,cycle_id,assignee_id,assignment_known,preparation FROM loyalty_redemption_operations WHERE redemption_id IN {ids} ORDER BY redemption_id",
     "history":f"SELECT id,redemption_id,revision,action,actor_id,occurred_at,permission_scope,before_cycle_id,before_assignee_id,before_assignment_known,before_preparation,after_cycle_id,after_assignee_id,after_assignment_known,after_preparation FROM loyalty_operations_history WHERE redemption_id IN {ids} ORDER BY id",
     "events":f"SELECT id,redemption_id,action,occurred_at,operations_cycle_id,operations_assignee_id,operations_assignment_known,available_before,available_after FROM loyalty_redemption_events WHERE redemption_id IN {ids} ORDER BY id",
     "ledger":f"SELECT id,redemption_id,source_type,available_delta,available_before,available_after,qualifying_delta,recovery_delta,original_debit_id,tier_before,tier_after FROM customer_membership_ledger WHERE redemption_id IN {ids} ORDER BY id",
     "reward":"SELECT available_stock,customer_limit,version FROM loyalty_rewards WHERE id="+q(f["rewardId"]),
     "customer":"SELECT loyalty_points,qualifying_points,membership_recovery_points FROM customers WHERE id="+q(f["customerId"]),
     "quota":"SELECT COUNT(*) AS used FROM loyalty_redemptions WHERE customer_id="+q(f["customerId"])+" AND reward_id="+q(f["rewardId"])+" AND program_id="+q(f["programId"])+" AND status <> 'CANCELLED'",
     "orders":"SELECT COUNT(*) AS count FROM orders",
     "migration":"SELECT version,success FROM flyway_schema_history WHERE version IN ('67','73','87','88') ORDER BY installed_rank"
    }
    return {k:rows(v) for k,v in tables.items()}
def health():
    with urllib.request.urlopen("http://127.0.0.1:8080/actuator/health",timeout=2) as r:
        return json.loads(r.read()).get("status")=="UP"
def stop():
    global PROC
    if PROC is not None:
        PROC.terminate()
        try:PROC.wait(timeout=35)
        except subprocess.TimeoutExpired:PROC.kill();PROC.wait(timeout=5)
        PROC=None
def safe_startup_error(path):
    # Whitelist error classes/keywords only, never raw private logs.
    content=path.read_text(errors="replace") if path.exists() else ""
    classes=sorted(set(re.findall(r"\b[A-Za-z][A-Za-z0-9]*(?:Exception|Error)\b",content)))
    needles=["Future migration","future migration","Validate failed","Migration checksum mismatch","APPLICATION FAILED TO START","Access denied for user","Unknown column","doesn't exist","Communications link failure","BeanCreationException","FlywayValidateException","FlywayMigrateException"]
    return {"exceptionClasses":classes[-30:],"diagnosticMarkers":[x for x in needles if x in content]}
def start(jar,label):
    global PROC,phase
    phase=label
    assert PROC is None
    portpath=PRIV/(label+".log")
    with portpath.open("w") as log:
        PROC=subprocess.Popen(["java","-Dspring.jpa.properties.hibernate.type.preferred_uuid_jdbc_type=CHAR","-jar",str(jar)],cwd=PRIV,env=ENV,stdout=log,stderr=subprocess.STDOUT)
    deadline=time.monotonic()+180
    while time.monotonic()<deadline:
        try:
            if health():return
        except Exception:pass
        if PROC.poll() is not None:break
        time.sleep(2)
    save("startup-failure-"+label+".json",safe_startup_error(portpath))
    raise AssertionError(label+" cold startup did not become healthy")
def step(name,fn):
    begin=time.monotonic()
    try:
        result=fn();STEPS.append({"name":name,"status":"PASS","seconds":round(time.monotonic()-begin,3)})
        print("PASS "+name,flush=True)
        return result
    except BaseException as e:
        STEPS.append({"name":name,"status":"FAIL","seconds":round(time.monotonic()-begin,3),"cause":str(e)[:260] if isinstance(e,AssertionError) else type(e).__name__})
        print("FAIL "+name,flush=True)
        raise
def build(folder):
    with (PRIV/(folder+"-build.log")).open("w") as log:
        p=subprocess.run(["bash","./mvnw","-B","-ntp","-DskipTests","package"],cwd=ROOT/folder,env=ENV,stdout=log,stderr=subprocess.STDOUT)
    if p.returncode:
        save(folder+"-build-failure.json",safe_startup_error(PRIV/(folder+"-build.log")))
        raise AssertionError(folder+" package failed")
    jars=list((ROOT/folder/"target").glob("*.jar"))
    assert len(jars)==1,"expected one runnable jar"
    return jars[0]
def main():
    global phase
    for name,path in [("old","backend-old"),("new","backend-new"),("customer","customer")]:
        assert run(["git","rev-parse","HEAD"],cwd=ROOT/path).strip()==ENV[NAMES[name]]
        assert run(["git","status","--porcelain"],cwd=ROOT/path).strip()==""
    assert os.environ["GITHUB_REF_NAME"]=="qa/wave7-f12-mixed-rollback"
    old=step("build_exact_V87",lambda:build("backend-old"))
    new=step("build_exact_V88",lambda:build("backend-new"))
    save("jar-hashes.json",{name:hashlib.file_digest(j.open("rb"),"sha256").hexdigest() for name,j in [("old",old),("new",new)]})
    step("start_disposable_MariaDB11_4_Redis7_2",lambda:run(COMPOSE+["up","-d","--wait","--wait-timeout","90"]))
    db=run(COMPOSE+["port","db","3306"]).strip()
    redis=run(COMPOSE+["port","redis","6379"]).strip()
    assert re.fullmatch(r"(?:127\.0\.0\.1|0\.0\.0\.0):[0-9]+",db)
    assert re.fullmatch(r"(?:127\.0\.0\.1|0\.0\.0\.0):[0-9]+",redis)
    ENV.update({
        "SPRING_PROFILES_ACTIVE":"dev","SERVER_ADDRESS":"127.0.0.1","SERVER_PORT":"8080",
        "SPRING_DATASOURCE_URL":f"jdbc:mariadb://127.0.0.1:{db.split(':')[-1]}/integration",
        "SPRING_DATASOURCE_USERNAME":"integration","SPRING_DATASOURCE_PASSWORD":ENV["INTEGRATION_DB_PASSWORD"],
        "SPRING_DATA_REDIS_HOST":"127.0.0.1","SPRING_DATA_REDIS_PORT":redis.split(":")[-1],"SPRING_DATA_REDIS_DATABASE":"0","SPRING_CACHE_TYPE":"redis",
        "SPRING_FLYWAY_ENABLED":"true","SPRING_FLYWAY_VALIDATE_ON_MIGRATE":"true","SPRING_JPA_HIBERNATE_DDL_AUTO":"none",
        "APP_AUTH_REFRESH_COOKIE_SECURE":"false","APP_CORS_ALLOWED_ORIGINS":"http://127.0.0.1:4173,http://127.0.0.1:4174",
        "APP_PAYMENT_MOCK_ENABLED":"false","APP_PAYMENT_BASE_CALLBACK_URL":"http://127.0.0.1:8080/api/v1/payments",
        "APP_PAYMENT_PAYPAL_ENABLED":"false","APP_PAYMENT_MOMO_ENABLED":"false","APP_STORAGE_R2_ENABLED":"false","APP_EMAIL_SMTP_ENABLED":"false","APP_CARRIER_AHAMOVE_ENABLED":"false","APP_CARRIER_GHN_ENABLED":"false"
    })
    (OUT/"services.txt").write_text(sql("SELECT VERSION() AS mariadb_version;")+run(COMPOSE+["exec","-T","redis","redis-server","--version"]))
    step("V87_cold_start",lambda:start(old,"v87_initial"))
    assert scalar("SELECT MAX(CAST(version AS UNSIGNED)) AS max_version FROM flyway_schema_history WHERE success")== "87"
    (OUT/"v87-migrations.tsv").write_text(sql("SELECT version,success FROM flyway_schema_history ORDER BY installed_rank"))
    def seed():
        for r in ROLES:
            call(None,"POST","/auth/register",201,{**ACCOUNTS[r],"firstName":"Rollback","lastName":"Synthetic"})
        # only pre-authorized synthetic fixture setup uses direct SQL.
        sql("""
        START TRANSACTION;
        INSERT INTO user_roles(user_id,role_id)
        SELECT u.id,r.id FROM users u JOIN roles r ON r.name='SUPER_ADMIN' WHERE u.email='rollback-super@example.test';
        INSERT INTO user_roles(user_id,role_id)
        SELECT u.id,r.id FROM users u JOIN roles r ON r.name='ADMIN' WHERE u.email='rollback-admin@example.test';
        INSERT INTO user_roles(user_id,role_id)
        SELECT u.id,r.id FROM users u JOIN roles r ON r.name='STAFF' WHERE u.email='rollback-warehouse@example.test';
        DELETE ur FROM user_roles ur JOIN users u ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE u.email IN ('rollback-super@example.test','rollback-admin@example.test','rollback-warehouse@example.test') AND r.name='CUSTOMER';
        UPDATE customers c JOIN users u ON c.user_id=u.id SET loyalty_points=500,qualifying_points=600,membership_recovery_points=0 WHERE u.email='rollback-customer@example.test';
        INSERT INTO addresses(id,customer_id,receiver_name,phone_number,street_address,ward,city,province_code,ward_code,is_default,created_at,updated_at)
        SELECT UUID(),c.id,'Rollback Synthetic','0900000000','100 Test Street','QC Ward','QC City','79','00001',TRUE,NOW(),NOW()
        FROM customers c JOIN users u ON u.id=c.user_id WHERE u.email='rollback-customer@example.test';
        COMMIT;
        """)
    step("synthetic_fixture_accounts",seed)
    ENV["APP_LOYALTY_STAFF_WAREHOUSE"]=uuidv(scalar("SELECT id FROM users WHERE email='rollback-warehouse@example.test'"))
    # Restart old with valid actor allowlist configuration before first business writes.
    stop();step("V87_restart_fixture_config",lambda:start(old,"v87_configured"))
    admin=auth("ADMIN");customer=auth("CUSTOMER")
    def old_accept():
        program=call(admin,"POST",LOY+"/programs",201,{"name":"Synthetic rollback program","provinceCodes":["79"],"startsAt":(dt.datetime.now(dt.timezone.utc)-dt.timedelta(days=1)).isoformat(),"endsAt":(dt.datetime.now(dt.timezone.utc)+dt.timedelta(days=1)).isoformat()},key())
        call(admin,"PUT",LOY+"/programs/"+uuidv(program["id"])+"/publication",200,{"version":program["version"],"published":True},key())
        reward=call(admin,"POST",LOY+"/rewards",201,{"programId":program["id"],"name":"Synthetic rollback gift","points":80,"availableStock":6,"customerLimit":6},key())
        reward=call(admin,"PUT",LOY+"/rewards/"+uuidv(reward["id"])+"/publication",200,{"version":reward["version"],"published":True},key())
        f={"programId":uuidv(program["id"]),"rewardId":uuidv(reward["id"]),"rewardVersion":reward["version"],
           "address":uuidv(scalar("SELECT a.id FROM addresses a JOIN customers c ON a.customer_id=c.id JOIN users u ON u.id=c.user_id WHERE u.email='rollback-customer@example.test'")),
           "customerId":uuidv(scalar("SELECT c.id FROM customers c JOIN users u ON u.id=c.user_id WHERE u.email='rollback-customer@example.test'"))}
        legacy,_=create_case(customer,f)
        f["redemptions"]=[legacy]
        legacyLedger=rows("SELECT id,redemption_id,source_type,available_delta,available_before,available_after,qualifying_delta,recovery_delta,original_debit_id,tier_before,tier_after FROM customer_membership_ledger WHERE redemption_id="+q(legacy)+" ORDER BY id")
        legacyEvents=rows("SELECT id,redemption_id,action,occurred_at,available_before,available_after FROM loyalty_redemption_events WHERE redemption_id="+q(legacy)+" ORDER BY id")
        assert len(legacyLedger)==1 and legacyLedger[0]["available_delta"]=="-80"
        save("pre-v88.json",{"fixture":f,"ledger":legacyLedger,"events":legacyEvents})
        return f,legacyLedger,legacyEvents
    f,legacyLedger,legacyEvents=step("V87_legacy_redemption_real_HTTP",old_accept)
    legacy=f["redemptions"][0]
    stop();step("V88_migrate_existing_V87_database_cold_start",lambda:start(new,"v88_migrated"))
    assert scalar("SELECT MAX(CAST(version AS UNSIGNED)) AS max_version FROM flyway_schema_history WHERE success")=="88"
    assert scalar("SELECT COUNT(*) AS n FROM flyway_schema_history WHERE version='88' AND success=1")=="1"
    assert int(scalar("SELECT COUNT(*) AS n FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME LIKE 'loyalty_ops_%'"))==6
    (OUT/"v88-migrations.tsv").write_text(sql("SELECT version,success FROM flyway_schema_history ORDER BY installed_rank"))
    (OUT/"v88-triggers.tsv").write_text(sql("SELECT TRIGGER_NAME,EVENT_OBJECT_TABLE,EVENT_MANIPULATION,ACTION_TIMING FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME LIKE 'loyalty_ops_%' ORDER BY TRIGGER_NAME"))
    admin=auth("ADMIN");customer=auth("CUSTOMER")
    def new_metadata():
        supertoken=auth("SUPER")
        uid=actor(admin)
        staff=ENV["APP_LOYALTY_STAFF_WAREHOUSE"]
        for c in ["loyalty.assignment.manage","loyalty.preparation.write","loyalty.report.read"]:grant(supertoken,uid,c)
        leg=op(admin,legacy)
        assert leg["revision"]==0 and leg["cycleId"] is None and leg["preparation"] is None and leg["assignmentKnown"] is False
        assert scalar("SELECT COUNT(*) AS n FROM loyalty_redemption_operations WHERE redemption_id="+q(legacy))=="0"
        assert len(history(admin,legacy)["items"])==0
        fresh,_=create_case(customer,f);f["redemptions"].append(fresh)
        meta=op(admin,fresh)
        assert meta["preparation"]=="NOT_STARTED" and meta["assignmentKnown"] is True and meta["assigneeId"] is None
        firstcycle=uuidv(meta["cycleId"])
        assigned=call(admin,"PUT",LOY+"/redemptions/"+fresh+"/operations/assignment",200,{"revision":meta["revision"],"assigneeId":staff,"reason":"Synthetic pre-rollback assignment"},key())
        assert assigned["assigneeId"]==staff and assigned["cycleId"]==firstcycle
        prep=call(admin,"PUT",LOY+"/redemptions/"+fresh+"/operations/preparation",200,{"revision":assigned["revision"],"preparation":"PREPARING","reason":"Synthetic pre-rollback prep"},key())
        assert prep["preparation"]=="PREPARING" and prep["assigneeId"]==staff
        before=snapshot(f);save("v88-before-old-restart.json",before)
        assert [r["action"] for r in before["history"] if r["redemption_id"]==fresh]==["CREATE_CYCLE","ASSIGN","PREPARE"]
        return fresh,firstcycle,staff,before
    fresh,cycle,staff,before=step("V88_legacy_UNKNOWN_and_real_metadata_audit",new_metadata)
    stop();step("V87_old_executable_on_retained_V88_schema_cold_start",lambda:start(old,"v87_rollback"))
    phase="v87_rollback"
    assert scalar("SELECT MAX(CAST(version AS UNSIGNED)) AS max_version FROM flyway_schema_history WHERE success")=="88"
    def old_operations():
        # Independent old login + actual old client/base endpoints. No F12 request on the old app.
        mgr=auth("ADMIN");wh=auth("WAREHOUSE");cust=auth("CUSTOMER")
        assert snapshot(f)==before,"cold old startup changed V88 metadata or ledger"
        a=action(wh,fresh,"BEGIN_HANDOVER")
        assert a["status"]=="HANDOVER_PENDING","PREPARING incorrectly gated old handover"
        a=action(wh,fresh,"FULFILL",now())
        assert a["status"]=="FULFILLED"
        assert claim(cust,fresh,"WRONG_ITEM")["status"]=="CLAIM_REQUESTED"
        a=action(mgr,fresh,"REPLACE")
        assert a["status"]=="REPLACEMENT_PENDING"
        replaced=snapshot(f)
        meta=next(x for x in replaced["operations"] if x["redemption_id"]==fresh)
        nextcycle=uuidv(meta["cycle_id"])
        assert nextcycle!=cycle and meta["preparation"]=="NOT_STARTED" and meta["assignee_id"] is None
        assert meta["assignment_known"]=="1"
        assert action(wh,fresh,"FULFILL_REPLACEMENT",now())["status"]=="FULFILLED"
        assert claim(cust,fresh,"DEFECTIVE")["status"]=="CLAIM_REQUESTED"
        # Existing old refund writer should produce one correctly linked reversal.
        assert action(mgr,fresh,"REFUND")["status"]=="REFUNDED"
        assert cancel(cust,legacy)["status"]=="CANCELLED"
        created,_=create_case(cust,f)
        f["redemptions"].append(created)
        assert cancel(cust,created)["status"]=="CANCELLED"
        after=snapshot(f);save("v87-operations-on-v88.json",after)
        # All pre-rollback history remains byte-for-byte identical and replacement is added once.
        priorHistory={r["id"]:r for r in before["history"]}
        finalHistory={r["id"]:r for r in after["history"]}
        assert all(finalHistory[k]==v for k,v in priorHistory.items())
        hist=[r for r in after["history"] if r["redemption_id"]==fresh]
        assert [r["action"] for r in hist]==["CREATE_CYCLE","ASSIGN","PREPARE","REPLACE_CYCLE"]
        last=hist[-1]
        assert last["before_cycle_id"]==cycle and last["after_cycle_id"]==nextcycle
        assert last["before_assignee_id"]==staff and last["after_assignee_id"] is None and last["after_preparation"]=="NOT_STARTED"
        assert last["permission_scope"]=="LIFECYCLE"
        knownEvents={r["action"]:r for r in after["events"] if r["redemption_id"]==fresh}
        for e in ("BEGIN_HANDOVER","FULFILL","CLAIM_WRONG_ITEM","REPLACE"):
            assert knownEvents[e]["operations_assignee_id"]==staff and knownEvents[e]["operations_cycle_id"]==cycle
            assert knownEvents[e]["operations_assignment_known"]=="1"
        for e in ("FULFILL_REPLACEMENT","CLAIM_DEFECTIVE","REFUND"):
            assert knownEvents[e]["operations_assignee_id"] is None and knownEvents[e]["operations_cycle_id"]==nextcycle and knownEvents[e]["operations_assignment_known"]=="1"
        # Legacy pre-V88 event stays NULL. Prospective old writer records a known UNKNOWN shell, not a guessed assignee.
        legacy_ev=[r for r in after["events"] if r["redemption_id"]==legacy]
        assert len(legacy_ev)==2 and legacy_ev[0]["operations_assignment_known"] is None and legacy_ev[1]["operations_assignment_known"]=="0"
        assert all(r["operations_assignee_id"] is None and r["operations_cycle_id"] is None for r in legacy_ev)
        oldmeta=next(x for x in after["operations"] if x["redemption_id"]==legacy)
        assert oldmeta["preparation"] is None and oldmeta["assignment_known"]=="0" and oldmeta["cycle_id"] is None
        cmeta=next(x for x in after["operations"] if x["redemption_id"]==created)
        assert cmeta["preparation"]=="NOT_STARTED" and cmeta["assignment_known"]=="1"
        assert cmeta["cycle_id"] is not None and cmeta["assignee_id"] is None
        assert [x["action"] for x in after["history"] if x["redemption_id"]==created]==["CREATE_CYCLE"]
        for id in f["redemptions"]:
            led=[r for r in after["ledger"] if r["redemption_id"]==id]
            assert len(led)==2 and led[0]["source_type"]=="REDEMPTION_DEBIT" and led[1]["source_type"]=="REDEMPTION_REVERSAL"
            assert led[0]["available_delta"]=="-80" and led[1]["available_delta"]=="80"
            assert led[1]["original_debit_id"]==led[0]["id"]
            assert all(r["qualifying_delta"]=="0" and r["recovery_delta"]=="0" and r["tier_before"]==r["tier_after"] for r in led)
        assert after["customer"]==[{"loyalty_points":"500","qualifying_points":"600","membership_recovery_points":"0"}]
        assert after["orders"]==before["orders"]
        assert after["quota"]==[{"used":"1"}],"refund retains quota; cancels release quota"
        assert after["reward"][0]["available_stock"]=="2","three initial debits + one replacement stock expected"
        save("fixture.json",f)
        return after
    after=step("old_writer_ACCEPTED_HANDOVER_FULFILL_CLAIM_REPLACE_REFUND_CANCEL_on_V88",old_operations)
    stop();step("V88_executable_restart_preserve_V88_schema",lambda:start(new,"v88_restarted"))
    def final_check():
        assert snapshot(f)==after,"new restart rewrote canonical history or ledger"
        mgr=auth("ADMIN")
        meta=op(mgr,fresh)
        assert meta["preparation"]=="NOT_STARTED" and meta["assigneeId"] is None and meta["allowedActions"]==[]
        h=history(mgr,fresh)
        assert h["totalItems"]==4
        leg=op(mgr,legacy)
        assert leg["assignmentKnown"] is False and leg["cycleId"] is None and leg["preparation"] is None
        report=call(mgr,"POST",LOY+"/operations/report-snapshots",200,{"programId":f["programId"],"rewardId":f["rewardId"]})
        s=report["summary"]
        assert s["acceptedCount"]==3 and s["fulfilledCount"]==1 and s["replacementFulfilledCount"]==1 and s["backlogCount"]==0
        assert s["ledgerEntryCount"]==6 and s["debitPoints"]==-240 and s["reversalPoints"]==240 and s["netPoints"]==0
        assert s["recordedWorkloadCount"]==len(after["events"])
        assert s["workloadAssignmentUnknownCount"]==2
        save("v88-restart-report.json",{"summary":s,"asOf":report["asOf"],"filter":report["filter"]})
        save("v88-restarted-after.json",snapshot(f))
    step("new_restart_real_API_history_and_report_reconciles_retained_DB",final_check)
    stop()

def write_results():
    save("steps.json",STEPS)
    suite=ET.Element("testsuite",name="F12ColdMixedVersionRehearsal",tests=str(len(STEPS)),failures=str(sum(x["status"]!="PASS" for x in STEPS)),errors="0",skipped="0")
    for s in STEPS:
        elem=ET.SubElement(suite,"testcase",name=s["name"],time=str(s["seconds"]),classname="F12ColdMixedVersionRehearsal")
        if s["status"]!="PASS":ET.SubElement(elem,"failure",message=s.get("cause","failure"))
    ET.ElementTree(suite).write(OUT/"TEST-F12ColdMixedVersionRehearsal.xml",encoding="utf-8",xml_declaration=True)
    sha=[]
    for p in sorted(OUT.rglob("*")):
        if p.is_file() and p.name!="SHA256SUMS":
            sha.append(f"{hashlib.file_digest(p.open('rb'),'sha256').hexdigest()}  {p.relative_to(OUT)}")
    (OUT/"SHA256SUMS").write_text("\n".join(sha)+"\n")
failed=False
try: main()
except BaseException as e:
    failed=True
    # No raw exception text for subprocess/HTTP/network; step causes filtered above.
    print("Rehearsal failed in "+phase+": "+type(e).__name__,flush=True)
finally:
    stop()
    try:
        begin=time.monotonic()
        run(COMPOSE+["down","--volumes","--remove-orphans"])
        for kind in (["ps","-aq"],["volume","ls","-q"],["network","ls","-q"]):
            assert run(["docker"]+kind+["--filter","label=com.docker.compose.project="+PROJECT]).strip()==""
        STEPS.append({"name":"cleanup_disposable_stack","status":"PASS","seconds":round(time.monotonic()-begin,3)})
    except Exception:
        failed=True;STEPS.append({"name":"cleanup_disposable_stack","status":"FAIL","seconds":0})
    write_results()
    PRIVATE.cleanup()
if failed:raise SystemExit(1)
