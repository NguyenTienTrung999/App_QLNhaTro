-- =============================================================================
-- RLS for Tenant Self-Access
-- Cho phép tenant đọc dữ liệu của chính họ qua auth.uid()
-- =============================================================================

-- 1. Add user_id column to tenants table
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- 2. RLS: tenant tự đọc thông tin của mình
DROP POLICY IF EXISTS "tenant_self_select" ON tenants;
CREATE POLICY "tenant_self_select" ON tenants
  FOR SELECT USING (
    id::uuid = auth.uid() OR user_id = auth.uid()
  );

-- 3. RLS: tenant tự đọc contract của mình
DROP POLICY IF EXISTS "contract_self_select" ON contracts;
CREATE POLICY "contract_self_select" ON contracts
  FOR SELECT USING (
    tenant_id IN (
      SELECT id FROM tenants WHERE id::uuid = auth.uid() OR user_id = auth.uid()
    )
  );

-- 4. RLS: tenant tự đọc invoice của mình
DROP POLICY IF EXISTS "invoice_self_select" ON invoices;
CREATE POLICY "invoice_self_select" ON invoices
  FOR SELECT USING (
    tenant_id IN (
      SELECT id FROM tenants WHERE id::uuid = auth.uid() OR user_id = auth.uid()
    )
  );

-- 5. RLS: tenant đọc phòng của mình (qua contract active)
DROP POLICY IF EXISTS "room_self_select" ON rooms;
CREATE POLICY "room_self_select" ON rooms
  FOR SELECT USING (
    id IN (
      SELECT room_id FROM contracts
      WHERE status = 'active'
        AND tenant_id IN (
          SELECT id FROM tenants WHERE id::uuid = auth.uid() OR user_id = auth.uid()
        )
    )
  );

-- 6. RLS: tenant đọc notifications liên quan đến mình
DROP POLICY IF EXISTS "notif_self_select" ON notifications;
CREATE POLICY "notif_self_select" ON notifications
  FOR SELECT USING (
    target_tenant_id IN (
      SELECT id FROM tenants WHERE id::uuid = auth.uid() OR user_id = auth.uid()
    )
    OR
    invoice_id IN (
      SELECT id::text FROM invoices WHERE tenant_id IN (
        SELECT id FROM tenants WHERE id::uuid = auth.uid() OR user_id = auth.uid()
      )
    )
  );

-- 7. Enable RLS on all tables (if not already)
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
