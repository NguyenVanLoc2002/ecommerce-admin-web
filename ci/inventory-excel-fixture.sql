-- Synthetic records for the isolated Admin integration database.
START TRANSACTION;
SET @product = '67000000-0000-4000-8000-000000000001';
SET @north = '67000000-0000-4000-8000-000000000011';
SET @south = '67000000-0000-4000-8000-000000000012';
SET @write_only = '67000000-0000-4000-8000-000000000013';
SET @super_admin = '67000000-0000-4000-8000-000000000014';
SET @test_hash = (SELECT password_hash FROM users WHERE email = 'admin-ci@example.test');

INSERT INTO users (id, email, password_hash, first_name, last_name, created_at, updated_at)
VALUES (@write_only, 'inventory-ci-write@example.test', @test_hash, 'Write', 'Fixture', NOW(), NOW()),
       (@super_admin, 'inventory-ci-super@example.test', @test_hash, 'Super', 'Fixture', NOW(), NOW());
INSERT INTO user_roles (user_id, role_id)
SELECT @write_only, id FROM roles WHERE name = 'ADMIN'
UNION ALL SELECT @super_admin, id FROM roles WHERE name = 'SUPER_ADMIN';
INSERT INTO staff_permission_overrides (user_id, permission_code, scope_type, scope_key, effect)
VALUES (@write_only, 'inventory.export', 'GLOBAL', '', 'DENY');

INSERT INTO products (id, name, slug, created_at, updated_at)
VALUES (@product, 'AW67 Count Fixture', 'aw67-count-fixture', NOW(), NOW());
INSERT INTO warehouses (id, name, code, created_at, updated_at)
VALUES (@north, 'Count North', 'CI67-NORTH', NOW(), NOW()),
       (@south, 'Count South', 'CI67-SOUTH', NOW(), NOW());
INSERT INTO product_variants (id, product_id, sku, variant_name, base_price, created_at, updated_at)
SELECT CONCAT('67000000-0000-4000-8001-', LPAD(seq, 12, '0')),
       @product, CONCAT('00', LPAD(seq, 3, '0')), CONCAT('Fixture ', seq), 100000, NOW(), NOW()
FROM seq_1_to_11;
INSERT INTO inventories (id, variant_id, warehouse_id, on_hand, reserved, version, created_at, updated_at)
SELECT CONCAT('67000000-0000-4000-8002-', LPAD(seq, 12, '0')),
       CONCAT('67000000-0000-4000-8001-', LPAD((seq + 1) DIV 2, 12, '0')),
       IF(MOD(seq, 2), @north, @south), IF(MOD(seq, 2), 9, 3), IF(MOD(seq, 2), 4, 0),
       0, NOW(), '2026-01-20 12:00:00' + INTERVAL seq SECOND
FROM seq_1_to_22;
COMMIT;
