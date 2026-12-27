-- Isolated read-only policy fixture for Admin F11 wire tests. No production publication.
INSERT INTO shipping_policy_versions (version, revision, title, content, status, effective_from)
VALUES (970101, 1, 'F11 synthetic policy', 'Synthetic draft. Not published.', 'DRAFT', '2026-12-01 00:00:00');
INSERT INTO shipping_policy_history (version, revision, title, content, status, effective_from, actor, changed_at)
SELECT 970101, 1, 'F11 synthetic policy', 'Synthetic draft. Not published.', 'DRAFT', '2026-12-01 00:00:00', id, '2026-12-01 00:00:00'
FROM users WHERE email = 'staff-permissions-ci@example.test';
