-- Synthetic AW #70 purchases in the isolated database. The AW #63 fixture supplies comparison profiles.
START TRANSACTION;
SET @prefix = '70000000-0000-4000-8000-000000000';
SET @buyer = CONCAT(@prefix, '001');
SET @customer_password_hash = (SELECT password_hash FROM users WHERE email = 'customer-ci-a@example.test');
SET @receiver = 'Purchase Fixture';
SET @phone = '0900000070';
SET @city = 'Test City';
SET @ward = 'Test Ward';

INSERT INTO users (id, email, password_hash, first_name, last_name, email_verified_at, created_at, updated_at)
VALUES (CONCAT(@prefix, '010'), 'customer-ci-purchases@example.test', @customer_password_hash,
        'Same', 'Name', NOW(), NOW(), NOW());
INSERT INTO user_roles (user_id, role_id)
SELECT CONCAT(@prefix, '010'), id FROM roles WHERE name = 'CUSTOMER';
INSERT INTO customers (id, user_id, created_at, updated_at)
VALUES (@buyer, CONCAT(@prefix, '010'), NOW(), NOW());

INSERT INTO addresses (id, customer_id, receiver_name, phone_number, street_address, ward, district, city,
                       address_type, is_default, label, is_deleted, created_at, updated_at)
VALUES
  (CONCAT(@prefix, '021'), @buyer, @receiver, @phone, '99 Current Street', @ward, NULL, @city,
   'SHIPPING', TRUE, 'Home', FALSE, '2026-02-01', '2026-02-01'),
  (CONCAT(@prefix, '022'), @buyer, @receiver, @phone, '19 Billing Street', @ward, 'Test District', @city,
   'BILLING', FALSE, NULL, FALSE, '2026-02-03', '2026-02-03'),
  (CONCAT(@prefix, '023'), @buyer, @receiver, @phone, '18 Deleted Street', @ward, NULL, @city,
   'BOTH', FALSE, NULL, TRUE, '2026-02-04', '2026-02-04');

INSERT INTO orders (id, customer_id, order_code, status, payment_method, payment_status,
                    receiver_name, receiver_phone, shipping_street, shipping_ward, shipping_city,
                    sub_total, total_amount, created_at, updated_at)
VALUES
  (CONCAT(@prefix, '101'), @buyer, 'CI70-PARTIAL', 'COMPLETED', 'COD', 'PARTIALLY_REFUNDED',
   @receiver, @phone, '1 Checkout Street', @ward, @city, 140000, 140000, '2026-02-01', '2026-02-01'),
  (CONCAT(@prefix, '102'), @buyer, 'CI70-FULL', 'COMPLETED', 'ONLINE', 'REFUNDED',
   @receiver, @phone, '1 Checkout Street', @ward, @city, 60000, 60000, '2026-02-12', '2026-02-12'),
  (CONCAT(@prefix, '103'), @buyer, 'CI70-CANCELLED-PAID', 'CANCELLED', 'ONLINE', 'PAID',
   @receiver, @phone, '1 Checkout Street', @ward, @city, 50000, 50000, '2026-02-13', '2026-02-13'),
  (CONCAT(@prefix, '104'), @buyer, 'CI70-COD-AWAITING', 'DELIVERED', 'COD', 'PENDING',
   @receiver, @phone, '1 Checkout Street', @ward, @city, 70000, 70000, '2026-02-14', '2026-02-14'),
  (CONCAT(@prefix, '105'), @buyer, 'CI70-COD-UNVERIFIED', 'COMPLETED', 'COD', 'PAID',
   @receiver, @phone, '1 Checkout Street', @ward, @city, 30000, 30000, '2026-02-15', '2026-02-15'),
  (CONCAT(@prefix, '106'), @buyer, 'CI70-LATEST-PURCHASE', 'COMPLETED', 'ONLINE', 'PAID',
   @receiver, @phone, '1 Checkout Street', @ward, @city, 200000, 200000, '2026-02-10 12:00:00', '2026-02-10'),
  (CONCAT(@prefix, '107'), @buyer, 'CI70-CANCELLED-UNPAID', 'CANCELLED', 'ONLINE', 'PENDING',
   @receiver, @phone, '1 Checkout Street', @ward, @city, 40000, 40000, '2026-02-16', '2026-02-16');

INSERT INTO payments (id, order_id, payment_code, method, status, amount, paid_at, created_at, updated_at)
SELECT CONCAT(@prefix, '2', RIGHT(id, 2)), id, order_code, payment_method, payment_status,
       total_amount, created_at, created_at, created_at
FROM orders WHERE customer_id = @buyer AND payment_status IN ('PAID', 'PARTIALLY_REFUNDED', 'REFUNDED');

INSERT INTO payment_transactions (id, payment_id, transaction_code, status, amount, method, provider,
                                  reference_type, created_at, updated_at)
VALUES
  (CONCAT(@prefix, '301'), CONCAT(@prefix, '201'), 'CI70-COLLECT-1', 'SUCCESS', 140000, 'COD', NULL,
   'COD_COLLECTION', '2026-02-01', '2026-02-01'),
  (CONCAT(@prefix, '302'), CONCAT(@prefix, '201'), 'CI70-COLLECT-2', 'SUCCESS', 140000, 'COD', NULL,
   'COD_COLLECTION', '2026-02-01', '2026-02-01'),
  (CONCAT(@prefix, '303'), CONCAT(@prefix, '202'), 'CI70-COLLECT-3', 'SUCCESS', 60000, 'ONLINE', 'MOMO',
   'WEBHOOK', '2026-02-12', '2026-02-12'),
  (CONCAT(@prefix, '304'), CONCAT(@prefix, '203'), 'CI70-COLLECT-4', 'SUCCESS', 50000, 'ONLINE', 'MOMO',
   'LATE_SUCCESS_AFTER_CANCEL', '2026-02-13', '2026-02-13'),
  (CONCAT(@prefix, '306'), CONCAT(@prefix, '206'), 'CI70-COLLECT-6', 'SUCCESS', 200000, 'ONLINE', 'MOMO',
   'WEBHOOK', '2026-02-10 12:00:00', '2026-02-10 12:00:00');

INSERT INTO payment_refunds (id, payment_id, refund_code, amount, status, refunded_at, created_at, updated_at)
VALUES
  (CONCAT(@prefix, '401'), CONCAT(@prefix, '201'), 'CI70-REFUND-1', 20000, 'COMPLETED', '2026-02-02', '2026-02-02', '2026-02-02'),
  (CONCAT(@prefix, '402'), CONCAT(@prefix, '201'), 'CI70-REFUND-2', 20000, 'COMPLETED', '2026-02-03', '2026-02-03', '2026-02-03'),
  (CONCAT(@prefix, '403'), CONCAT(@prefix, '201'), 'CI70-REFUND-3', 10000, 'PROCESSING', NULL, '2026-02-04', '2026-02-04'),
  (CONCAT(@prefix, '404'), CONCAT(@prefix, '202'), 'CI70-REFUND-4', 60000, 'COMPLETED', '2026-02-13', '2026-02-13', '2026-02-13'),
  (CONCAT(@prefix, '405'), CONCAT(@prefix, '203'), 'CI70-REFUND-5', 12000, 'PENDING', NULL, '2026-02-14', '2026-02-14');
COMMIT;
