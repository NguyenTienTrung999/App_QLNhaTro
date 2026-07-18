/**
 * Tenant Provisioner
 * 
 * Orchestrates the full tenant onboarding flow:
 * 1. Create Supabase project
 * 2. Wait for project readiness
 * 3. Get API keys
 * 4. Run SQL migrations
 * 5. Update central database
 */

import fs from 'fs';
import path from 'path';
import * as supabaseMgmt from './supabase-management';
import { query } from '../db/connection';
import { TenantCreateInput } from '../types';

interface ProvisionResult {
  success: boolean;
  tenantId?: string;
  projectRef?: string;
  apiUrl?: string;
  anonKey?: string;
  error?: string;
  step?: string;
}

export async function provisionTenant(
  input: TenantCreateInput
): Promise<ProvisionResult> {
  const { tenant_name, email, subdomain } = input;
  const projectSlug = `nhatro-${subdomain}`.toLowerCase().replace(/[^a-z0-9-]/g, '-');

  try {
    // ===== Bước 0: Tạo record tenant với status = pending =====
    console.log(`[Provision] Tạo tenant record: ${tenant_name}`);
    const tenantResult = await query(
      `INSERT INTO tenants (tenant_name, email, subdomain, status, provisioning_status)
       VALUES ($1, $2, $3, 'active', 'creating_project')
       RETURNING id`,
      [tenant_name, email, subdomain]
    );
    const tenantId = tenantResult.rows[0].id;

    // ===== Bước 1: Tạo Supabase Project =====
    console.log(`[Provision] Bắt đầu tạo Supabase project: ${projectSlug}`);
    await updateProvisioningStatus(tenantId, 'creating_project');

    const project = await supabaseMgmt.createProject({
      name: projectSlug,
      organization_id: process.env.SUPABASE_ORGANIZATION_ID!,
      db_pass: process.env.TENANT_DB_PASSWORD!,
      region: process.env.SUPABASE_REGION || 'ap-southeast-1',
    });

    const projectRef = (project as any)?.ref;
    if (!projectRef) {
      throw new Error('Supabase không trả về project ref');
    }
    console.log(`[Provision] ✅ Project created: ${projectRef}`);

    await query(
      `UPDATE tenants SET supabase_project_ref = $1, provisioning_status = 'project_ready' WHERE id = $2`,
      [projectRef, tenantId]
    );

    // ===== Bước 1b: Chờ project hoạt động (polling) =====
    console.log(`[Provision] Chờ project ready...`);
    await waitForProjectReady(projectRef);

    // ===== Bước 2: Lấy API keys =====
    await updateProvisioningStatus(tenantId, 'project_ready');
    console.log(`[Provision] Lấy API keys...`);

    const keys = await supabaseMgmt.getProjectApiKeys(projectRef);
    const apiUrl = keys.api_url;
    const anonKey = keys.anon_key;

    if (!apiUrl || !anonKey) {
      throw new Error(`Không lấy được API keys cho project ${projectRef}`);
    }

    await query(
      `UPDATE tenants
       SET supabase_api_url = $1, supabase_anon_key = $2, provisioning_status = 'running_migrations'
       WHERE id = $3`,
      [apiUrl, anonKey, tenantId]
    );

    // ===== Bước 3: Chạy SQL Migration =====
    await updateProvisioningStatus(tenantId, 'running_migrations');
    console.log(`[Provision] Chạy SQL migrations...`);

    const migrationSql = fs.readFileSync(
      path.join(__dirname, '../migrations/tenant-schema.sql'),
      'utf-8'
    );

    // Chia nhỏ migration để tránh timeout
    const statements = splitSqlStatements(migrationSql);
    for (const stmt of statements) {
      if (stmt.trim().length < 5) continue;
      try {
        await supabaseMgmt.executeSqlViaMgmtApi(projectRef, stmt);
      } catch (err: any) {
        console.warn(`[Provision] SQL warning (non-fatal): ${err.message}`);
      }
    }

    // ===== Bước 4: Hoàn tất =====
    await updateProvisioningStatus(tenantId, 'active');
    await query(
      `UPDATE tenants SET status = 'active' WHERE id = $1`,
      [tenantId]
    );

    // Log audit
    await query(
      `INSERT INTO tenant_audit_logs (tenant_id, action, details)
       VALUES ($1, 'tenant_provisioned', $2)`,
      [tenantId, JSON.stringify({ projectRef, apiUrl })]
    );

    console.log(`[Provision] ✅ Hoàn tất provision tenant: ${tenant_name}`);

    return {
      success: true,
      tenantId,
      projectRef,
      apiUrl,
      anonKey,
    };
  } catch (err: any) {
    console.error(`[Provision] ❌ Lỗi:`, err.message);

    // Cập nhật trạng thái lỗi nếu đã có tenantId
    if (err.tenantId) {
      await query(
        `UPDATE tenants SET provisioning_status = 'failed', provisioning_error = $1 WHERE id = $2`,
        [err.message, err.tenantId]
      );
    }

    return {
      success: false,
      error: err.message,
      step: err.step || 'unknown',
    };
  }
}

// ========== Helper Functions ==========

async function updateProvisioningStatus(tenantId: string, status: string) {
  await query(
    `UPDATE tenants SET provisioning_status = $1 WHERE id = $2`,
    [status, tenantId]
  );
}

async function waitForProjectReady(projectRef: string, maxRetries = 30) {
  for (let i = 0; i < maxRetries; i++) {
    const health = await supabaseMgmt.checkProjectHealth(projectRef);
    if (health.healthy) return;

    console.log(
      `[Provision] Project status: ${health.status} (${i + 1}/${maxRetries})`
    );

    // Wait 10 seconds between checks
    await new Promise((resolve) => setTimeout(resolve, 10000));
  }

  throw new Error(
    `Project ${projectRef} không hoạt động sau ${maxRetries} lần thử`
  );
}

function splitSqlStatements(sql: string): string[] {
  return sql
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map((s) => s + ';');
}
