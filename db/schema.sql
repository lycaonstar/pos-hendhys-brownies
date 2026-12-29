-- Skema Basis Data PostgreSQL Lengkap — POS Hendhy's Brownies
-- Siap dijalankan 1x (idempoten) di Supabase SQL Editor (Paket Free Rp 0, Tanpa Kartu Kredit).
-- Menggunakan ekstensi pgcrypto untuk pembangkitan UUID otomatis & hashing PIN bcrypt.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. Pengguna & Autentikasi PIN
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug_id VARCHAR(60) UNIQUE,
  full_name VARCHAR(100) NOT NULL,
  display_title VARCHAR(60) NOT NULL,
  initials VARCHAR(8),
  role VARCHAR(20) NOT NULL CHECK (role IN ('cashier', 'supervisor')),
  pin_hash TEXT NOT NULL,
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  locked_until TIMESTAMPTZ,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Pastikan kolom baru tersedia bila tabel sudah pernah dibuat sebelumnya
ALTER TABLE users ADD COLUMN IF NOT EXISTS slug_id VARCHAR(60);
ALTER TABLE users ADD COLUMN IF NOT EXISTS initials VARCHAR(8);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_slug_id ON users (slug_id) WHERE slug_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_role_active ON users (role, is_active);

-- Seed 3 akun awal (PIN default: Rina 111111, Budi 222222, Hendhy 999999)
INSERT INTO users (slug_id, full_name, display_title, initials, role, pin_hash, avatar_url)
VALUES
  ('rina-kasir-1', 'Rina', 'Kasir 1', 'RK', 'cashier', crypt('111111', gen_salt('bf')), '/assets/avatar-rina.jpg'),
  ('budi-kasir-2', 'Budi', 'Kasir 2', 'BK', 'cashier', crypt('222222', gen_salt('bf')), NULL),
  ('hendhy-spv-1', 'Hendhy', 'Supervisor', 'HS', 'supervisor', crypt('999999', gen_salt('bf')), '/assets/avatar-hendhy.jpg')
ON CONFLICT (slug_id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 2. Shift Kasir
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  shift_label VARCHAR(30) NOT NULL CHECK (shift_label IN ('Shift Pagi', 'Shift Sore', 'Shift Malam')),
  outlet_name VARCHAR(100) NOT NULL DEFAULT 'Outlet Utama',
  status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  opening_cash NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (opening_cash >= 0),
  closing_cash_expected NUMERIC(14, 2),
  closing_cash_actual NUMERIC(14, 2),
  cash_difference NUMERIC(14, 2),
  notes TEXT,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  closed_by UUID REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_shifts_user_status ON shifts (user_id, status);
CREATE INDEX IF NOT EXISTS idx_shifts_opened_at ON shifts (opened_at DESC);

-- ---------------------------------------------------------------------------
-- 3. Kategori & Produk
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(80) NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  sku VARCHAR(50) UNIQUE,
  name VARCHAR(120) NOT NULL,
  description TEXT,
  base_price NUMERIC(14, 2) NOT NULL CHECK (base_price >= 0),
  image_url TEXT,
  variants_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  toppings_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  track_stock BOOLEAN NOT NULL DEFAULT TRUE,
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_category_active ON products (category_id, is_active);

-- ---------------------------------------------------------------------------
-- 4. Batch Stok & Kedaluwarsa (FEFO)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS stock_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  batch_code VARCHAR(60) NOT NULL,
  received_qty INTEGER NOT NULL CHECK (received_qty > 0),
  remaining_qty INTEGER NOT NULL CHECK (remaining_qty >= 0 AND remaining_qty <= received_qty),
  unit_cost NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at DATE NOT NULL,
  received_by UUID REFERENCES users(id),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, batch_code)
);

-- Indeks parsial untuk query FEFO cepat (First Expired, First Out)
CREATE INDEX IF NOT EXISTS idx_stock_batches_fefo
  ON stock_batches (product_id, expires_at ASC)
  WHERE remaining_qty > 0;

-- ---------------------------------------------------------------------------
-- 5. Pesanan & Item Pesanan
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number VARCHAR(40) NOT NULL UNIQUE,
  shift_id UUID REFERENCES shifts(id),
  cashier_id UUID NOT NULL REFERENCES users(id),
  customer_name VARCHAR(100),
  order_type VARCHAR(20) NOT NULL DEFAULT 'takeaway' CHECK (order_type IN ('dine_in', 'takeaway', 'delivery')),
  status VARCHAR(25) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'held', 'sent_to_kitchen', 'paid', 'voided')),
  subtotal NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  payment_method VARCHAR(20) CHECK (payment_method IN ('cash', 'qris_static', 'edc')),
  amount_paid NUMERIC(14, 2) CHECK (amount_paid >= 0),
  change_amount NUMERIC(14, 2) CHECK (change_amount >= 0),
  notes TEXT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_shift_id ON orders (shift_id);

CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id),
  stock_batch_id UUID REFERENCES stock_batches(id),
  product_name_snapshot VARCHAR(120) NOT NULL,
  variant_name VARCHAR(80),
  toppings_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(14, 2) NOT NULL CHECK (unit_price >= 0),
  line_total NUMERIC(14, 2) NOT NULL CHECK (line_total >= 0),
  -- Menyimpan daftar alokasi multi-batch [{ batch_id, qty }] untuk rollback FEFO akurat
  batch_allocations JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items (order_id);

-- ---------------------------------------------------------------------------
-- 6. Audit Log Pembatalan / Void (Wajib Otorisasi Supervisor)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_void_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id),
  requested_by UUID NOT NULL REFERENCES users(id),
  authorized_by_supervisor UUID NOT NULL REFERENCES users(id),
  previous_status VARCHAR(25) NOT NULL CHECK (previous_status IN ('held', 'sent_to_kitchen', 'paid')),
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) > 0),
  stock_rolled_back BOOLEAN NOT NULL DEFAULT TRUE,
  rollback_details JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_void_logs_order_id ON order_void_logs (order_id);
CREATE INDEX IF NOT EXISTS idx_order_void_logs_created_at ON order_void_logs (created_at DESC);

-- ---------------------------------------------------------------------------
-- 7. Pengaturan Toko & Printer Thermal
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS store_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_name VARCHAR(120) NOT NULL DEFAULT 'Hendhy''s Brownies',
  outlet_name VARCHAR(100) NOT NULL DEFAULT 'Outlet Utama',
  store_address TEXT,
  store_phone VARCHAR(40),
  receipt_footer TEXT DEFAULT 'Terima kasih telah berbelanja di Hendhy''s Brownies!',
  thermal_paper_width VARCHAR(10) NOT NULL DEFAULT '80mm' CHECK (thermal_paper_width IN ('58mm', '80mm')),
  qris_static_image_url TEXT,
  tax_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (tax_percentage >= 0 AND tax_percentage <= 100),
  pin_max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (pin_max_attempts >= 1),
  pin_lockout_seconds INTEGER NOT NULL DEFAULT 30 CHECK (pin_lockout_seconds >= 10),
  supervisor_autolock_seconds INTEGER NOT NULL DEFAULT 300 CHECK (supervisor_autolock_seconds >= 60),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 8. Bahan Baku & Mutasi Menu Kafe
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ingredients (
  id VARCHAR(80) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  ingredient_group VARCHAR(60) NOT NULL,
  unit VARCHAR(20) NOT NULL,
  stock NUMERIC(14, 3) NOT NULL DEFAULT 0,
  min_stock NUMERIC(14, 3) NOT NULL DEFAULT 0,
  expired_at DATE,
  unit_cost NUMERIC(14, 2) DEFAULT 0,
  last_restocked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ingredient_mutations (
  id VARCHAR(80) PRIMARY KEY,
  ingredient_id VARCHAR(80) REFERENCES ingredients(id) ON DELETE CASCADE,
  mutation_type VARCHAR(20) NOT NULL CHECK (mutation_type IN ('in', 'usage', 'waste')),
  qty NUMERIC(14, 3) NOT NULL,
  note TEXT,
  actor_name VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ingredient_mutations_ingredient_id ON ingredient_mutations (ingredient_id);
CREATE INDEX IF NOT EXISTS idx_ingredient_mutations_created_at ON ingredient_mutations (created_at DESC);

-- ---------------------------------------------------------------------------
-- 9. Permintaan Otorisasi Supervisor Real-Time
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS approval_requests (
  id VARCHAR(80) PRIMARY KEY,
  request_type VARCHAR(20) NOT NULL CHECK (request_type IN ('void', 'discount')),
  status VARCHAR(20) NOT NULL,
  order_id VARCHAR(80),
  order_label VARCHAR(60) NOT NULL,
  order_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  requested_discount NUMERIC(14, 2),
  reason TEXT,
  cashier_name VARCHAR(100) NOT NULL,
  resolved_by VARCHAR(100),
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  resolved_at BIGINT
);

CREATE INDEX IF NOT EXISTS idx_approval_requests_status_created ON approval_requests (status, created_at DESC);

-- ---------------------------------------------------------------------------
-- 10. Rekap Penjualan Harian Permanen (Anti-Penuh Seumur Hidup)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS daily_sales_summaries (
  summary_date DATE PRIMARY KEY,
  paid_orders_count INTEGER NOT NULL DEFAULT 0,
  voided_orders_count INTEGER NOT NULL DEFAULT 0,
  items_sold_count INTEGER NOT NULL DEFAULT 0,
  gross_sales NUMERIC(14, 2) NOT NULL DEFAULT 0,
  discount_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  tax_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  net_sales NUMERIC(14, 2) NOT NULL DEFAULT 0,
  cash_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  qris_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  edc_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 11. Sinkronisasi Koleksi Multi-Perangkat & Log Keep-Alive 24/7
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pos_sync_collections (
  collection_key VARCHAR(80) PRIMARY KEY,
  payload JSONB NOT NULL DEFAULT '[]'::jsonb,
  record_count INTEGER NOT NULL DEFAULT 0,
  byte_size INTEGER NOT NULL DEFAULT 0,
  device_id VARCHAR(80),
  updated_by VARCHAR(100),
  version BIGINT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pos_sync_collections_updated_at ON pos_sync_collections (updated_at);

CREATE TABLE IF NOT EXISTS pos_keepalive_log (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  last_ping_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ping_count BIGINT NOT NULL DEFAULT 1
);

INSERT INTO pos_keepalive_log (id, last_ping_at, ping_count)
VALUES (1, NOW(), 1)
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 12. Row Level Security (Blokir Akses Publik Anon; API Server Pakai service_role)
-- ---------------------------------------------------------------------------
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_void_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingredient_mutations ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_sales_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE pos_sync_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE pos_keepalive_log ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 13. Fungsi RPC Server-Side (Autentikasi PIN, Daftar Pengguna, & Keep-Alive)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION pos_list_users_by_role(p_role TEXT)
RETURNS JSONB
LANGUAGE sql
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', COALESCE(u.slug_id, u.id::text),
        'name', u.full_name,
        'title', u.display_title,
        'displayLabel', u.full_name || ' — ' || u.display_title,
        'role', u.role,
        'avatarUrl', u.avatar_url,
        'initials', COALESCE(u.initials, upper(left(u.full_name, 2)))
      )
      ORDER BY u.created_at ASC
    ),
    '[]'::jsonb
  )
  FROM users u
  WHERE u.is_active = TRUE
    AND u.role = p_role;
$$;

CREATE OR REPLACE FUNCTION pos_login_with_pin(
  p_user_id TEXT,
  p_role TEXT,
  p_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, extensions
AS $$
DECLARE
  v_user users%ROWTYPE;
  v_now TIMESTAMPTZ := NOW();
  v_next_attempts INTEGER;
  v_locked_until TIMESTAMPTZ;
  v_retry_after INTEGER;
  v_max_attempts CONSTANT INTEGER := 5;
  v_lock_seconds CONSTANT INTEGER := 30;
BEGIN
  SELECT * INTO v_user
  FROM users
  WHERE is_active = TRUE
    AND role = p_role
    AND (slug_id = p_user_id OR id::text = p_user_id)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'INVALID_PIN',
      'message', 'Pengguna tidak ditemukan atau tidak aktif.',
      'failedAttempts', 0,
      'remainingAttempts', v_max_attempts
    );
  END IF;

  IF v_user.locked_until IS NOT NULL AND v_user.locked_until > v_now THEN
    v_retry_after := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_user.locked_until - v_now)))::int);
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'ACCOUNT_LOCKED',
      'message', format('Akun terkunci sementara. Coba lagi dalam %s detik.', v_retry_after),
      'lockedUntilMs', FLOOR(EXTRACT(EPOCH FROM v_user.locked_until) * 1000)::bigint,
      'retryAfterSec', v_retry_after
    );
  END IF;

  IF v_user.pin_hash = crypt(p_pin, v_user.pin_hash) THEN
    UPDATE users
    SET failed_attempts = 0,
        locked_until = NULL,
        last_login_at = v_now,
        updated_at = v_now
    WHERE id = v_user.id;

    RETURN jsonb_build_object(
      'ok', TRUE,
      'user', jsonb_build_object(
        'id', COALESCE(v_user.slug_id, v_user.id::text),
        'name', v_user.full_name,
        'title', v_user.display_title,
        'displayLabel', v_user.full_name || ' — ' || v_user.display_title,
        'role', v_user.role,
        'avatarUrl', v_user.avatar_url,
        'initials', COALESCE(v_user.initials, upper(left(v_user.full_name, 2)))
      )
    );
  END IF;

  IF v_user.locked_until IS NOT NULL AND v_user.locked_until <= v_now THEN
    v_next_attempts := 1;
  ELSE
    v_next_attempts := v_user.failed_attempts + 1;
  END IF;

  IF v_next_attempts >= v_max_attempts THEN
    v_locked_until := v_now + make_interval(secs => v_lock_seconds);
    UPDATE users
    SET failed_attempts = v_next_attempts,
        locked_until = v_locked_until,
        updated_at = v_now
    WHERE id = v_user.id;

    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'ACCOUNT_LOCKED',
      'message', format('Terlalu banyak percobaan salah. Coba lagi dalam %s detik.', v_lock_seconds),
      'lockedUntilMs', FLOOR(EXTRACT(EPOCH FROM v_locked_until) * 1000)::bigint,
      'retryAfterSec', v_lock_seconds
    );
  END IF;

  UPDATE users
  SET failed_attempts = v_next_attempts,
      locked_until = NULL,
      updated_at = v_now
  WHERE id = v_user.id;

  RETURN jsonb_build_object(
    'ok', FALSE,
    'code', 'INVALID_PIN',
    'message', format('PIN salah. Sisa %s percobaan.', v_max_attempts - v_next_attempts),
    'failedAttempts', v_next_attempts,
    'remainingAttempts', v_max_attempts - v_next_attempts
  );
END;
$$;

CREATE OR REPLACE FUNCTION pos_keepalive_ping()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, extensions
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_ping_count BIGINT;
  v_db_bytes BIGINT;
BEGIN
  INSERT INTO pos_keepalive_log (id, last_ping_at, ping_count)
  VALUES (1, v_now, 1)
  ON CONFLICT (id) DO UPDATE
    SET last_ping_at = EXCLUDED.last_ping_at,
        ping_count = pos_keepalive_log.ping_count + 1
  RETURNING ping_count INTO v_ping_count;

  SELECT pg_database_size(current_database()) INTO v_db_bytes;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'dbBytes', v_db_bytes,
    'pingCount', v_ping_count,
    'timestamp', v_now
  );
END;
$$;

-- Cabut izin eksekusi RPC dari role publik (hanya boleh dipanggil via server Cloudflare service_role)
REVOKE ALL ON FUNCTION pos_list_users_by_role(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION pos_login_with_pin(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION pos_keepalive_ping() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION pos_list_users_by_role(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION pos_login_with_pin(TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION pos_keepalive_ping() TO service_role;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
