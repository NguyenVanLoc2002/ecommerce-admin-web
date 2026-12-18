#!/usr/bin/env python3
"""Seed/verify a fresh LOCAL ONLY Wave 3 preview database. No dependency outside stdlib."""
import argparse
import concurrent.futures
import hashlib
import json
import os
import re
import secrets
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID, uuid4

O, P, S, I, R = (f"/admin/{x}" for x in ("orders", "payments", "shipments", "invoices", "returns"))
names = {"admin": "ADMIN", "super": "SUPER_ADMIN", "staff": "STAFF", "denied": "STAFF", "buyer": "CUSTOMER"}
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_args, **_kwargs):
        return None


opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
report = {"schema": "locen-wave3-preview-fixtures-v1", "syntheticOnly": True, "cases": {}, "checks": []}


def require(predicate, label):
    report["checks"].append({"label": label, "passed": bool(predicate)})
    if not predicate:
        raise RuntimeError(label)


def request(path, actor=None, method="GET", body=None, status=200, key=None, binary=False):
    headers = {"Accept": "application/json"}
    if actor:
        headers["Authorization"] = f"Bearer {actor}"
    if key:
        headers["Idempotency-Key"] = f"locen-w3-r09-{key}"
    if body is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(base + path, json.dumps(body).encode() if body is not None else None,
                                 headers, method=method)
    try:
        with opener.open(req, timeout=15) as res:
            code, raw = res.status, res.read()
    except urllib.error.HTTPError as error:
        code, raw = error.code, error.read()
    expected = status if isinstance(status, tuple) else (status,)
    if code not in expected:
        # Paths can contain short-lived download tickets. Never include queries or response body.
        result = json.loads(raw) if raw.startswith(b"{") else {}
        raise RuntimeError(f"{method} {path.split('?')[0]}: got {code}, wanted {expected} ({result.get('code')})")
    if binary:
        return raw
    return json.loads(raw).get("data") if raw else None


def sql(statement):
    args = [cfg.mariadb, "--no-defaults", "--protocol=TCP", "--connect-timeout=4",
            "--host=127.0.0.1", f"--port={cfg.db_port}", f"--user={cfg.db_user}",
            "--batch", "--skip-column-names", cfg.database]
    run = subprocess.run(args, input=statement, text=True, capture_output=True, check=False)
    if run.returncode:
        # SQL error messages can include user data; the temporary stderr is not written to a report.
        raise RuntimeError("Isolated fixture SQL rejected: " + run.stderr.splitlines()[-1].split(":", 1)[0])
    return run.stdout.strip()


def uuid(value):
    return str(UUID(value))


def label_order(key, order, **attrs):
    oid = uuid(order["id"])
    report["cases"][key] = {"orderCode": order["orderCode"], "orderId": oid,
                            "orderPath": f"/orders/{oid}", "scenarioLabel": f"W3-{key}", **attrs}
    return report["cases"][key]


def path_query(path, **q):
    return path + "?" + urllib.parse.urlencode(q)


def payment(order_id):
    return request(f"{P}/order/{order_id}", admin)


def make_order(key, family="COD", qty=2, quote=True, voucher=None):
    request("/cart/items", buyer, "POST", {"variantId": variant_id, "quantity": qty})
    payload = {"shippingAddressId": address_id, "paymentMethod": family, "customerNote": f"W3-{key}"}
    if quote:
        payload["carrierId"] = mock_id
    if voucher:
        payload["voucherCode"] = voucher
    preview = request("/orders/preview", buyer, "POST", payload)
    if preview.get("confirmationToken"):
        payload["confirmationToken"] = preview["confirmationToken"]
    checked = request("/orders", buyer, "POST", payload, 201, "checkout-" + key)
    item = label_order(key, checked, fixtureOrigin="real customer checkout")
    if family == "COD":
        state = payment(item["orderId"])
        item.update(paymentId=uuid(state["id"]), paymentPath="/payments/" + uuid(state["id"]))
    return item


def transition(item, action, actor=None):
    return request(f"{O}/{item['orderId']}/{action}", actor or admin, "POST")


def set_online(item):
    oid, code = item["orderId"], item["orderCode"]
    # Use the built-in provider, never follow any third-party redirect.
    p = request(f"/payments/order/{oid}/initiate", buyer, "POST", {"provider": "MOCK"}, 201,
                "mock-payment-" + oid)
    callback = urllib.parse.urlsplit(p["paymentUrl"])
    query = dict(urllib.parse.parse_qsl(callback.query))
    require(callback.scheme == "http" and callback.hostname == "127.0.0.1" and callback.port == cfg.api_port
            and callback.path == "/api/v1/payments/mock/complete" and query.get("orderCode") == code
            and query.get("providerTxnId", "").startswith("MOCK-") and query.get("status") == "SUCCESS",
            "Provider selected is the loopback MOCK endpoint")
    result = request(path_query("/payments/mock/complete", **query))
    require(result["status"] == "PAID" and result["id"] == p["id"], "Built-in online settlement returns PAID")
    item.update(paymentId=uuid(p["id"]), paymentPath="/payments/" + uuid(p["id"]))


def refund(item, key, amount, complete=True):
    pid = item["paymentId"]
    r = request(f"{P}/{pid}/refund", admin, "POST", {"amount": amount, "reason": f"R09 {key} synthetic"}, (200, 201))
    if complete:
        code = urllib.parse.quote(r["refundCode"], safe="")
        result = request(path_query(f"{P}/refunds/{code}/complete", providerRefundId=f"MOCK-R09-{key}"),
                         super_admin, "POST")
        require(result["status"] == "COMPLETED", f"{key} persists COMPLETED refund")
    return r


def create_shipment(item, manual=False):
    oid = item["orderId"]
    body = {"orderId": oid, "carrierId": mock_id}
    if manual:
        body = {"orderId": oid, "useManualCarrier": True, "carrier": "R09 bàn giao thủ công",
                "trackingNumber": "LOCEN-R09-MANUAL-" + oid[-12:]}
    sent = request(S, admin, "POST", body, 201)
    sid = uuid(sent["id"])
    item.update(shipmentId=sid, shipmentPath="/shipments/" + sid,
                shipmentOrigin="real manual API" if manual else "real internal Mock carrier API")
    return sent


def deliver(item):
    transition(item, "confirm")
    transition(item, "process")
    create_shipment(item)
    # Real local Mock booking is synchronous; local delivery status is a separate admin action.
    for status in ("PICKING", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED"):
        prior = request(f"{S}/{item['shipmentId']}", admin)
        current = prior["status"]
        allowed = ("PENDING", "PICKING", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED")
        if allowed.index(current) < allowed.index(status):
            request(f"{S}/{item['shipmentId']}/status", admin, "PATCH",
                    {"status": status, "description": "R09 synthetic " + status,
                     "eventTime": datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0).isoformat()})
    current = request(f"{O}/{item['orderId']}", admin)["status"]
    if current != "DELIVERED":
        transition(item, "deliver")
    require(request(f"{O}/{item['orderId']}", admin)["status"] == "DELIVERED", "Delivered order verified")


def reservation(item):
    code = item["orderCode"]
    if not re.fullmatch(r"[A-Z0-9-]+", code):
        raise RuntimeError("Unexpected code for local fixture assertion")
    return sql(f"SELECT status FROM inventory_reservations WHERE reference_type='ORDER' AND reference_id='{code}'"), int(
        sql(f"SELECT COUNT(*) FROM stock_movements WHERE movement_type='RELEASE' AND reference_type='ORDER' AND reference_id='{code}'"))


def cancel_rows():
    # Pending and unresolved pre-carrier states cannot be deliberately stranded through public APIs.
    # Precisely seed ONLY these preconditions. Cancel, reconcile and release assertions are real.
    for key, phase, want in (("CANCEL-WAIT", None, "PENDING"), ("CANCEL-PENDING", "SUCCEEDED", "PENDING"),
                             ("CANCEL-UNKNOWN", "UNKNOWN", "UNKNOWN"), ("CANCEL-CONFIRMED", "UNKNOWN", "CONFIRMED"),
                             ("CANCEL-ACTIVE", "UNKNOWN", "REJECTED")):
        item = make_order(key, qty=1)
        oid = item["orderId"]
        transition(item, "confirm")
        transition(item, "process")
        require(reservation(item) == ("PENDING", 0), f"{key} starts with one active reservation and zero releases")
        sid = str(uuid4()) if phase else None
        if sid:
            sql(f"""INSERT INTO shipments(id,order_id,shipment_code,carrier,status,shipping_fee,carrier_id,booking_status,created_at,updated_at)
                    VALUES ('{sid}','{oid}','R09-{key}','Local Mock R09','PENDING',0,'{mock_id}','{phase}',NOW(),NOW());""")
            item.update(shipmentId=sid, shipmentPath="/shipments/" + sid, shipmentOrigin="seeded pre-booking state")
        else:
            request(f"{S}/order/{oid}", admin, status=404)
            item["shipmentOrigin"] = "no shipment, seeded transient cancellation only"
        if want == "PENDING":
            shipment_ref = f"'{sid}'" if sid else "NULL"
            sql(f"""INSERT INTO shipment_cancellation_operations(id,order_id,shipment_id,idempotency_key,
                reason,requested_by,status,created_at,updated_at)
                VALUES(UUID(),'{oid}',{shipment_ref},UUID(),'R09 in-flight precondition','fixture','PENDING',NOW(),NOW());""")
        resp = request(f"{O}/{oid}/cancel", admin, "POST", {"reason": "R09 synthetic cancellation"})
        if want in ("CONFIRMED", "REJECTED"):
            require(resp["status"] == "UNKNOWN" and reservation(item) == ("PENDING", 0),
                    f"{key} stays held until verified")
            resp = request(f"{O}/{oid}/cancellation/reconcile", super_admin, "POST",
                           {"confirmed": want == "CONFIRMED", "note": "R09 synthetic carrier confirmation"})
        stored = request(f"{O}/{oid}/cancellation", admin)
        require(resp["status"] == stored["status"] == want and resp["id"] == stored["id"], f"{key} real endpoint state {want}")
        replay = request(f"{O}/{oid}/cancel", super_admin, "POST", {"reason": "R09 retry from second actor"})
        require(replay["id"] == stored["id"] and replay["status"] == want, f"{key} cancel replay same operation")
        expected = ("RELEASED", 1) if want == "CONFIRMED" else ("PENDING", 0)
        require(reservation(item) == expected, f"{key} final reservation and release evidence")
        current_order = request(f"{O}/{oid}", admin)
        require((current_order["status"] == "CANCELLED") == (want == "CONFIRMED"),
                f"{key} does not cancel before carrier confirmation")
        if want == "UNKNOWN":
            request(f"{O}/{oid}/process", admin, "POST", status=422)
        item.update(cancellationStatus=want, reservationStatus=expected[0], releaseCount=expected[1],
                    orderStatus=current_order["status"])


def make_return(key, state, fix=None):
    item = make_order(key, qty=3)
    oid = item["orderId"]
    deliver(item)
    request(f"{P}/order/{oid}/complete", admin, "POST")
    detail = request(f"{O}/{oid}", admin)
    line = uuid(detail["items"][0]["id"])
    ret = request(f"/orders/{oid}/returns", buyer, "POST",
                  {"reason": "DEFECTIVE", "note": "Sản phẩm thử nghiệm LOCEN có đường may lỗi.",
                   "items": [{"orderItemId": line, "quantity": 1}], "originalCondition": True, "unopened": False},
                  (200, 201), "return-" + key)
    rid = uuid(ret["id"])
    item.update(returnId=rid, returnPath=f"/orders/returns?orderId={oid}")
    action = f"{O}/{oid}/returns/{rid}"
    if state in ("APPROVED", "RECEIVED", "INSPECTED"):
        request(action + "/approve", admin, "POST", {"reason": "R09 duyệt hồ sơ mẫu"}, key="approve-" + key)
    if state == "REJECTED":
        request(action + "/reject", admin, "POST", {"reason": "R09 từ chối hồ sơ mẫu"}, key="reject-" + key)
    if state in ("RECEIVED", "INSPECTED"):
        h = {"note": "R09 tiếp nhận kiện hàng thử",
             "items": [{"orderItemId": line, "quantity": 1, "restock": 0, "damaged": 0}]}
        request(action + "/receive", admin, "POST", h, key="receive-" + key)
    if state == "INSPECTED":
        h["note"] = "R09 kiểm hàng thử"
        h["items"][0]["damaged"] = 1
        request(action + "/inspect", admin, "POST", h, key="inspect-" + key)
    read = request(f"{R}/{oid}/{rid}", admin)
    if key == "RETURN-REQUESTED":
        request(f"{R}/{oid}/{rid}", staff)
        request(f"{R}/{oid}/{rid}", denied, status=403)
        request(action + "/approve", staff, "POST", {"reason": "R09 denied fixture probe"},
                status=403, key="staff-denied")
    seen = read["request"]["status"]
    require(seen == state, f"{key} verified return state {state}")
    require(bool(line and detail["items"][0].get("productName")), f"{key} linked to original order item")
    item["returnStatus"] = seen
    if fix:
        fix(item)
    return item


def pdf(label):
    # Real 1-page text PDF, fixed synthetic content; no external resources.
    stream = f"BT /F1 20 Tf 30 100 Td ({label}) Tj ET".encode("ascii")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 440 160] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        f"<< /Length {len(stream)} >>\nstream\n".encode() + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    data = b"%PDF-1.4\n"
    offsets = []
    for n, obj in enumerate(objects, 1):
        offsets.append(len(data))
        data += f"{n} 0 obj\n".encode() + obj + b"\nendobj\n"
    start = len(data)
    data += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    data += b"".join(f"{n:010d} 00000 n \n".encode() for n in offsets)
    return data + f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{start}\n%%EOF\n".encode()


def document(item):
    docs = f"{O}/{item['orderId']}/returns/{item['returnId']}/documents"
    upload = docs + "/uploads"

    def send_pdf(key, actor):
        content = pdf(key)
        prepared = request(upload, actor, "POST", {"requestKey": str(uuid4()), "filename": key + ".pdf",
                           "contentType": "application/pdf", "sizeBytes": len(content),
                           "sha256": hashlib.sha256(content).hexdigest()})
        asset = uuid(prepared["assetId"])
        target = request(f"{upload}/{asset}/parts/1", actor, "POST")
        url = urllib.parse.urlsplit(target["uploadUrl"])
        require(url.scheme == "http" and url.hostname == "127.0.0.1" and url.port == cfg.storage_port
                and not url.username and not url.password, "Signed fixture upload targets configured loopback store")
        try:
            with opener.open(urllib.request.Request(url.geturl(), content, {"Content-Type": "application/pdf"},
                                                     method="PUT"), timeout=20) as response:
                require(response.status == 200, "Private fixture PDF uploaded to isolated object store")
        except urllib.error.URLError:
            # Never echo a presigned URL.
            raise RuntimeError("Private fixture PDF upload failed") from None
        request(f"{upload}/{asset}/complete", actor, "POST")
        for _ in range(140):
            if sql(f"SELECT state FROM stored_assets WHERE id='{asset}'") == "AVAILABLE":
                break
            time.sleep(0.5)
        else:
            raise RuntimeError("Private fixture PDF did not pass the real scanner")
        request(f"{docs}/{asset}", actor, "PUT")
        return asset, content

    live_id, content = send_pdf("R09 synthetic live evidence", admin)
    revoked_id, _ = send_pdf("R09 synthetic revoked evidence", admin)
    require(request(docs, admin)["totalItems"] == 2, "Both approved PDFs visible before revocation")
    request(docs, denied, status=403)
    request(f"{docs}/{live_id}/download", denied, "POST", status=403)

    def issue(asset):
        raw = request(f"{docs}/{asset}/download", admin, "POST")["url"]
        url = urllib.parse.urlsplit(raw)
        require(raw.startswith("/api/v1/") and not url.netloc and not url.scheme,
                "Download ticket uses relative authenticated API route")
        return raw.removeprefix("/api/v1")

    live_url = issue(live_id)
    require(request(live_url, admin, binary=True) == content, "Ticket downloads scan-approved PDF bytes")
    request(live_url, None, status=401, binary=True)
    revoked_url = issue(revoked_id)
    request(f"{docs}/{revoked_id}", admin, "DELETE")
    request(revoked_url, admin, status=404, binary=True)
    request(f"{docs}/{revoked_id}/download", admin, "POST", status=404)
    require(request(docs, admin)["totalItems"] == 1, "Revoked PDF hidden from normal list")
    item.update(documents={"verified": True, "validAssetId": live_id,
                           "revokedAssetId": revoked_id, "deniedStatus": 403})


def return_refund(item, complete):
    action = f"{O}/{item['orderId']}/returns/{item['returnId']}/refund"
    refund = request(action, admin, "POST")
    require(refund["status"] == "PENDING", "Return-refund preparation emits real pending record")
    processing = request(action + "/cod/evidence", admin, "POST", {"reference": "R09-" + item["returnId"]})
    require(processing["status"] == "PROCESSING", "COD return refund enters processing via maker evidence")
    request(action + "/cod/confirm", admin, "POST", status=422)
    if complete:
        checked = request(action + "/cod/confirm", super_admin, "POST")
        require(checked["status"] == "COMPLETED", "Separate checker confirms synthetic return refund without provider payout")
    status = "COMPLETED" if complete else "PROCESSING"
    visible = request(f"{P}/{item['paymentId']}/refunds", admin)
    require(any(r["status"] == status for r in visible), f"Refund history shows {status}")
    item["refundStatus"] = status


def role_credentials():
    values = {}
    for purpose, role in names.items():
        email = f"w3-r09-{purpose}@example.test"
        password = secrets.token_urlsafe(24) + "Az7!"
        request("/auth/register", method="POST", body={"email": email, "password": password,
                "firstName": "LOCEN Fixture", "lastName": purpose}, status=201)
        values[purpose] = {"email": email, "password": password, "expectedRole": role}
    require(sql("SELECT COUNT(*) FROM users WHERE email LIKE 'w3-r09-%@example.test'") == "5",
            "Backend and SQL refer to the same disposable database")
    for purpose in ("admin", "super", "staff", "denied"):
        email, role = values[purpose]["email"], values[purpose]["expectedRole"]
        sql(f"""START TRANSACTION;
            INSERT INTO user_roles(user_id,role_id) SELECT u.id,r.id FROM users u JOIN roles r ON r.name='{role}'
                WHERE u.email='{email}';
            DELETE ur FROM user_roles ur JOIN users u ON u.id=ur.user_id JOIN roles r ON r.id=ur.role_id
                WHERE u.email='{email}' AND r.name='CUSTOMER';
            COMMIT;""")
    sql("""START TRANSACTION;
        INSERT INTO staff_permission_overrides(user_id,permission_code,scope_type,scope_key,effect)
        SELECT u.id,p.permission_code,'GLOBAL','','ALLOW' FROM users u
        CROSS JOIN (SELECT 'order.read' AS permission_code UNION ALL SELECT 'shipment.read'
                  UNION ALL SELECT 'invoice.read' UNION ALL SELECT 'payment.read' UNION ALL SELECT 'return.read') p
        WHERE u.email='w3-r09-staff@example.test';
        INSERT INTO staff_permission_overrides(user_id,permission_code,scope_type,scope_key,effect)
        SELECT u.id,p.permission_code,'GLOBAL','','DENY' FROM users u
        CROSS JOIN (SELECT 'order.read' AS permission_code UNION ALL SELECT 'return.read'
                  UNION ALL SELECT 'payment.read') p
        WHERE u.email='w3-r09-denied@example.test';
        COMMIT;""")
    with (out / "fixture-credentials.local.json").open("x") as private:
        json.dump(values, private, ensure_ascii=False, indent=2)
    tokens = []
    for k, role in names.items():
        session = request("/auth/login", method="POST", body={"email": values[k]["email"], "password": values[k]["password"]})
        require(set(session["user"]["roles"]) == {role}, f"{k} authenticates with exact {role} role")
        tokens.append(session["tokens"]["accessToken"])
    return tokens


def prepare(mock):
    code = "W3-R09-SNAPSHOT"
    sql(f"""START TRANSACTION;
        SET @buyer='w3-r09-buyer@example.test';
        SET @product=UUID(), @variant=UUID(), @warehouse=UUID(), @promo=UUID();
        INSERT INTO products(id,name,slug,status,return_policy,created_at,updated_at)
          VALUES(@product,'Áo sơ mi Indigo LOCEN','locen-w3-r09-synthetic','PUBLISHED','STANDARD',NOW(),NOW());
        INSERT INTO product_variants(id,product_id,sku,variant_name,base_price,weight_gram,created_at,updated_at)
          VALUES(@variant,@product,'LOCEN-INDIGO-REVIEW-LONG-SKU-001-DESKTOP-TABLET-MOBILE','Xanh Indigo / M',289000,300,NOW(),NOW());
        INSERT INTO warehouses(id,name,code,created_at,updated_at)
          VALUES(@warehouse,'Kho thử nghiệm Indigo','LOCEN-R09',NOW(),NOW());
        INSERT INTO inventories(id,variant_id,warehouse_id,on_hand,created_at,updated_at)
          VALUES(UUID(),@variant,@warehouse,200,NOW(),NOW());
        INSERT INTO addresses(id,customer_id,receiver_name,phone_number,street_address,ward,district,city,is_default,created_at,updated_at)
          SELECT UUID(),c.id,'Khách mẫu LOCEN','0900000000','1 Đường Kiểm Thử','Phường 1','Quận 1','Hồ Chí Minh',TRUE,NOW(),NOW()
          FROM customers c JOIN users u ON c.user_id=u.id WHERE u.email=@buyer;
        INSERT INTO carriers(id,code,name,provider_type,status,created_at,updated_at)
          VALUES('{mock}','LOCEN-R09-MOCK','LOCEN Mock thử nghiệm','MOCK','ACTIVE',NOW(),NOW());
        INSERT INTO promotions(id,name,discount_type,discount_value,scope,start_date,end_date,created_at,updated_at)
          VALUES(@promo,'Voucher tổng đơn kiểm thử','FIXED_AMOUNT',10000,'ORDER',DATE_SUB(NOW(),INTERVAL 1 DAY),DATE_ADD(NOW(),INTERVAL 1 DAY),NOW(),NOW());
        INSERT INTO vouchers(id,code,promotion_id,start_date,end_date,created_at,updated_at)
          VALUES(UUID(),'{code}',@promo,DATE_SUB(NOW(),INTERVAL 1 DAY),DATE_ADD(NOW(),INTERVAL 1 DAY),NOW(),NOW());
        INSERT INTO tax_rate_schedules(category_code,revision,created_by)
          SELECT types.code,1,u.id FROM users u
          CROSS JOIN (SELECT 'STANDARD_REDUCIBLE' AS code UNION ALL SELECT 'STANDARD_NON_REDUCIBLE') types
          WHERE u.email='w3-r09-super@example.test';
        UPDATE tax_categories SET rate_revision=1 WHERE code IN ('STANDARD_REDUCIBLE','STANDARD_NON_REDUCIBLE');
        INSERT INTO tax_rates(category_code,revision,effective_from,fraction,active)
          VALUES('STANDARD_REDUCIBLE',1,'2020-01-01',0.08,1),('STANDARD_NON_REDUCIBLE',1,'2020-01-01',0.10,1);
        COMMIT;""")
    return code


def sales(voucher):
    item = make_order("COD-UNPAID", voucher=voucher)
    oid = item["orderId"]
    transition(item, "confirm")
    obj = request(f"{I}/order/{oid}/generate", admin, "POST", status=201)
    item.update(invoiceId=uuid(obj["id"]), invoicePath="/invoices/" + uuid(obj["id"]))
    require(obj["status"] == "ISSUED" and payment(oid)["status"] == "PENDING", "Invoice issued against COD pending")
    order = request(f"{O}/{oid}", admin)
    require(order.get("voucherCode") == voucher and order["items"][0]["returnPolicySnapshot"] == "STANDARD",
            "Saved voucher and return policy on real checkout")
    require(order["shippingFee"] > 0 and int(sql(f"SELECT COUNT(*) FROM order_tax_snapshots WHERE order_id='{oid}' AND phase='ESTIMATE'")) == 1,
            "Saved positive mock shipping fee and VAT estimate snapshot on real checkout")

    item = make_order("COD-SETTLED")
    oid = item["orderId"]
    transition(item, "confirm")
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        done = list(pool.map(lambda a: request(f"{P}/order/{oid}/complete", a, "POST"), (admin, super_admin)))
    ledger = request(f"{P}/{item['paymentId']}/transactions", admin)
    require(all(r["status"] == "PAID" and r["id"] == item["paymentId"] for r in done), "Two sessions observe one paid COD")
    require(sum(t.get("referenceType") == "COD_COLLECTION" and t["status"] == "SUCCESS" for t in ledger) == 1,
            "Exactly one COD_COLLECTION after two concurrent calls")

    item = make_order("INVOICE-VOID")
    oid = item["orderId"]
    transition(item, "confirm")
    inv = request(f"{I}/order/{oid}/generate", admin, "POST", status=201)
    iid = uuid(inv["id"])
    item.update(invoiceId=iid, invoicePath="/invoices/" + iid)
    changed = request(f"{I}/{iid}/status", admin, "PATCH", {"status": "VOIDED", "notes": "R09 lỗi hóa đơn mẫu"})
    require(changed["status"] == "VOIDED", "Invoice voided by real API")

    for key, goal in (("ONLINE-PAID", "PAID"), ("ONLINE-PARTIAL", "PARTIALLY_REFUNDED"), ("ONLINE-FULL", "REFUNDED")):
        item = make_order(key, "ONLINE")
        set_online(item)
        if goal != "PAID":
            total = int(payment(item["orderId"])["amount"])
            refund(item, key, total if goal == "REFUNDED" else 50000)
        require(payment(item["orderId"])["status"] == goal, f"{key} real mock state {goal}")
        item["paymentStatus"] = goal

    item = make_order("ONLINE-REFUND-PROCESSING", "ONLINE")
    set_online(item)
    pending = refund(item, "ONLINE-REFUND-PROCESSING", 50000, complete=False)
    # Local Mock does not submit funds to a processor. Seed only the provider review phase;
    # order, settled online payment and initial refund reservation were creation API results.
    rid = uuid(pending["id"])
    sql(f"UPDATE payment_refunds SET status='PROCESSING' WHERE id='{rid}' AND status='PENDING'")
    pending_rows = request(f"{P}/{item['paymentId']}/refunds", admin)
    require(any(row["id"] == rid and row["status"] == "PROCESSING" for row in pending_rows)
            and payment(item["orderId"])["status"] == "PAID", "Online processing display fixture does not settle refund")
    item.update(refundStatus="PROCESSING", refundOrigin="real reservation; isolated provider review state seeded for display")

    for mode in ("MOCK", "MANUAL"):
        item = make_order(f"SHIPMENT-{mode}", quote=mode == "MOCK")
        transition(item, "confirm")
        transition(item, "process")
        sent = create_shipment(item, manual=mode == "MANUAL")
        require(request(f"{S}/{sent['id']}", staff)["orderId"] == item["orderId"], f"{mode} real shipment ID from scoped STAFF")


def main():
    global cfg, base, out, admin, super_admin, staff, denied, buyer, variant_id, warehouse_id, address_id, mock_id
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--confirm-fresh-disposable-preview", action="store_true", required=True)
    p.add_argument("--api-port", type=int, required=True)
    p.add_argument("--db-port", type=int, required=True)
    p.add_argument("--db-user", required=True)
    p.add_argument("--database", required=True)
    p.add_argument("--mariadb", default="mariadb")
    p.add_argument("--storage-port", type=int, help="Optional real isolated S3 loopback port; requires real ClamAV.")
    p.add_argument("--output", type=Path, required=True)
    cfg = p.parse_args()
    if not re.fullmatch(r"wave3_preview_[a-z0-9_]+", cfg.database) or not all(1024 <= port < 65536 for port in (cfg.api_port, cfg.db_port)):
        p.error("Use a dedicated wave3_preview_* DB and explicit non-system port numbers.")
    os.umask(0o077)
    out = cfg.output
    out.mkdir(mode=0o700, parents=True, exist_ok=False)
    base = f"http://127.0.0.1:{cfg.api_port}/api/v1"
    try:
        require(sql("SELECT CONCAT(DATABASE(),':',COUNT(*)) FROM orders") == f"{cfg.database}:0",
                "Fresh disposable database, no existing orders")
        require(sql("SELECT COUNT(*) FROM users WHERE email LIKE 'w3-r09-%@example.test'") == "0",
                "No previous R09 fixture identities")
        admin, super_admin, staff, denied, buyer = role_credentials()
        request(O, staff)
        request(R, staff)
        request(O, denied, status=403)
        request(R, denied, status=403)
        request(P, denied, status=403)
        mock_id = str(uuid4())
        voucher = prepare(mock_id)
        variant_id, warehouse_id, address_id = map(uuid, sql("""
            SELECT v.id,i.warehouse_id,a.id FROM product_variants v
            JOIN inventories i ON i.variant_id=v.id
            JOIN addresses a JOIN customers c ON a.customer_id=c.id JOIN users u ON c.user_id=u.id
            WHERE v.sku='LOCEN-INDIGO-REVIEW-LONG-SKU-001-DESKTOP-TABLET-MOBILE'
            AND u.email='w3-r09-buyer@example.test';""").split("\t"))
        sales(voucher)
        for state in ("REQUESTED", "APPROVED", "REJECTED", "RECEIVED", "INSPECTED"):
            df = document if state == "REQUESTED" and cfg.storage_port else None
            make_return("RETURN-" + state, state, df)
        conflict = make_return("RETURN-APPROVAL-STALE", "REQUESTED")
        action = f"{O}/{conflict['orderId']}/returns/{conflict['returnId']}"
        request(f"{R}/{conflict['orderId']}/{conflict['returnId']}", admin)
        decision = request(action + "/reject", super_admin, "POST",
                           {"reason": "R09 phiên khác đã từ chối"}, key="concurrent-reject")
        require(decision["status"] == "REJECTED", "Second session changes requested return to REJECTED")
        request(action + "/approve", admin, "POST", {"reason": "R09 phê duyệt tab cũ"},
                status=409, key="stale-approve")
        require(sql(f"SELECT COUNT(*) FROM return_decisions WHERE return_id='{conflict['returnId']}'") == "1",
                "Old approval after rejection does not create a second decision")
        conflict["returnStatus"] = "REJECTED"
        conflict["staleActionDenied"] = True

        in_process = make_return("RETURN-REFUND-PROCESSING", "INSPECTED")
        return_refund(in_process, complete=False)
        done = make_return("RETURN-REFUND-COMPLETED", "INSPECTED")
        return_refund(done, complete=True)
        # Seed the five cancellation cases last to surface W3-CANCEL-WAIT on Dashboard.
        cancel_rows()
        # A separate example shows the difference between purchase snapshot and current policy.
        oid = report["cases"]["COD-UNPAID"]["orderId"]
        before = request(f"{O}/{oid}", admin)
        sql("UPDATE products SET return_policy='CUSTOMIZED_FINAL_SALE' WHERE slug='locen-w3-r09-synthetic'")
        after = request(f"{O}/{oid}", admin)
        require(before["items"] == after["items"] and before["voucherCode"] == after["voucherCode"],
                "Historical purchase item and voucher remain identical after current policy changes")
        if not cfg.storage_port:
            report["notVerified"] = ["Private PDF: no isolated storage and scanner configured for this run"]
        report["status"] = "pass"
    finally:
        if "status" not in report:
            report["status"] = "fail"
        (out / "fixture-manifest.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
