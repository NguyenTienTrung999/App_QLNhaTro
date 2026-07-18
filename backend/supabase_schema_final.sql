-- =============================================================================
-- SUPABASE SCHEMA — QUẢN LÝ NHÀ TRỌ (Multi‑tenant, Auth‑native)
-- =============================================================================
-- Yêu cầu: Chạy toàn bộ file này trong Supabase SQL Editor.
-- Xoá sạch schema cũ, tạo lại chuẩn với auth.users làm trung tâm.
-- =============================================================================

-- 0. CẤU HÌNH MỞ RỘNG
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =============================================================================
-- 1. XOÁ BẢNG CŨ (theo thứ tự ngược quan hệ)
-- =============================================================================
DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS expenses       CASCADE;
DROP TABLE IF EXISTS invoices       CASCADE;
DROP TABLE IF EXISTS contracts      CASCADE;
DROP TABLE IF EXISTS tenants        CASCADE;
DROP TABLE IF EXISTS rooms          CASCADE;
DROP TABLE IF EXISTS zones          CASCADE;
DROP TABLE IF EXISTS services       CASCADE;
DROP TABLE IF EXISTS app_profiles   CASCADE;
DROP TABLE IF EXISTS settings       CASCADE;

-- =============================================================================
-- 2. BẢNG HỒ SƠ NGƯỜI DÙNG — thay thế hoàn toàn bảng `accounts`
--    Liên kết trực tiếp với auth.users của Supabase.
--    `role`      : 'admin'  – chủ nhà trọ
--                  'staff'  – nhân viên (được chủ nhà uỷ quyền)
--    `owner_id`  : NULL với admin; với staff thì trỏ tới admin quản lý họ.
-- =============================================================================
CREATE TABLE app_profiles (
    id            UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email         TEXT,
    display_name  TEXT,
    role          TEXT NOT NULL DEFAULT 'admin'
                      CHECK (role IN ('admin', 'staff')),
    target_id     TEXT DEFAULT NULL,
    owner_id      UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_app_profiles_role      ON app_profiles(role);
CREATE INDEX idx_app_profiles_owner_id  ON app_profiles(owner_id);

-- =============================================================================
-- 3. CÁC BẢNG NGHIỆP VỤ — tất cả đều có owner_id ngay từ khi tạo
--    owner_id:  UUID, NOT NULL, REFERENCES auth.users(id) ON DELETE CASCADE
--    id chính : TEXT (JS crypto.randomUUID()) để tương thích code cũ.
-- =============================================================================

-- 3a. zones — Khu vực / Toà nhà
CREATE TABLE zones (
    id            TEXT PRIMARY KEY,
    owner_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name          VARCHAR(255) NOT NULL,
    description   TEXT,
    image_url     TEXT,
    address       VARCHAR(255),
    manager_phone VARCHAR(50),
    status        VARCHAR(50) NOT NULL DEFAULT 'active',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_zones_owner_id ON zones(owner_id);

-- 3b. rooms — Phòng trọ
CREATE TABLE rooms (
    id         TEXT PRIMARY KEY,
    owner_id   UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    zone_id    TEXT,
    name       VARCHAR(255) NOT NULL,
    rent_price DECIMAL(12, 2) NOT NULL DEFAULT 0,
    area       DECIMAL(8, 2) NOT NULL DEFAULT 0,
    status     VARCHAR(50) NOT NULL DEFAULT 'available',
    utilities  JSONB,
    image_url  TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (zone_id) REFERENCES zones(id) ON DELETE SET NULL
);

CREATE INDEX idx_rooms_owner_id ON rooms(owner_id);

-- 3c. tenants — Khách thuê
CREATE TABLE tenants (
    id                TEXT PRIMARY KEY,
    owner_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name         VARCHAR(255) NOT NULL,
    phone             VARCHAR(50),
    id_card           VARCHAR(50),
    id_card_date      DATE,
    id_card_place     VARCHAR(255),
    hometown          VARCHAR(255),
    occupation        VARCHAR(255),
    avatar_url        TEXT,
    gender            VARCHAR(10) DEFAULT 'Nam',
    birth_year        VARCHAR(10),
    permanent_address VARCHAR(255),
    reason            VARCHAR(255) DEFAULT 'Thuê nhà để ở',
    arrival_date      DATE,
    departure_date    DATE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tenants_owner_id ON tenants(owner_id);

-- 3d. contracts — Hợp đồng thuê
CREATE TABLE contracts (
    id               TEXT PRIMARY KEY,
    owner_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    room_id          TEXT,
    tenant_id        TEXT,
    start_date       DATE NOT NULL,
    end_date         DATE,
    deposit          DECIMAL(12, 2) NOT NULL DEFAULT 0,
    status           VARCHAR(50) NOT NULL DEFAULT 'active',
    contract_file_url TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (room_id)   REFERENCES rooms(id)   ON DELETE RESTRICT,
    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT
);

CREATE INDEX idx_contracts_owner_id   ON contracts(owner_id);
CREATE INDEX idx_contracts_room_id    ON contracts(room_id);
CREATE INDEX idx_contracts_tenant_id  ON contracts(tenant_id);

-- 3e. invoices — Hoá đơn hàng tháng
CREATE TABLE invoices (
    id               TEXT PRIMARY KEY,
    owner_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    room_id          TEXT,
    tenant_id        TEXT,
    billing_month    VARCHAR(7) NOT NULL,
    electricity_prev DECIMAL(10, 2) NOT NULL DEFAULT 0,
    electricity_curr DECIMAL(10, 2) NOT NULL DEFAULT 0,
    electricity_price DECIMAL(10, 2) NOT NULL DEFAULT 3500,
    water_prev       DECIMAL(10, 2) NOT NULL DEFAULT 0,
    water_curr       DECIMAL(10, 2) NOT NULL DEFAULT 0,
    water_price      DECIMAL(10, 2) NOT NULL DEFAULT 15000,
    internet_price   DECIMAL(10, 2) NOT NULL DEFAULT 100000,
    cleaning_price   DECIMAL(10, 2) NOT NULL DEFAULT 50000,
    base_rent        DECIMAL(12, 2) NOT NULL DEFAULT 0,
    total_amount     DECIMAL(12, 2) NOT NULL DEFAULT 0,
    amount_paid      DECIMAL(12, 2) NOT NULL DEFAULT 0,
    old_debt         DECIMAL(12, 2) NOT NULL DEFAULT 0,
    payment_date     DATE,
    payment_method   VARCHAR(50),
    status           VARCHAR(50) NOT NULL DEFAULT 'pending',
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (room_id)   REFERENCES rooms(id)   ON DELETE RESTRICT,
    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT
);

CREATE INDEX idx_invoices_owner_id   ON invoices(owner_id);
CREATE INDEX idx_invoices_room_id    ON invoices(room_id);
CREATE INDEX idx_invoices_tenant_id  ON invoices(tenant_id);
CREATE INDEX idx_invoices_month      ON invoices(billing_month);

-- 3f. services — Danh mục dịch vụ
CREATE TABLE services (
    id          TEXT PRIMARY KEY,
    owner_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name        VARCHAR(255) NOT NULL,
    price       DECIMAL(10, 2) NOT NULL DEFAULT 0,
    unit        VARCHAR(50) NOT NULL,
    icon        VARCHAR(50) DEFAULT 'Zap',
    status      VARCHAR(50) NOT NULL DEFAULT 'active',
    description TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_services_owner_id ON services(owner_id);

-- 3g. expenses — Chi phí quản lý
CREATE TABLE expenses (
    id                  TEXT PRIMARY KEY,
    owner_id            UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    type                VARCHAR(50) NOT NULL,
    description         VARCHAR(255) NOT NULL,
    amount              DECIMAL(12, 2) NOT NULL DEFAULT 0,
    room_id             TEXT,
    expense_date        DATE NOT NULL,
    is_auto_recurring   BOOLEAN NOT NULL DEFAULT FALSE,
    last_generated_month VARCHAR(7),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL
);

CREATE INDEX idx_expenses_owner_id ON expenses(owner_id);

-- 3h. notifications — Thông báo (gắn owner_id để mỗi chủ chỉ thấy của mình)
CREATE TABLE notifications (
    id            TEXT PRIMARY KEY,
    owner_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    type          VARCHAR(50) NOT NULL,
    title         VARCHAR(255) NOT NULL,
    message       TEXT NOT NULL,
    timestamp     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    invoice_id    TEXT,
    mutation_info JSONB
);

CREATE INDEX idx_notifications_owner_id ON notifications(owner_id);

-- =============================================================================
-- 4. BẢNG SETTINGS — cấu hình riêng cho từng chủ nhà
-- =============================================================================
CREATE TABLE settings (
    owner_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    data     JSONB NOT NULL DEFAULT '{}'
);

-- 3i. accounts — Bảng tài khoản cho khách thuê (tenant)
CREATE TABLE IF NOT EXISTS accounts (
    id         TEXT PRIMARY KEY,
    username   TEXT NOT NULL UNIQUE,
    password   TEXT NOT NULL,
    role       TEXT NOT NULL DEFAULT 'tenant' CHECK (role IN ('admin', 'staff', 'tenant')),
    target_id  TEXT DEFAULT NULL,
    display_name TEXT,
    owner_id   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 5. ROW LEVEL SECURITY POLICIES (hỗ trợ admin + staff + tenant)
-- =============================================================================

-- Helper: check if current user is staff assigned to a specific zone
CREATE OR REPLACE FUNCTION public.is_staff_for_zone(check_zone_id TEXT, row_owner_id UUID)
RETURNS BOOLEAN
SECURITY DEFINER
LANGUAGE sql
AS $$
  SELECT EXISTS (
    SELECT 1 FROM app_profiles
    WHERE id = auth.uid()
      AND role = 'staff'
      AND owner_id = row_owner_id
      AND target_id = check_zone_id
  ) AND check_zone_id IS NOT NULL;
$$;

-- Helper: check if current user is staff with access to rooms in a given zone
CREATE OR REPLACE FUNCTION public.is_staff_for_room(room_zone_id TEXT, row_owner_id UUID)
RETURNS BOOLEAN
SECURITY DEFINER
LANGUAGE sql
AS $$
  SELECT public.is_staff_for_zone(room_zone_id, row_owner_id);
$$;

-- ----------------------------------------
-- app_profiles — admin: chính họ + staff họ quản lý
-- ----------------------------------------
ALTER TABLE app_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ap_self" ON app_profiles
  FOR ALL USING (id = auth.uid());

CREATE POLICY "ap_admin_manage" ON app_profiles
  FOR ALL USING (
    EXISTS (SELECT 1 FROM app_profiles WHERE id = auth.uid() AND role = 'admin')
    AND owner_id = auth.uid()
  );

-- ----------------------------------------
-- zones
-- ----------------------------------------
ALTER TABLE zones ENABLE ROW LEVEL SECURITY;

CREATE POLICY "zone_admin_all" ON zones
  FOR ALL USING (owner_id = auth.uid());

CREATE POLICY "zone_staff_select" ON zones
  FOR SELECT USING (public.is_staff_for_zone(id, owner_id));

-- ----------------------------------------
-- rooms
-- ----------------------------------------
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;

CREATE POLICY "room_admin_all" ON rooms
  FOR ALL USING (owner_id = auth.uid());

CREATE POLICY "room_staff_select" ON rooms
  FOR SELECT USING (public.is_staff_for_room(zone_id, owner_id));

-- ----------------------------------------
-- tenants  (staff access via active contract → room → zone)
-- ----------------------------------------
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tenant_admin_all" ON tenants
  FOR ALL USING (owner_id = auth.uid());

CREATE POLICY "tenant_staff_select" ON tenants
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM contracts
      JOIN rooms ON contracts.room_id = rooms.id
      WHERE contracts.tenant_id = tenants.id
        AND contracts.status = 'active'
        AND public.is_staff_for_room(rooms.zone_id, rooms.owner_id)
    )
  );

-- ----------------------------------------
-- contracts
-- ----------------------------------------
ALTER TABLE contracts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "contract_admin_all" ON contracts
  FOR ALL USING (owner_id = auth.uid());

CREATE POLICY "contract_staff_select" ON contracts
  FOR SELECT USING (
    public.is_staff_for_room(
      (SELECT zone_id FROM rooms WHERE id = contracts.room_id),
      owner_id
    )
  );

-- ----------------------------------------
-- invoices
-- ----------------------------------------
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "invoice_admin_all" ON invoices
  FOR ALL USING (owner_id = auth.uid());

CREATE POLICY "invoice_staff_select" ON invoices
  FOR SELECT USING (
    public.is_staff_for_room(
      (SELECT zone_id FROM rooms WHERE id = invoices.room_id),
      owner_id
    )
  );

-- ----------------------------------------
-- services
-- ----------------------------------------
ALTER TABLE services ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_admin_all" ON services
  FOR ALL USING (owner_id = auth.uid());

CREATE POLICY "service_staff_select" ON services
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM app_profiles
      WHERE id = auth.uid() AND role = 'staff' AND owner_id = services.owner_id
    )
  );

-- ----------------------------------------
-- expenses
-- ----------------------------------------
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "expense_admin_all" ON expenses
  FOR ALL USING (owner_id = auth.uid());

CREATE POLICY "expense_staff_select" ON expenses
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM app_profiles
      WHERE id = auth.uid() AND role = 'staff' AND owner_id = expenses.owner_id
    )
  );

-- ----------------------------------------
-- notifications
-- ----------------------------------------
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "notif_admin_all" ON notifications
  FOR ALL USING (owner_id = auth.uid());

-- ----------------------------------------
-- settings
-- ----------------------------------------
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "setting_admin_all" ON settings
  FOR ALL USING (owner_id = auth.uid());

-- ----------------------------------------
-- accounts
-- ----------------------------------------
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "account_login_read" ON accounts
  FOR SELECT USING (true);

CREATE POLICY "account_admin_all" ON accounts
  FOR ALL USING (
    (auth.jwt() -> 'user_metadata' ->> 'role') IN ('admin', 'staff')
    AND owner_id = auth.uid()
  );

-- =============================================================================
-- 6. HÀM TẠO PROFILE TỰ ĐỘNG KHI CÓ NGƯỜI DÙNG MỚI ĐĂNG KÝ
-- =============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
SECURITY DEFINER SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
    INSERT INTO public.app_profiles (id, email, display_name, role, target_id, owner_id)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(NEW.email, '@', 1)),
        COALESCE(NEW.raw_user_meta_data ->> 'role', 'admin'),
        NEW.raw_user_meta_data ->> 'targetId',
        NULL
    );
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- =============================================================================
-- 7. HÀM CẬP NHẬT updated_at TỰ ĐỘNG
-- =============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_app_profiles_updated_at ON public.app_profiles;
CREATE TRIGGER trg_app_profiles_updated_at
    BEFORE UPDATE ON public.app_profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
