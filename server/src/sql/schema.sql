-- Drop tables if re-running the script
DROP TABLE IF EXISTS transfers;
DROP TABLE IF EXISTS recipients;
DROP TABLE IF EXISTS customers;

-- 1. Customers Table
CREATE TABLE customers (
    id SERIAL PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Recipients Table
CREATE TABLE recipients (
    id SERIAL PRIMARY KEY,
    customer_id INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    full_name VARCHAR(100) NOT NULL,
    account_number VARCHAR(50) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Composite unique constraint so transfers can verify recipient ownership
    UNIQUE (id, customer_id)
);

-- 3. Transfers Table
CREATE TABLE transfers (
    id SERIAL PRIMARY KEY,
    customer_id INT NOT NULL REFERENCES customers(id),
    recipient_id INT NOT NULL,
    amount NUMERIC(10, 2) NOT NULL,
    fee NUMERIC(10, 2) NOT NULL,
    total NUMERIC(10, 2) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Ensure the recipient belongs to the sending customer
    CONSTRAINT fk_transfer_recipient_owner 
        FOREIGN KEY (recipient_id, customer_id) 
        REFERENCES recipients(id, customer_id),

    -- Business Rule: Amount between USD 10.00 and USD 1,000.00
    CONSTRAINT chk_transfer_amount 
        CHECK (amount >= 10.00 AND amount <= 1000.00),

    -- Business Rule: Fee is 3% of amount, minimum USD 2.00
    CONSTRAINT chk_transfer_fee 
        CHECK (fee = GREATEST(2.00, ROUND(amount * 0.03, 2))),

    -- Business Rule: Total equals amount + fee
    CONSTRAINT chk_transfer_total 
        CHECK (total = amount + fee),

    -- Business Rule: Valid statuses only
    CONSTRAINT chk_transfer_status 
        CHECK (status IN ('PENDING', 'PAID', 'FAILED', 'CANCELLED'))
);

-- Indexes for query performance
CREATE INDEX idx_transfers_status_created ON transfers(status, created_at);
CREATE INDEX idx_transfers_customer_created ON transfers(customer_id, created_at);

-- ==========================================
-- SAMPLE DATA
-- ==========================================

-- 4 Customers (Customer 4 will have no transfers to test Query C)
INSERT INTO customers (id, full_name, email) VALUES
(1, 'Tendai Moyo', 'tendai.moyo@example.com'),
(2, 'Chipo Ndlovu', 'chipo.ndlovu@example.com'),
(3, 'Farai Chikwanda', 'farai.c@example.com'),
(4, 'Rumbidzai Gumbo', 'rumbi.gumbo@example.com');

-- 5 Recipients across the customers
INSERT INTO recipients (id, customer_id, full_name, account_number) VALUES
(1, 1, 'Tariro Moyo', 'ACC-1001'),
(2, 1, 'Kudakwashe Sibanda', 'ACC-1002'),
(3, 2, 'Nyasha Ndlovu', 'ACC-2001'),
(4, 3, 'Tinashe Mutasa', 'ACC-3001'),
(5, 3, 'Anesu Dube', 'ACC-3002');

-- 10 Transfers with mixed statuses, dynamic dates, and exact fee math
-- Fee formula: GREATEST(2.00, ROUND(amount * 0.03, 2))
INSERT INTO transfers (customer_id, recipient_id, amount, fee, total, status, created_at) VALUES
-- Customer 1 transfers
(1, 1, 50.00,   2.00,  52.00,  'PENDING',   NOW() - INTERVAL '3 hours'),   -- Stale PENDING (> 1 hr)
(1, 2, 200.00,  6.00,  206.00, 'PAID',      NOW() - INTERVAL '1 day'),     -- This month
(1, 1, 500.00,  15.00, 515.00, 'PAID',      NOW() - INTERVAL '2 days'),    -- This month
(1, 2, 100.00,  3.00,  103.00, 'PAID',      NOW() - INTERVAL '40 days'),   -- Last month (excluded from Query B)

-- Customer 2 transfers
(2, 3, 1000.00, 30.00, 1030.00, 'PAID',     NOW() - INTERVAL '4 hours'),   -- This month (highest total)
(2, 3, 25.00,   2.00,  27.00,   'PENDING',  NOW() - INTERVAL '20 minutes'),-- Recent PENDING (< 1 hr)
(2, 3, 75.00,   2.25,  77.25,   'FAILED',   NOW() - INTERVAL '3 days'),    -- Failed transfer

-- Customer 3 transfers
(3, 4, 300.00,  9.00,  309.00,  'PENDING',  NOW() - INTERVAL '2 days'),    -- Stale PENDING (> 1 hr)
(3, 5, 150.00,  4.50,  154.50,  'PAID',     NOW() - INTERVAL '5 hours'),   -- This month
(3, 4, 80.00,   2.40,  82.40,   'CANCELLED',NOW() - INTERVAL '6 days');    -- Cancelled transfer

-- Reset sequences to match manually inserted IDs
SELECT setval('customers_id_seq', (SELECT MAX(id) FROM customers));
SELECT setval('recipients_id_seq', (SELECT MAX(id) FROM recipients));
