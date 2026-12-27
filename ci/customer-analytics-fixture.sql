-- AW #72. Synthetic purchase evidence for the isolated Admin integration database.
START TRANSACTION;
SET @prefix = '72000000-0000-4000-8000-000000000';
SET @password_hash = (SELECT password_hash FROM users WHERE email = 'customer-ci-staff@example.test');
-- Use noon in Vietnam (05:00 UTC) on the current reporting date.
SET @report_noon = TIMESTAMP(DATE(UTC_TIMESTAMP() + INTERVAL 7 HOUR), '05:00:00');

INSERT INTO users (id, email, password_hash, first_name, last_name, email_verified_at, created_at, updated_at)
SELECT CONCAT(@prefix, '1', LPAD(seq, 2, '0')), CONCAT('analytics-', seq, '@example.test'),
       @password_hash, 'Analytics', CONCAT('Fixture ', seq), UTC_TIMESTAMP(), UTC_TIMESTAMP(), UTC_TIMESTAMP()
FROM seq_1_to_15;

INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id FROM users u JOIN roles r ON r.name = 'CUSTOMER' WHERE u.id LIKE CONCAT(@prefix, '1%')
  AND u.id <> CONCAT(@prefix, '115')
UNION ALL
SELECT CONCAT(@prefix, '115'), id FROM roles WHERE name = 'STAFF';

INSERT INTO customers (id, user_id, created_at, updated_at)
SELECT CONCAT(@prefix, '0', LPAD(seq, 2, '0')), CONCAT(@prefix, '1', LPAD(seq, 2, '0')),
       TIMESTAMP('2020-05-01') + INTERVAL seq DAY, UTC_TIMESTAMP()
FROM seq_1_to_14;

INSERT INTO staff_permission_overrides (user_id, permission_code, scope_type, scope_key, effect)
VALUES (CONCAT(@prefix, '115'), 'customer.read', 'GLOBAL', '', 'DENY');

-- Twelve frequent customers put their most recent qualifying order at the same time.
INSERT INTO orders (id, customer_id, order_code, status, payment_method, payment_status,
                    receiver_name, receiver_phone, shipping_street, shipping_ward, shipping_city,
                    sub_total, total_amount, created_at, updated_at)
SELECT CONCAT(@prefix, p.seq, LPAD(c.seq, 2, '0')), CONCAT(@prefix, '0', LPAD(c.seq, 2, '0')),
       CONCAT('CI72-P', p.seq, '-C', c.seq), 'COMPLETED', 'ONLINE', 'PAID',
       'Analytics Fixture', '0900000072', '72 Test Street', 'Test Ward', 'Test City',
       IF(p.seq = 3 AND c.seq = 1, 1200000, 1000000),
       IF(p.seq = 3 AND c.seq = 1, 1200000, 1000000),
       @report_noon - INTERVAL (4 - p.seq) DAY, UTC_TIMESTAMP()
FROM seq_1_to_3 p CROSS JOIN seq_1_to_12 c
UNION ALL SELECT CONCAT(@prefix, '408'), CONCAT(@prefix, '001'), 'CI72-CANCELLED', 'CANCELLED', 'COD', 'PENDING',
       'Analytics Fixture', '0900000072', '72 Test Street', 'Test Ward', 'Test City',
       40000, 40000, @report_noon - INTERVAL 1 DAY, UTC_TIMESTAMP()
UNION ALL SELECT CONCAT(@prefix, '409'), CONCAT(@prefix, '001'), 'CI72-FULL-REFUND', 'COMPLETED', 'ONLINE', 'REFUNDED',
       'Analytics Fixture', '0900000072', '72 Test Street', 'Test Ward', 'Test City',
       60000, 60000, @report_noon - INTERVAL 1 DAY, UTC_TIMESTAMP()
UNION ALL SELECT CONCAT(@prefix, '410'), CONCAT(@prefix, '001'), 'CI72-UNVERIFIED-COD', 'COMPLETED', 'COD', 'PAID',
       'Analytics Fixture', '0900000072', '72 Test Street', 'Test Ward', 'Test City',
       80000, 80000, @report_noon - INTERVAL 1 DAY, UTC_TIMESTAMP()
UNION ALL SELECT CONCAT(@prefix, '413'), CONCAT(@prefix, '013'), 'CI72-ZERO-REPEAT', 'COMPLETED', 'ONLINE', 'PAID',
       'Analytics Fixture', '0900000072', '72 Test Street', 'Test Ward', 'Test City',
       100000, 100000, '2020-05-10 05:00:00', '2020-05-10'
UNION ALL SELECT CONCAT(@prefix, '414'), CONCAT(@prefix, '014'), 'CI72-OBSERVING', 'COMPLETED', 'ONLINE', 'PAID',
       'Analytics Fixture', '0900000072', '72 Test Street', 'Test Ward', 'Test City',
       100000, 100000, @report_noon - INTERVAL 20 DAY, UTC_TIMESTAMP();

UPDATE orders SET payment_status = 'PARTIALLY_REFUNDED' WHERE id = CONCAT(@prefix, '301');

INSERT INTO payments (id, order_id, payment_code, method, status, amount, paid_at, created_at, updated_at)
SELECT CONCAT(@prefix, 4 + CAST(RIGHT(id, 3) DIV 100 AS UNSIGNED), RIGHT(id, 2)),
       id, order_code, payment_method, payment_status,
       total_amount, created_at, created_at, updated_at
FROM orders WHERE order_code LIKE 'CI72-%' AND payment_status <> 'PENDING';

INSERT INTO payment_transactions (id, payment_id, transaction_code, status, amount, method, provider,
                                  reference_type, created_at, updated_at)
SELECT UUID(), id, payment_code, 'SUCCESS', amount, method, 'MOMO', 'WEBHOOK', created_at, updated_at
FROM payments WHERE payment_code LIKE 'CI72-%' AND method = 'ONLINE';

INSERT INTO payment_refunds (id, payment_id, refund_code, amount, status, refunded_at, created_at, updated_at)
VALUES
  (CONCAT(@prefix, '901'), CONCAT(@prefix, '701'), 'CI72-PARTIAL', 200000, 'COMPLETED', UTC_TIMESTAMP(), UTC_TIMESTAMP(), UTC_TIMESTAMP()),
  (CONCAT(@prefix, '902'), CONCAT(@prefix, '701'), 'CI72-PENDING', 100000, 'PENDING', NULL, UTC_TIMESTAMP(), UTC_TIMESTAMP()),
  (CONCAT(@prefix, '903'), CONCAT(@prefix, '809'), 'CI72-FULL', 60000, 'COMPLETED', UTC_TIMESTAMP(), UTC_TIMESTAMP(), UTC_TIMESTAMP());
COMMIT;
