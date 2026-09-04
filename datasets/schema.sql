-- ============================================================
    --  Restaurant AI — PostgreSQL Schema
--  Run: psql -U postgres -d restaurant_ai -f schema.sql
-- ============================================================

CREATE DATABASE IF NOT EXISTS restaurant_ai;
\c restaurant_ai;

-- ── Menu Items ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS menu_items (
    item_id         SERIAL PRIMARY KEY,
    item_name       VARCHAR(100) NOT NULL,
    category        VARCHAR(50),
    ingredient_cost NUMERIC(10,2) NOT NULL,
    selling_price   NUMERIC(10,2) NOT NULL,
    is_available    BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ── Transactions ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS transactions (
    id          BIGSERIAL PRIMARY KEY,
    order_id    VARCHAR(20) NOT NULL,
    item_id     INT REFERENCES menu_items(item_id),
    item_name   VARCHAR(100),
    quantity    INT NOT NULL,
    price       NUMERIC(10,2) NOT NULL,
    cost        NUMERIC(10,2) NOT NULL,
    timestamp   TIMESTAMPTZ NOT NULL,
    customer_id VARCHAR(20)
);
CREATE INDEX IF NOT EXISTS idx_transactions_order_id  ON transactions(order_id);
CREATE INDEX IF NOT EXISTS idx_transactions_timestamp ON transactions(timestamp);
CREATE INDEX IF NOT EXISTS idx_transactions_item_id   ON transactions(item_id);

-- ── Orders ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS orders (
    order_id        VARCHAR(30) PRIMARY KEY,
    customer_name   VARCHAR(100),
    table_number    VARCHAR(20),
    subtotal        NUMERIC(10,2),
    tax             NUMERIC(10,2),
    total           NUMERIC(10,2),
    status          VARCHAR(20) DEFAULT 'CONFIRMED'
                      CHECK (status IN ('CONFIRMED','PREPARING','READY','SERVED')),
    source          VARCHAR(20) DEFAULT 'POS'
                      CHECK (source IN ('POS','VOICE_ORDER')),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ── Order Line Items ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS order_items (
    id          BIGSERIAL PRIMARY KEY,
    order_id    VARCHAR(30) REFERENCES orders(order_id),
    item_name   VARCHAR(100),
    qty         INT NOT NULL,
    price       NUMERIC(10,2),
    subtotal    NUMERIC(10,2),
    instructions TEXT
);

-- ── Customer Reviews ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS reviews (
    id          BIGSERIAL PRIMARY KEY,
    item_id     INT REFERENCES menu_items(item_id),
    item_name   VARCHAR(100),
    rating      SMALLINT CHECK (rating BETWEEN 1 AND 5),
    review_text TEXT,
    review_date DATE DEFAULT CURRENT_DATE
);

-- ── ML Analytics Cache ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS analytics_cache (
    cache_key   VARCHAR(80) PRIMARY KEY,
    payload     JSONB NOT NULL,
    computed_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── Indexes ──────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_reviews_item_id ON reviews(item_id);
CREATE INDEX IF NOT EXISTS idx_orders_status   ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created  ON orders(created_at);

-- ── Seed: Menu Items ─────────────────────────────────────────
INSERT INTO menu_items (item_id, item_name, category, ingredient_cost, selling_price) VALUES
 (1,  'Margherita Pizza',     'Pizza',    120, 280),
 (2,  'Paneer Pizza',         'Pizza',    150, 320),
 (3,  'Chicken Pizza',        'Pizza',    180, 380),
 (4,  'BBQ Pizza',            'Pizza',    170, 360),
 (5,  'Veg Burger',           'Burger',    60, 149),
 (6,  'Chicken Burger',       'Burger',    90, 199),
 (7,  'Double Patty Burger',  'Burger',   120, 249),
 (8,  'Classic Fries',        'Sides',     25,  79),
 (9,  'Peri Peri Fries',      'Sides',     30,  99),
 (10, 'Onion Rings',          'Sides',     20,  69),
 (11, 'Coke',                 'Beverage',  15,  60),
 (12, 'Pepsi',                'Beverage',  15,  60),
 (13, 'Mango Lassi',          'Beverage',  30,  89),
 (14, 'Cold Coffee',          'Beverage',  40, 110),
 (15, 'Fresh Lime Soda',      'Beverage',  20,  69),
 (16, 'Chocolate Lava Cake',  'Dessert',   55, 149),
 (17, 'Gulab Jamun',          'Dessert',   25,  79),
 (18, 'Ice Cream Sundae',     'Dessert',   45, 119),
 (19, 'Paneer Tikka',         'Starter',   90, 229),
 (20, 'Chicken Wings',        'Starter',  110, 269),
 (21, 'Veg Spring Rolls',     'Starter',   50, 129),
 (22, 'Garlic Bread',         'Sides',     30,  89),
 (23, 'Cheese Garlic Bread',  'Sides',     40, 109),
 (24, 'Pasta Arrabiata',      'Pasta',    100, 239),
 (25, 'White Sauce Pasta',    'Pasta',    110, 259),
 (26, 'Dal Tadka',            'Indian',    50, 159),
 (27, 'Paneer Butter Masala', 'Indian',   100, 259),
 (28, 'Butter Naan',          'Indian',    20,  49),
 (29, 'Jeera Rice',           'Indian',    40, 129),
 (30, 'Veg Thali',            'Indian',   120, 299)
ON CONFLICT (item_id) DO NOTHING;