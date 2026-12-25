
-- ==========================================
-- AAYUVARAM DATABASE SCHEMA
-- ==========================================

-- 1. VENDORS
CREATE TABLE IF NOT EXISTS vendors (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    brand_name VARCHAR(150) NOT NULL,
    sku_prefix VARCHAR(30) UNIQUE,
    commission_percent NUMERIC(5,2) NOT NULL DEFAULT 0,
    upi_id VARCHAR(150),
    bank_account_name VARCHAR(150),
    whatsapp VARCHAR(20),
    email VARCHAR(255),
    password_hash TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. ADMINS
CREATE TABLE IF NOT EXISTS admins (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username VARCHAR(100) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. PRODUCTS
CREATE TABLE IF NOT EXISTS products (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sku VARCHAR(80) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    vendor_id BIGINT NOT NULL REFERENCES vendors(id),
    price NUMERIC(12,2) NOT NULL CHECK (price >= 0),
    in_stock BOOLEAN NOT NULL DEFAULT TRUE,
    is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_vendor
ON products(vendor_id);

CREATE INDEX IF NOT EXISTS idx_products_visibility
ON products(is_hidden, in_stock);

-- 4. SETTINGS
CREATE TABLE IF NOT EXISTS settings (
    key VARCHAR(100) PRIMARY KEY,
    value TEXT
);

-- 5. ORDER GROUPS
-- One customer checkout can contain multiple vendor orders.
CREATE TABLE IF NOT EXISTS order_groups (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    client_ref VARCHAR(150) UNIQUE,
    customer_name VARCHAR(150) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    address TEXT NOT NULL,
    city VARCHAR(100),
    state VARCHAR(100),
    pincode VARCHAR(15),
    total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    shipping_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. ORDERS
CREATE TABLE IF NOT EXISTS orders (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_number VARCHAR(50) NOT NULL UNIQUE,
    group_id BIGINT REFERENCES order_groups(id),
    vendor_id BIGINT NOT NULL REFERENCES vendors(id),

    status VARCHAR(40) NOT NULL DEFAULT 'Awaiting payment'
    CHECK (status IN (
        'Awaiting payment',
        'Paid',
        'Sent to vendor',
        'Shipped',
        'Delivered',
        'Returned',
        'Cancelled'
    )),

    amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
    commission_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    vendor_share NUMERIC(12,2) NOT NULL DEFAULT 0,

    tracking_number VARCHAR(150),
    courier VARCHAR(150),
    is_settled BOOLEAN NOT NULL DEFAULT FALSE,

    source VARCHAR(50) DEFAULT 'website',
    website_ref VARCHAR(150),

    delivered_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_vendor
ON orders(vendor_id);

CREATE INDEX IF NOT EXISTS idx_orders_status
ON orders(status);

CREATE INDEX IF NOT EXISTS idx_orders_created
ON orders(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_group
ON orders(group_id);

-- 7. ORDER ITEMS
-- Product information is snapshotted to preserve historical orders.
CREATE TABLE IF NOT EXISTS order_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id BIGINT REFERENCES products(id) ON DELETE SET NULL,
    sku VARCHAR(80) NOT NULL,
    product_name VARCHAR(255) NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
    line_total NUMERIC(12,2) NOT NULL CHECK (line_total >= 0)
);

CREATE INDEX IF NOT EXISTS idx_order_items_order
ON order_items(order_id);

-- 8. ORDER EVENTS / STATUS HISTORY
CREATE TABLE IF NOT EXISTS order_events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    status VARCHAR(40) NOT NULL,
    note TEXT,
    changed_by VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_events_order
ON order_events(order_id, created_at DESC);

-- 9. IDEMPOTENCY
-- Prevents duplicate order creation when requests are retried.
CREATE TABLE IF NOT EXISTS idempotency_keys (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    client_ref VARCHAR(150) NOT NULL UNIQUE,
    response JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==========================================
-- SCHEMA COMPLETE
-- ==========================================
