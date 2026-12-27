-- Synthetic membership history and accounts for the isolated Admin CI database.
START TRANSACTION;
SET @password_hash = '$2a$12$CKu92UabvBei6Tes5J9qreomm69o.kZAHFucHTGG4A0h/d.ZT2piW';
SET @history_customer = '71000000-0000-4000-8000-000000000001';
SET @diamond_customer = '71000000-0000-4000-8000-000000000002';
SET @adjustment_customer = '71000000-0000-4000-8000-000000000003';
SET @support = '71000000-0000-4000-8000-000000000201';
SET @requester = '71000000-0000-4000-8000-000000000202';
SET @approver = '71000000-0000-4000-8000-000000000203';
SET @order = '71000000-0000-4000-8000-000000000101';
SET @refund = '71000000-0000-4000-8000-000000000102';
SET @program = '71000000-0000-4000-8000-000000000301';
SET @reward = '71000000-0000-4000-8000-000000000302';
SET @redemption = '71000000-0000-4000-8000-000000000303';

INSERT INTO users (id, email, password_hash, first_name, last_name,
                   email_verified_at, created_at, updated_at)
VALUES
  ('71000000-0000-4000-8000-000000000011', 'loyalty-ci-history@example.test', @password_hash, 'History', 'Fixture', NOW(), NOW(), NOW()),
  ('71000000-0000-4000-8000-000000000012', 'loyalty-ci-diamond@example.test', @password_hash, 'Diamond', 'Fixture', NOW(), NOW(), NOW()),
  ('71000000-0000-4000-8000-000000000013', 'loyalty-ci-adjust@example.test', @password_hash, 'Adjustment', 'Fixture', NOW(), NOW(), NOW()),
  (@support, 'loyalty-ci-support@example.test', @password_hash, 'Support', 'Fixture', NOW(), NOW(), NOW()),
  (@requester, 'loyalty-ci-requester@example.test', @password_hash, 'Requester', 'Fixture', NOW(), NOW(), NOW()),
  (@approver, 'loyalty-ci-approver@example.test', @password_hash, 'Approver', 'Fixture', NOW(), NOW(), NOW());

INSERT INTO user_roles (user_id, role_id)
SELECT '71000000-0000-4000-8000-000000000011', id FROM roles WHERE name = 'CUSTOMER'
UNION ALL SELECT '71000000-0000-4000-8000-000000000012', id FROM roles WHERE name = 'CUSTOMER'
UNION ALL SELECT '71000000-0000-4000-8000-000000000013', id FROM roles WHERE name = 'CUSTOMER'
UNION ALL SELECT @support, id FROM roles WHERE name = 'STAFF'
UNION ALL SELECT @requester, id FROM roles WHERE name = 'SUPER_ADMIN'
UNION ALL SELECT @approver, id FROM roles WHERE name = 'SUPER_ADMIN';

INSERT INTO customers (id, user_id, loyalty_points, qualifying_points, created_at, updated_at)
VALUES
  (@history_customer, '71000000-0000-4000-8000-000000000011', 480, 480, NOW(), NOW()),
  (@diamond_customer, '71000000-0000-4000-8000-000000000012', 4, 3000, NOW(), NOW()),
  (@adjustment_customer, '71000000-0000-4000-8000-000000000013', 40, 480, NOW(), NOW());

INSERT INTO orders (id, customer_id, order_code, status, payment_status, receiver_name, receiver_phone,
                    shipping_street, shipping_ward, shipping_district, shipping_city,
                    sub_total, total_amount, membership_policy_version, membership_effective_at_utc,
                    membership_vnd_per_point, membership_needs_reconciliation,
                    membership_net_amount, membership_returned_net_amount, membership_awarded_points,
                    created_at, updated_at)
VALUES (@order, @history_customer, 'CI71-PARTIAL', 'COMPLETED', 'PARTIALLY_REFUNDED', 'Fixture', '0900000071',
        'Test Street', 'Test Ward', 'Test District', 'Test City',
        5400000, 5400000, 'fixture-v1', '2026-01-01 00:00:00', 10000, FALSE, 5400000, 600000, 480,
        '2026-01-21 12:00:00', '2026-01-22 17:00:00');

INSERT INTO loyalty_programs (id, name, starts_at, ends_at, province_codes, published)
VALUES (@program, 'Fixture program', '2026-01-01', '2026-02-01', '79', TRUE);
INSERT INTO loyalty_rewards (id, program_id, name, points, available_stock, published)
VALUES (@reward, @program, 'Fixture reward', 80, 2, TRUE);
INSERT INTO loyalty_redemptions (id, customer_id, reward_id, program_id, reward_name, reward_version,
                                 program_version, points, status, accepted_at, target_at, delivery_address)
VALUES (@redemption, @history_customer, @reward, @program, 'Fixture reward', 0, 0, 80, 'CANCELLED',
        '2026-01-23 17:00:00', '2026-01-27 17:00:00',
        JSON_OBJECT('receiverName', 'Fixture', 'phoneNumber', '0900000071', 'fullAddress', 'Test Street',
                    'provinceCode', '79', 'wardCode', '26734'));

INSERT INTO customer_membership_ledger
    (customer_id, order_id, policy_version, source_type, source_ref, available_delta, qualifying_delta,
     recovery_delta, retained_net_amount, tier_before, tier_after, actor, occurred_at, available_before,
     available_after, document_type, document_ref)
VALUES
    (@history_customer, @order, 'fixture-v1', 'ORDER_COMPLETED', @order, 540, 540, 0, 5400000,
     'BRONZE', 'SILVER', 'system', '2026-01-22 16:59:59', NULL, NULL, NULL, NULL),
    (@history_customer, @order, 'fixture-v1', 'REFUND_SETTLED', @refund, -60, -60, 0, 4800000,
     'SILVER', 'BRONZE', 'system', '2026-01-22 17:00:00', 540, 480, NULL, NULL);

INSERT INTO customer_membership_ledger
    (customer_id, policy_version, source_type, source_ref, available_delta, qualifying_delta,
     recovery_delta, tier_before, tier_after, actor, occurred_at, available_before, available_after,
     redemption_id, document_type, document_ref, reason)
VALUES (@history_customer, 'fixture-v1', 'REDEMPTION_DEBIT', @redemption, -80, 0, 0, 'BRONZE', 'BRONZE',
        @support, '2026-01-23 17:00:00', 480, 400, @redemption, 'REDEMPTION', 'CI71-GIFT', 'Fixture debit');
SET @original_debit = LAST_INSERT_ID();
INSERT INTO customer_membership_ledger
    (customer_id, policy_version, source_type, source_ref, available_delta, qualifying_delta,
     recovery_delta, tier_before, tier_after, actor, occurred_at, available_before, available_after,
     redemption_id, original_debit_id, document_type, document_ref, reason)
VALUES (@history_customer, 'fixture-v1', 'REDEMPTION_REVERSAL', @redemption, 80, 0, 0, 'BRONZE', 'BRONZE',
        @support, '2026-01-23 17:00:00', 400, 480, @redemption, @original_debit,
        'REDEMPTION_CANCELLED', 'CI71-GIFT', 'Fixture reversal');
COMMIT;
