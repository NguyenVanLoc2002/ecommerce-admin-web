-- Synthetic Super Admin for the isolated AW #69 API suite.
START TRANSACTION;
SET @staff_permissions_admin = UUID();
INSERT INTO users (id, email, password_hash, first_name, last_name, created_at, updated_at)
VALUES (@staff_permissions_admin, 'staff-permissions-ci@example.test', '$2a$12$CKu92UabvBei6Tes5J9qreomm69o.kZAHFucHTGG4A0h/d.ZT2piW', 'Permissions', 'Fixture', NOW(), NOW());
INSERT INTO user_roles (user_id, role_id)
VALUES (@staff_permissions_admin, (SELECT id FROM roles WHERE name = 'SUPER_ADMIN'));
COMMIT;
