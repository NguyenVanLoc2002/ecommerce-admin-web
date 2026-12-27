-- Synthetic records for the isolated Admin integration database.
START TRANSACTION;
SET @password_hash = '$2a$12$CKu92UabvBei6Tes5J9qreomm69o.kZAHFucHTGG4A0h/d.ZT2piW';
SET @customer_admin = '63000000-0000-4000-8000-000000000014';
SET @staff = '63000000-0000-4000-8000-000000000010';
SET @user_a = '63000000-0000-4000-8000-000000000011';
SET @user_b = '63000000-0000-4000-8000-000000000012';
SET @user_deleted = '63000000-0000-4000-8000-000000000013';
SET @customer_a = '63000000-0000-4000-8000-000000000001';
SET @customer_b = '63000000-0000-4000-8000-000000000002';
SET @customer_deleted = '63000000-0000-4000-8000-000000000003';

INSERT INTO users (id, email, password_hash, first_name, last_name, is_deleted,
                   email_verified_at, created_at, updated_at)
VALUES
  (@customer_admin, 'customer-ci-admin@example.test', @password_hash, 'Admin', 'Fixture', FALSE, NOW(), NOW(), NOW()),
  (@staff, 'customer-ci-staff@example.test', @password_hash, 'Staff', 'Fixture', FALSE, NOW(), NOW(), NOW()),
  (@user_a, 'customer-ci-a@example.test', @password_hash, 'Same', 'Name', FALSE, NOW(), NOW(), NOW()),
  (@user_b, 'customer-ci-b@example.test', @password_hash, 'Same', 'Name', FALSE, NOW(), NOW(), NOW()),
  (@user_deleted, 'customer-ci-deleted@example.test', @password_hash, 'Deleted', 'Fixture', TRUE, NOW(), NOW(), NOW());

INSERT INTO user_roles (user_id, role_id)
SELECT @customer_admin, id FROM roles WHERE name = 'ADMIN'
UNION ALL SELECT @staff, id FROM roles WHERE name = 'STAFF'
UNION ALL SELECT @user_a, id FROM roles WHERE name = 'CUSTOMER'
UNION ALL SELECT @user_b, id FROM roles WHERE name = 'CUSTOMER'
UNION ALL SELECT @user_deleted, id FROM roles WHERE name = 'CUSTOMER';

INSERT INTO customers (id, user_id, is_deleted, created_at, updated_at)
VALUES (@customer_a, @user_a, FALSE, NOW(), NOW()),
       (@customer_b, @user_b, FALSE, NOW(), NOW()),
       (@customer_deleted, @user_deleted, TRUE, NOW(), NOW());

INSERT INTO orders (id, customer_id, order_code, status, receiver_name, receiver_phone,
                    shipping_street, shipping_ward, shipping_district, shipping_city,
                    sub_total, total_amount, created_at, updated_at)
VALUES
  ('63000000-0000-4000-8000-000000000101', @customer_a, 'CI63-ALPHA-NEW', 'CONFIRMED',
   'Fixture', '0900000001', 'Test Street', 'Test Ward', 'Test District', 'Test City',
   250000, 250000, '2026-01-20 23:59:59', '2026-01-20 23:59:59'),
  ('63000000-0000-4000-8000-000000000102', @customer_a, 'CI63-ALPHA-OLD', 'PENDING',
   'Fixture', '0900000001', 'Test Street', 'Test Ward', 'Test District', 'Test City',
   180000, 180000, '2026-01-18 10:00:00', '2026-01-18 10:00:00'),
  ('63000000-0000-4000-8000-000000000103', @customer_b, 'CI63-BETA', 'CONFIRMED',
   'Fixture', '0900000002', 'Test Street', 'Test Ward', 'Test District', 'Test City',
   220000, 220000, '2026-01-20 10:00:00', '2026-01-20 10:00:00');
COMMIT;
