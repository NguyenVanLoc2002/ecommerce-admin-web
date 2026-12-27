-- Local integration database only. BCrypt hash of the synthetic Vitest password.
START TRANSACTION;
SET @admin_id = UUID();
INSERT INTO users (id, email, password_hash, first_name, last_name, created_at, updated_at)
VALUES (@admin_id, 'admin-ci@example.test', '$2a$12$CKu92UabvBei6Tes5J9qreomm69o.kZAHFucHTGG4A0h/d.ZT2piW', 'Admin', 'Fixture', NOW(), NOW());
INSERT INTO user_roles (user_id, role_id)
VALUES (@admin_id, (SELECT id FROM roles WHERE name = 'ADMIN'));
COMMIT;
