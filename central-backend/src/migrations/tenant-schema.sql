-- =============================================
-- SQL Migration cho Tenant Supabase Project
-- Tự động chạy khi tạo tenant mới
-- =============================================

-- Bật extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ===== BẢNG: zones (Khu vực) =====
CREATE TABLE IF NOT EXISTS zones (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT DEFAULT '',
  image_url TEXT,
  address TEXT,
  manager_phone VARCHAR(20),
  status VARCHAR(20) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'maintenance')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===== BẢNG: rooms (Phòng trọ) =====
CREATE TABLE IF NOT EXISTS rooms (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL,
  zone_id UUID NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  rent_price NUMERIC(12, 0) NOT NULL DEFAULT 0,
  area NUMERIC(8, 2),
  status VARCHAR(20) NOT NULL DEFAULT 'vacant'
    CHECK (status IN ('vacant', 'occupied', 'maintenance')),
  utilities TEXT[] DEFAULT '{}',
  image_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===== BẢNG: tenants (Khách thuê) =====
CREATE TABLE IF NOT EXISTS tenants (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  phone VARCHAR(20),
  id_card VARCHAR(20) UNIQUE,
  id_card_date DATE,
  id_card_place TEXT,
  hometown TEXT,
  occupation VARCHAR(100),
  avatar_url TEXT,
  gender VARCHAR(10),
  birth_year VARCHAR(10),
  permanent_address TEXT,
  reason TEXT,
  arrival_date DATE,
  departure_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===== BẢNG: contracts (Hợp đồng) =====
CREATE TABLE IF NOT EXISTS contracts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL,
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  deposit NUMERIC(12, 0) DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'expired', 'terminated')),
  contract_file_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===== BẢNG: invoices (Hóa đơn) =====
CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL,
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  billing_month VARCHAR(7) NOT NULL,
  electricity_prev NUMERIC(10, 2) DEFAULT 0,
  electricity_curr NUMERIC(10, 2) DEFAULT 0,
  electricity_price NUMERIC(10, 2) DEFAULT 0,
  water_prev NUMERIC(10, 2) DEFAULT 0,
  water_curr NUMERIC(10, 2) DEFAULT 0,
  water_price NUMERIC(10, 2) DEFAULT 0,
  internet_price NUMERIC(10, 2) DEFAULT 0,
  cleaning_price NUMERIC(10, 2) DEFAULT 0,
  base_rent NUMERIC(12, 0) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12, 0) NOT NULL DEFAULT 0,
  amount_paid NUMERIC(12, 0) DEFAULT 0,
  old_debt NUMERIC(12, 0) DEFAULT 0,
  payment_date DATE,
  payment_method VARCHAR(20)
    CHECK (payment_method IN ('cash', 'transfer', 'momo', 'banking')),
  status VARCHAR(20) NOT NULL DEFAULT 'unpaid'
    CHECK (status IN ('unpaid', 'partial', 'paid', 'overdue')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===== BẢNG: services (Dịch vụ) =====
CREATE TABLE IF NOT EXISTS services (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL,
  name VARCHAR(255) NOT NULL,
  price NUMERIC(12, 0) NOT NULL DEFAULT 0,
  unit VARCHAR(50),
  is_required BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===== BẢNG: expenses (Chi phí phát sinh) =====
CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL,
  type VARCHAR(20) NOT NULL
    CHECK (type IN ('one_off', 'monthly', 'yearly')),
  description TEXT NOT NULL,
  amount NUMERIC(12, 0) NOT NULL,
  room_id UUID REFERENCES rooms(id) ON DELETE SET NULL,
  expense_date DATE NOT NULL,
  is_auto_recurring BOOLEAN DEFAULT false,
  last_generated_month VARCHAR(7),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===== BẢNG: notifications (Thông báo) =====
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL,
  title TEXT NOT NULL,
  content TEXT,
  type VARCHAR(20) DEFAULT 'system'
    CHECK (type IN ('system', 'payment', 'contract', 'maintenance')),
  is_read BOOLEAN DEFAULT false,
  target_tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===== BẢNG: accounts (Tài khoản đăng nhập) =====
CREATE TABLE IF NOT EXISTS accounts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL,
  username VARCHAR(255) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'admin'
    CHECK (role IN ('admin', 'staff', 'tenant')),
  target_id UUID,
  display_name VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===== BẢNG: settings (Cài đặt hệ thống) =====
CREATE TABLE IF NOT EXISTS settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL UNIQUE,
  data JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===== RLS POLICIES =====
-- Bật RLS trên tất cả bảng
ALTER TABLE zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;

-- Policy: Chỉ xem/sửa/xóa dữ liệu thuộc về mình
CREATE POLICY "owner_access" ON zones
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "owner_access" ON rooms
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "owner_access" ON tenants
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "owner_access" ON contracts
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "owner_access" ON invoices
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "owner_access" ON services
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "owner_access" ON expenses
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "owner_access" ON notifications
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "owner_access" ON accounts
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "owner_access" ON settings
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- ===== INDEXES =====
CREATE INDEX IF NOT EXISTS idx_rooms_zone_id ON rooms(zone_id);
CREATE INDEX IF NOT EXISTS idx_rooms_status ON rooms(status);
CREATE INDEX IF NOT EXISTS idx_tenants_id_card ON tenants(id_card);
CREATE INDEX IF NOT EXISTS idx_contracts_room_id ON contracts(room_id);
CREATE INDEX IF NOT EXISTS idx_contracts_tenant_id ON contracts(tenant_id);
CREATE INDEX IF NOT EXISTS idx_contracts_status ON contracts(status);
CREATE INDEX IF NOT EXISTS idx_invoices_room_id ON invoices(room_id);
CREATE INDEX IF NOT EXISTS idx_invoices_billing_month ON invoices(billing_month);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_expenses_room_id ON expenses(room_id);
CREATE INDEX IF NOT EXISTS idx_notifications_target ON notifications(target_tenant_id);
CREATE INDEX IF NOT EXISTS idx_accounts_username ON accounts(username);
