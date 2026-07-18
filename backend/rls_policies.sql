-- =============================================================================
-- RLS POLICIES — Chạy file này nếu bạn đã có schema cũ (DISABLE RLS)
-- Thay thế DISABLE RLS bằng ENABLE RLS + policies đầy đủ
-- =============================================================================

-- 0. Migration: thêm cột target_id vào app_profiles (nếu chưa có)
ALTER TABLE app_profiles ADD COLUMN IF NOT EXISTS target_id TEXT;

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

-- Helper: check if current user is staff for a room's zone
CREATE OR REPLACE FUNCTION public.is_staff_for_room(room_zone_id TEXT, row_owner_id UUID)
RETURNS BOOLEAN
SECURITY DEFINER
LANGUAGE sql
AS $$
  SELECT public.is_staff_for_zone(room_zone_id, row_owner_id);
$$;

-- Create accounts table for tenant login (if not already exists)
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

-- ENABLE RLS + drop old policies first (idempotent)
DO $$ BEGIN
  EXECUTE 'ALTER TABLE app_profiles  ENABLE ROW LEVEL SECURITY';
  EXECUTE 'ALTER TABLE accounts      ENABLE ROW LEVEL SECURITY';
  EXECUTE 'ALTER TABLE zones         ENABLE ROW LEVEL SECURITY';
  EXECUTE 'ALTER TABLE rooms         ENABLE ROW LEVEL SECURITY';
  EXECUTE 'ALTER TABLE tenants       ENABLE ROW LEVEL SECURITY';
  EXECUTE 'ALTER TABLE contracts     ENABLE ROW LEVEL SECURITY';
  EXECUTE 'ALTER TABLE invoices      ENABLE ROW LEVEL SECURITY';
  EXECUTE 'ALTER TABLE services      ENABLE ROW LEVEL SECURITY';
  EXECUTE 'ALTER TABLE expenses      ENABLE ROW LEVEL SECURITY';
  EXECUTE 'ALTER TABLE notifications ENABLE ROW LEVEL SECURITY';
  EXECUTE 'ALTER TABLE settings      ENABLE ROW LEVEL SECURITY';
END $$;

-- Drop existing policies to allow re-run
DROP POLICY IF EXISTS "ap_self" ON app_profiles;
DROP POLICY IF EXISTS "ap_admin_manage" ON app_profiles;
DROP POLICY IF EXISTS "account_login_read" ON accounts;
DROP POLICY IF EXISTS "account_admin_all" ON accounts;
DROP POLICY IF EXISTS "zone_admin_all" ON zones;
DROP POLICY IF EXISTS "zone_staff_select" ON zones;
DROP POLICY IF EXISTS "room_admin_all" ON rooms;
DROP POLICY IF EXISTS "room_staff_select" ON rooms;
DROP POLICY IF EXISTS "tenant_admin_all" ON tenants;
DROP POLICY IF EXISTS "tenant_staff_select" ON tenants;
DROP POLICY IF EXISTS "contract_admin_all" ON contracts;
DROP POLICY IF EXISTS "contract_staff_select" ON contracts;
DROP POLICY IF EXISTS "invoice_admin_all" ON invoices;
DROP POLICY IF EXISTS "invoice_staff_select" ON invoices;
DROP POLICY IF EXISTS "service_admin_all" ON services;
DROP POLICY IF EXISTS "service_staff_select" ON services;
DROP POLICY IF EXISTS "expense_admin_all" ON expenses;
DROP POLICY IF EXISTS "expense_staff_select" ON expenses;
DROP POLICY IF EXISTS "notif_admin_all" ON notifications;
DROP POLICY IF EXISTS "setting_admin_all" ON settings;

-- app_profiles
CREATE POLICY "ap_self" ON app_profiles
  FOR ALL USING (id = auth.uid());
CREATE POLICY "ap_admin_manage" ON app_profiles
  FOR ALL USING (
    (auth.jwt() -> 'user_metadata' ->> 'role') = 'admin'
    AND owner_id = auth.uid()
  );

-- zones
CREATE POLICY "zone_admin_all" ON zones FOR ALL USING (owner_id = auth.uid());
CREATE POLICY "zone_staff_select" ON zones FOR SELECT USING (public.is_staff_for_zone(id, owner_id));

-- rooms
CREATE POLICY "room_admin_all" ON rooms FOR ALL USING (owner_id = auth.uid());
CREATE POLICY "room_staff_select" ON rooms FOR SELECT USING (public.is_staff_for_room(zone_id, owner_id));

-- tenants
CREATE POLICY "tenant_admin_all" ON tenants FOR ALL USING (owner_id = auth.uid());
CREATE POLICY "tenant_staff_select" ON tenants FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM contracts
    JOIN rooms ON contracts.room_id = rooms.id
    WHERE contracts.tenant_id = tenants.id
      AND contracts.status = 'active'
      AND public.is_staff_for_room(rooms.zone_id, rooms.owner_id)
  )
);

-- contracts
CREATE POLICY "contract_admin_all" ON contracts FOR ALL USING (owner_id = auth.uid());
CREATE POLICY "contract_staff_select" ON contracts FOR SELECT USING (
  public.is_staff_for_room((SELECT zone_id FROM rooms WHERE id = contracts.room_id), owner_id)
);

-- invoices
CREATE POLICY "invoice_admin_all" ON invoices FOR ALL USING (owner_id = auth.uid());
CREATE POLICY "invoice_staff_select" ON invoices FOR SELECT USING (
  public.is_staff_for_room((SELECT zone_id FROM rooms WHERE id = invoices.room_id), owner_id)
);

-- services
CREATE POLICY "service_admin_all" ON services FOR ALL USING (owner_id = auth.uid());
CREATE POLICY "service_staff_select" ON services FOR SELECT USING (
  EXISTS (SELECT 1 FROM app_profiles WHERE id = auth.uid() AND role = 'staff' AND owner_id = services.owner_id)
);

-- expenses
CREATE POLICY "expense_admin_all" ON expenses FOR ALL USING (owner_id = auth.uid());
CREATE POLICY "expense_staff_select" ON expenses FOR SELECT USING (
  EXISTS (SELECT 1 FROM app_profiles WHERE id = auth.uid() AND role = 'staff' AND owner_id = expenses.owner_id)
);

-- notifications
CREATE POLICY "notif_admin_all" ON notifications FOR ALL USING (owner_id = auth.uid());

-- settings
CREATE POLICY "setting_admin_all" ON settings FOR ALL USING (owner_id = auth.uid());

-- accounts (tenant login table)
CREATE POLICY "account_login_read" ON accounts FOR SELECT USING (true);
CREATE POLICY "account_admin_all" ON accounts FOR ALL USING (
    (auth.jwt() -> 'user_metadata' ->> 'role') IN ('admin', 'staff')
    AND owner_id = auth.uid()
);
