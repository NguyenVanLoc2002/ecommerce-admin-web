-- Isolated local Catalog review database only. Records use deterministic 94-prefixed IDs.
-- Apply after Flyway and auth-fixture.sql. Re-running preserves any edits to these fixture records.
SET NAMES utf8mb4;
START TRANSACTION;

INSERT INTO brands (id, name, slug, status, created_at, updated_at) VALUES
  ('94000001-0000-4000-8000-000000000001', 'LOCEN Studio', 'wave1-locen-studio', 'ACTIVE', '2026-12-16 03:30:00', '2026-12-16 03:30:00'),
  ('94000001-0000-4000-8000-000000000002', 'Mộc Atelier', 'wave1-moc-atelier', 'INACTIVE', '2026-12-16 03:30:00', '2026-12-16 03:30:00')
ON DUPLICATE KEY UPDATE id = id;

INSERT INTO categories (id, parent_id, name, slug, sort_order, return_policy, created_at, updated_at) VALUES
  ('94000002-0000-4000-8000-000000000001', NULL, 'Thời trang nữ', 'wave1-thoi-trang-nu', 1, 'STANDARD', '2026-12-16 03:30:00', '2026-12-16 03:30:00'),
  ('94000002-0000-4000-8000-000000000002', '94000002-0000-4000-8000-000000000001', 'Áo khoác', 'wave1-ao-khoac', 2, 'SEALED_ONLY', '2026-12-16 03:30:00', '2026-12-16 03:30:00'),
  ('94000002-0000-4000-8000-000000000003', '94000002-0000-4000-8000-000000000002', 'Áo khoác dài', 'wave1-ao-khoac-dai', 3, NULL, '2026-12-16 03:30:00', '2026-12-16 03:30:00'),
  ('94000002-0000-4000-8000-000000000004', '94000002-0000-4000-8000-000000000001', 'Đầm và chân váy', 'wave1-dam-va-chan-vay', 4, NULL, '2026-12-16 03:30:00', '2026-12-16 03:30:00')
ON DUPLICATE KEY UPDATE id = id;

INSERT INTO products (id, name, slug, short_description, description, brand_id, status, is_featured, is_deleted, deleted_at, created_at, updated_at) VALUES
  ('94000003-0000-4000-8000-000000000001', 'Áo khoác An', 'wave1-ao-khoac-an', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000001', 'PUBLISHED', 1, 0, NULL, '2026-12-16 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000002', 'Đầm lụa Mây', 'wave1-catalog-02', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000001', 'DRAFT', 0, 0, NULL, '2026-12-15 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000003', 'Quần suông Nếp', 'wave1-catalog-03', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000002', 'ARCHIVED', 0, 0, NULL, '2026-12-14 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000004', 'Sơ mi Lụa Mộc', 'wave1-catalog-04', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000001', 'PUBLISHED', 0, 1, '2026-12-16 03:30:00', '2026-12-13 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000005', 'Áo khoác dáng dài từ vải dệt có lớp lót dành cho bộ sưu tập mùa thu đông', 'wave1-catalog-05', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000001', 'PUBLISHED', 0, 0, NULL, '2026-12-12 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000006', 'Sản phẩm mẫu Catalog 06', 'wave1-catalog-06', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000002', 'PUBLISHED', 0, 0, NULL, '2026-12-11 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000007', 'Sản phẩm mẫu Catalog 07', 'wave1-catalog-07', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000001', 'PUBLISHED', 0, 0, NULL, '2026-12-10 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000008', 'Sản phẩm mẫu Catalog 08', 'wave1-catalog-08', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000001', 'PUBLISHED', 0, 0, NULL, '2026-12-09 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000009', 'Sản phẩm mẫu Catalog 09', 'wave1-catalog-09', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000002', 'PUBLISHED', 0, 0, NULL, '2026-12-08 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000010', 'Sản phẩm mẫu Catalog 10', 'wave1-catalog-10', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000001', 'PUBLISHED', 0, 0, NULL, '2026-12-07 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000011', 'Sản phẩm mẫu Catalog 11', 'wave1-catalog-11', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000001', 'PUBLISHED', 0, 0, NULL, '2026-12-06 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000012', 'Sản phẩm mẫu Catalog 12', 'wave1-catalog-12', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000002', 'PUBLISHED', 0, 0, NULL, '2026-12-05 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000013', 'Sản phẩm mẫu Catalog 13', 'wave1-catalog-13', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000001', 'PUBLISHED', 0, 0, NULL, '2026-12-04 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000014', 'Sản phẩm mẫu Catalog 14', 'wave1-catalog-14', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000001', 'PUBLISHED', 0, 0, NULL, '2026-12-03 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000015', 'Sản phẩm mẫu Catalog 15', 'wave1-catalog-15', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000002', 'PUBLISHED', 0, 0, NULL, '2026-12-02 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000016', 'Sản phẩm mẫu Catalog 16', 'wave1-catalog-16', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000001', 'PUBLISHED', 0, 0, NULL, '2026-12-01 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000017', 'Sản phẩm mẫu Catalog 17', 'wave1-catalog-17', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000001', 'PUBLISHED', 0, 0, NULL, '2026-12-01 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000018', 'Sản phẩm mẫu Catalog 18', 'wave1-catalog-18', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000002', 'PUBLISHED', 0, 0, NULL, '2026-12-01 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000019', 'Sản phẩm mẫu Catalog 19', 'wave1-catalog-19', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000001', 'PUBLISHED', 0, 0, NULL, '2026-12-01 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000020', 'Sản phẩm mẫu Catalog 20', 'wave1-catalog-20', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000001', 'PUBLISHED', 0, 0, NULL, '2026-12-01 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000021', 'Sản phẩm mẫu Catalog 21', 'wave1-catalog-21', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000002', 'PUBLISHED', 0, 0, NULL, '2026-12-01 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000022', 'Sản phẩm mẫu Catalog 22', 'wave1-catalog-22', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000001', 'PUBLISHED', 0, 0, NULL, '2026-12-01 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000023', 'Sản phẩm mẫu Catalog 23', 'wave1-catalog-23', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000001', 'PUBLISHED', 0, 0, NULL, '2026-12-01 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000024', 'Sản phẩm mẫu Catalog 24', 'wave1-catalog-24', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000002', 'PUBLISHED', 0, 0, NULL, '2026-12-01 03:30:00', '2026-12-16 03:30:00'),
  ('94000003-0000-4000-8000-000000000025', 'Sản phẩm mẫu Catalog 25', 'wave1-catalog-25', 'Bộ sưu tập mẫu LOCEN', 'Dữ liệu kiểm thử Catalog. Sản phẩm dùng để đối chiếu giao diện và quy trình vận hành.', '94000001-0000-4000-8000-000000000001', 'PUBLISHED', 0, 0, NULL, '2026-12-01 03:30:00', '2026-12-16 03:30:00')
ON DUPLICATE KEY UPDATE id = id;

-- Populate the Backend search document for these synthetic SQL imports.
UPDATE products SET search_text = CASE id
  WHEN '94000003-0000-4000-8000-000000000001' THEN 'ao khoac an wave1 ao khoac an'
  WHEN '94000003-0000-4000-8000-000000000002' THEN 'dam lua may wave1 catalog 02'
  WHEN '94000003-0000-4000-8000-000000000003' THEN 'quan suong nep wave1 catalog 03'
  WHEN '94000003-0000-4000-8000-000000000004' THEN 'so mi lua moc wave1 catalog 04'
  WHEN '94000003-0000-4000-8000-000000000005' THEN 'ao khoac dang dai tu vai det co lop lot danh cho bo suu tap mua thu dong wave1 catalog 05'
  WHEN '94000003-0000-4000-8000-000000000006' THEN 'san pham mau catalog 06 wave1 catalog 06'
  WHEN '94000003-0000-4000-8000-000000000007' THEN 'san pham mau catalog 07 wave1 catalog 07'
  WHEN '94000003-0000-4000-8000-000000000008' THEN 'san pham mau catalog 08 wave1 catalog 08'
  WHEN '94000003-0000-4000-8000-000000000009' THEN 'san pham mau catalog 09 wave1 catalog 09'
  WHEN '94000003-0000-4000-8000-000000000010' THEN 'san pham mau catalog 10 wave1 catalog 10'
  WHEN '94000003-0000-4000-8000-000000000011' THEN 'san pham mau catalog 11 wave1 catalog 11'
  WHEN '94000003-0000-4000-8000-000000000012' THEN 'san pham mau catalog 12 wave1 catalog 12'
  WHEN '94000003-0000-4000-8000-000000000013' THEN 'san pham mau catalog 13 wave1 catalog 13'
  WHEN '94000003-0000-4000-8000-000000000014' THEN 'san pham mau catalog 14 wave1 catalog 14'
  WHEN '94000003-0000-4000-8000-000000000015' THEN 'san pham mau catalog 15 wave1 catalog 15'
  WHEN '94000003-0000-4000-8000-000000000016' THEN 'san pham mau catalog 16 wave1 catalog 16'
  WHEN '94000003-0000-4000-8000-000000000017' THEN 'san pham mau catalog 17 wave1 catalog 17'
  WHEN '94000003-0000-4000-8000-000000000018' THEN 'san pham mau catalog 18 wave1 catalog 18'
  WHEN '94000003-0000-4000-8000-000000000019' THEN 'san pham mau catalog 19 wave1 catalog 19'
  WHEN '94000003-0000-4000-8000-000000000020' THEN 'san pham mau catalog 20 wave1 catalog 20'
  WHEN '94000003-0000-4000-8000-000000000021' THEN 'san pham mau catalog 21 wave1 catalog 21'
  WHEN '94000003-0000-4000-8000-000000000022' THEN 'san pham mau catalog 22 wave1 catalog 22'
  WHEN '94000003-0000-4000-8000-000000000023' THEN 'san pham mau catalog 23 wave1 catalog 23'
  WHEN '94000003-0000-4000-8000-000000000024' THEN 'san pham mau catalog 24 wave1 catalog 24'
  WHEN '94000003-0000-4000-8000-000000000025' THEN 'san pham mau catalog 25 wave1 catalog 25'
  END
WHERE id IN (
  '94000003-0000-4000-8000-000000000001',
  '94000003-0000-4000-8000-000000000002',
  '94000003-0000-4000-8000-000000000003',
  '94000003-0000-4000-8000-000000000004',
  '94000003-0000-4000-8000-000000000005',
  '94000003-0000-4000-8000-000000000006',
  '94000003-0000-4000-8000-000000000007',
  '94000003-0000-4000-8000-000000000008',
  '94000003-0000-4000-8000-000000000009',
  '94000003-0000-4000-8000-000000000010',
  '94000003-0000-4000-8000-000000000011',
  '94000003-0000-4000-8000-000000000012',
  '94000003-0000-4000-8000-000000000013',
  '94000003-0000-4000-8000-000000000014',
  '94000003-0000-4000-8000-000000000015',
  '94000003-0000-4000-8000-000000000016',
  '94000003-0000-4000-8000-000000000017',
  '94000003-0000-4000-8000-000000000018',
  '94000003-0000-4000-8000-000000000019',
  '94000003-0000-4000-8000-000000000020',
  '94000003-0000-4000-8000-000000000021',
  '94000003-0000-4000-8000-000000000022',
  '94000003-0000-4000-8000-000000000023',
  '94000003-0000-4000-8000-000000000024',
  '94000003-0000-4000-8000-000000000025'
) AND search_text IS NULL;

INSERT INTO product_categories (product_id, category_id) VALUES
  ('94000003-0000-4000-8000-000000000001', '94000002-0000-4000-8000-000000000003'),
  ('94000003-0000-4000-8000-000000000002', '94000002-0000-4000-8000-000000000004'),
  ('94000003-0000-4000-8000-000000000003', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000004', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000005', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000006', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000007', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000008', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000009', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000010', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000011', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000012', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000013', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000014', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000015', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000016', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000017', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000018', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000019', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000020', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000021', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000022', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000023', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000024', '94000002-0000-4000-8000-000000000002'),
  ('94000003-0000-4000-8000-000000000025', '94000002-0000-4000-8000-000000000002')
ON DUPLICATE KEY UPDATE product_id = product_id;

INSERT INTO product_attributes (id, name, code, type, created_at, updated_at) VALUES
  ('94000004-0000-4000-8000-000000000001', 'Màu sắc', 'WAVE1_COLOR', 'VARIANT', '2026-12-16 03:30:00', '2026-12-16 03:30:00'),
  ('94000004-0000-4000-8000-000000000002', 'Kích cỡ', 'WAVE1_SIZE', 'VARIANT', '2026-12-16 03:30:00', '2026-12-16 03:30:00'),
  ('94000004-0000-4000-8000-000000000003', 'Chất liệu', 'WAVE1_MATERIAL', 'DESCRIPTIVE', '2026-12-16 03:30:00', '2026-12-16 03:30:00')
ON DUPLICATE KEY UPDATE id = id;

INSERT INTO product_attribute_values (id, attribute_id, value, display_value, created_at, updated_at) VALUES
  ('94000005-0000-4000-8000-000000000001', '94000004-0000-4000-8000-000000000001', 'CHARCOAL', 'Than', '2026-12-16 03:30:00', '2026-12-16 03:30:00'),
  ('94000005-0000-4000-8000-000000000002', '94000004-0000-4000-8000-000000000001', 'CREAM', 'Kem', '2026-12-16 03:30:00', '2026-12-16 03:30:00'),
  ('94000005-0000-4000-8000-000000000003', '94000004-0000-4000-8000-000000000002', 'S', 'S', '2026-12-16 03:30:00', '2026-12-16 03:30:00'),
  ('94000005-0000-4000-8000-000000000004', '94000004-0000-4000-8000-000000000002', 'M', 'M', '2026-12-16 03:30:00', '2026-12-16 03:30:00'),
  ('94000005-0000-4000-8000-000000000005', '94000004-0000-4000-8000-000000000003', 'LINEN', 'Lanh', '2026-12-16 03:30:00', '2026-12-16 03:30:00')
ON DUPLICATE KEY UPDATE id = id;

INSERT INTO product_variants (id, product_id, sku, variant_name, status, base_price, sale_price, weight_gram, created_at, updated_at) VALUES
  ('94000006-0000-4000-8000-000000000001', '94000003-0000-4000-8000-000000000001', 'WAVE1-LC-1001-S', 'Than / S', 'ACTIVE', 1490000, 1290000, 450, '2026-12-16 03:30:00', '2026-12-16 03:30:00'),
  ('94000006-0000-4000-8000-000000000002', '94000003-0000-4000-8000-000000000001', 'WAVE1-LC-1001-M', 'Than / M', 'ACTIVE', 1490000, NULL, 450, '2026-12-16 03:30:00', '2026-12-16 03:30:00'),
  ('94000006-0000-4000-8000-000000000003', '94000003-0000-4000-8000-000000000001', 'WAVE1-LC-1001-C', 'Kem / M', 'INACTIVE', 1490000, NULL, 450, '2026-12-16 03:30:00', '2026-12-16 03:30:00')
ON DUPLICATE KEY UPDATE id = id;

INSERT INTO warehouses (id, name, code, status, created_at, updated_at) VALUES
  ('9400000b-0000-4000-8000-000000000001', 'Kho Hồ Chí Minh', 'WAVE1_HCM', 'ACTIVE', '2026-12-16 03:30:00', '2026-12-16 03:30:00')
ON DUPLICATE KEY UPDATE id = id;

INSERT INTO inventories (id, warehouse_id, variant_id, on_hand, reserved, created_at, updated_at) VALUES
  ('9400000c-0000-4000-8000-000000000001', '9400000b-0000-4000-8000-000000000001', '94000006-0000-4000-8000-000000000001', 3, 0, '2026-12-16 03:30:00', '2026-12-16 03:30:00'),
  ('9400000c-0000-4000-8000-000000000002', '9400000b-0000-4000-8000-000000000001', '94000006-0000-4000-8000-000000000002', 4, 0, '2026-12-16 03:30:00', '2026-12-16 03:30:00')
ON DUPLICATE KEY UPDATE id = id;

INSERT INTO variant_attribute_values (variant_id, attribute_value_id) VALUES
  ('94000006-0000-4000-8000-000000000001', '94000005-0000-4000-8000-000000000001'),
  ('94000006-0000-4000-8000-000000000001', '94000005-0000-4000-8000-000000000003'),
  ('94000006-0000-4000-8000-000000000002', '94000005-0000-4000-8000-000000000001'),
  ('94000006-0000-4000-8000-000000000002', '94000005-0000-4000-8000-000000000004'),
  ('94000006-0000-4000-8000-000000000003', '94000005-0000-4000-8000-000000000002'),
  ('94000006-0000-4000-8000-000000000003', '94000005-0000-4000-8000-000000000004')
ON DUPLICATE KEY UPDATE variant_id = variant_id;

INSERT INTO product_media (id, product_id, media_url, media_type, sort_order, is_primary, created_at, updated_at) VALUES
  ('94000007-0000-4000-8000-000000000001', '94000003-0000-4000-8000-000000000001', '/catalog-review/photo-1.jpg', 'IMAGE', 1, 1, '2026-12-16 03:30:00', '2026-12-16 03:30:00'),
  ('94000007-0000-4000-8000-000000000002', '94000003-0000-4000-8000-000000000001', '/catalog-review/photo-2.jpg', 'IMAGE', 2, 0, '2026-12-16 03:30:00', '2026-12-16 03:30:00'),
  ('94000007-0000-4000-8000-000000000003', '94000003-0000-4000-8000-000000000005', '/catalog-review/photo-3.jpg', 'IMAGE', 3, 1, '2026-12-16 03:30:00', '2026-12-16 03:30:00')
ON DUPLICATE KEY UPDATE id = id;

INSERT INTO product_badges (id, code, label, active, priority) VALUES
  ('94000008-0000-4000-8000-000000000001', 'WAVE1_NEW', 'Mới về', 1, 10),
  ('94000008-0000-4000-8000-000000000002', 'WAVE1_LIMITED', 'Phiên bản giới hạn', 0, 20)
ON DUPLICATE KEY UPDATE id = id;

INSERT INTO product_badge_links (product_id, badge_id) VALUES
  ('94000003-0000-4000-8000-000000000001', '94000008-0000-4000-8000-000000000001')
ON DUPLICATE KEY UPDATE product_id = product_id;

INSERT INTO size_guides (id, name, active, content) VALUES
  ('94000009-0000-4000-8000-000000000001', 'Bảng kích cỡ áo khoác LOCEN', 1, '{"measurement":"GARMENT","notes":"Số đo áo mẫu","columns":[{"key":"chest","label":"Vòng ngực","unit":"CM"}],"rows":[{"size":"S","values":{"chest":{"min":82,"max":88}}},{"size":"M","values":{"chest":{"min":88,"max":94}}}]}')
ON DUPLICATE KEY UPDATE id = id;

INSERT INTO size_guide_assignments (scope_key, guide_id, scope, product_id, priority) VALUES
  ('PRODUCT:94000003-0000-4000-8000-000000000001', '94000009-0000-4000-8000-000000000001', 'PRODUCT', '94000003-0000-4000-8000-000000000001', 10)
ON DUPLICATE KEY UPDATE scope_key = scope_key;

INSERT INTO users (id, email, password_hash, first_name, last_name, created_at, updated_at)
SELECT '9400000a-0000-4000-8000-000000000001', 'catalog-staff@example.test', admin_fixture.password_hash, 'Catalog', 'Staff', NOW(), NOW()
FROM users AS admin_fixture WHERE admin_fixture.email = 'admin-ci@example.test'
ON DUPLICATE KEY UPDATE id = users.id;
INSERT INTO user_roles (user_id, role_id)
SELECT '9400000a-0000-4000-8000-000000000001', roles.id FROM roles WHERE roles.name = 'STAFF'
ON DUPLICATE KEY UPDATE user_id = user_id;

INSERT INTO users (id, email, password_hash, first_name, last_name, created_at, updated_at)
SELECT '9400000a-0000-4000-8000-000000000002', 'catalog-super@example.test', admin_fixture.password_hash, 'Catalog', 'Super', NOW(), NOW()
FROM users AS admin_fixture WHERE admin_fixture.email = 'admin-ci@example.test'
ON DUPLICATE KEY UPDATE id = users.id;
INSERT INTO user_roles (user_id, role_id)
SELECT '9400000a-0000-4000-8000-000000000002', roles.id FROM roles WHERE roles.name = 'SUPER_ADMIN'
ON DUPLICATE KEY UPDATE user_id = user_id;

INSERT INTO users (id, email, password_hash, first_name, last_name, created_at, updated_at)
SELECT '9400000a-0000-4000-8000-000000000003', 'catalog-readonly@example.test', admin_fixture.password_hash, 'Catalog', 'Read Only', NOW(), NOW()
FROM users AS admin_fixture WHERE admin_fixture.email = 'admin-ci@example.test'
ON DUPLICATE KEY UPDATE id = users.id;
INSERT INTO user_roles (user_id, role_id)
SELECT '9400000a-0000-4000-8000-000000000003', roles.id FROM roles WHERE roles.name = 'STAFF'
ON DUPLICATE KEY UPDATE user_id = user_id;
INSERT INTO staff_permission_overrides (user_id, permission_code, scope_type, scope_key, effect) VALUES
  ('9400000a-0000-4000-8000-000000000003', 'category.write', 'GLOBAL', '', 'DENY'),
  ('9400000a-0000-4000-8000-000000000003', 'brand.write', 'GLOBAL', '', 'DENY')
ON DUPLICATE KEY UPDATE effect = VALUES(effect);

COMMIT;
