-- Run this SQL in Supabase Dashboard SQL Editor
-- Adds owner_id to rooms, tenants, contracts, invoices for multi-tenant isolation

-- rooms: derive owner_id from parent zone
ALTER TABLE rooms ADD COLUMN owner_id TEXT NULL;
UPDATE rooms r
SET owner_id = z.owner_id
FROM zones z
WHERE z.id = r.zone_id;

-- tenants: derive owner_id from their contract's room's zone
ALTER TABLE tenants ADD COLUMN owner_id TEXT NULL;
UPDATE tenants t
SET owner_id = z.owner_id
FROM contracts c
JOIN rooms r ON r.id = c.room_id
JOIN zones z ON z.id = r.zone_id
WHERE c.tenant_id = t.id;

-- tenants without contracts: default to admin-uuid-fixed
UPDATE tenants SET owner_id = 'admin-uuid-fixed' WHERE owner_id IS NULL;

-- contracts: derive owner_id from room's zone
ALTER TABLE contracts ADD COLUMN owner_id TEXT NULL;
UPDATE contracts c
SET owner_id = z.owner_id
FROM rooms r
JOIN zones z ON z.id = r.zone_id
WHERE r.id = c.room_id;

-- invoices: derive owner_id from room's zone
ALTER TABLE invoices ADD COLUMN owner_id TEXT NULL;
UPDATE invoices i
SET owner_id = z.owner_id
FROM rooms r
JOIN zones z ON z.id = r.zone_id
WHERE r.id = i.room_id;

-- Set NOT NULL after backfill
ALTER TABLE rooms ALTER COLUMN owner_id SET NOT NULL;
ALTER TABLE tenants ALTER COLUMN owner_id SET NOT NULL;
ALTER TABLE contracts ALTER COLUMN owner_id SET NOT NULL;
ALTER TABLE invoices ALTER COLUMN owner_id SET NOT NULL;
