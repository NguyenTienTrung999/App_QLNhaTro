import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import { query } from '../db/connection';

const router = Router();

const SHARED_URL = process.env.SHARED_SUPABASE_URL || '';
const SHARED_ANON_KEY = process.env.SHARED_SUPABASE_ANON_KEY || '';
const SHARED_SERVICE_KEY = process.env.SHARED_SUPABASE_SERVICE_KEY || '';

const RegisterSchema = z.object({
  email: z.string().email('Email không hợp lệ'),
  password: z.string().min(6, 'Mật khẩu phải có ít nhất 6 ký tự'),
  tenant_name: z.string().min(1, 'Thiếu tên tổ chức'),
});

const LoginSchema = z.object({
  email: z.string().email('Email không hợp lệ'),
  password: z.string().min(1, 'Thiếu mật khẩu'),
});

function toSubdomain(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'org-' + Date.now().toString(36);
}

function getAdminClient() {
  if (!SHARED_URL || !SHARED_SERVICE_KEY) {
    throw new Error('Shared Supabase chưa được cấu hình (SHARED_SUPABASE_SERVICE_KEY)');
  }
  return createClient(SHARED_URL, SHARED_SERVICE_KEY);
}

function getAnonClient() {
  if (!SHARED_URL || !SHARED_ANON_KEY) {
    throw new Error('Shared Supabase chưa được cấu hình (SHARED_SUPABASE_ANON_KEY)');
  }
  return createClient(SHARED_URL, SHARED_ANON_KEY);
}

function generateSubdomain(tenantName: string, email: string): string {
  let sub = toSubdomain(tenantName);
  if (!sub || sub.length < 3) sub = toSubdomain(email.split('@')[0]);
  if (!sub || sub.length < 3) sub = 'org-' + Date.now().toString(36);
  return sub.substring(0, 50);
}

async function ensureUniqueSubdomain(base: string): Promise<string> {
  let sub = base;
  let attempt = 0;
  while (true) {
    const existing = await query(`SELECT id FROM tenants WHERE subdomain = $1`, [sub]);
    if (existing.rows.length === 0) return sub;
    attempt++;
    sub = base.substring(0, 45) + '-' + attempt;
  }
}

/**
 * POST /api/auth/register
 *
 * Đăng ký tài khoản + tự động tạo tổ chức (tenant).
 * Không cần nhập workspace — xác định qua email.
 */
router.post('/register', async (req: Request, res: Response) => {
  try {
    const input = RegisterSchema.parse(req.body);
    const { email, password, tenant_name } = input;

    // Tạo tenant
    const baseSub = generateSubdomain(tenant_name, email);
    const subdomain = await ensureUniqueSubdomain(baseSub);

    const created = await query(
      `INSERT INTO tenants (tenant_name, email, subdomain, status, provisioning_status)
       VALUES ($1, $2, $3, 'active', 'active')
       RETURNING id, tenant_name, subdomain`,
      [tenant_name, email, subdomain]
    );
    const tenant = created.rows[0];

    await query(
      `INSERT INTO tenant_audit_logs (tenant_id, action, details)
       VALUES ($1, 'tenant_auto_created', $2)`,
      [tenant.id, JSON.stringify({ email, tenant_name })]
    );

    // Tạo user trong shared Supabase với tenant_id trong metadata
    const adminClient = getAdminClient();
    const { data: userData, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        tenant_id: tenant.id,
        subdomain: tenant.subdomain,
        tenant_name: tenant.tenant_name,
      },
    });

    if (createError) {
      // Rollback tenant
      await query(`DELETE FROM tenants WHERE id = $1`, [tenant.id]);
      console.error('[Auth] createUser error:', createError.message);
      return res.status(500).json({
        error: true,
        message: 'Không thể tạo tài khoản: ' + createError.message,
      });
    }

    // Login ngay
    const client = getAnonClient();
    const { data, error: loginError } = await client.auth.signInWithPassword({
      email,
      password,
    });

    if (loginError || !data.session) {
      return res.status(500).json({
        error: true,
        message: 'Đã tạo tài khoản nhưng không thể đăng nhập tự động.',
      });
    }

    return res.status(201).json({
      error: false,
      message: 'Đăng ký thành công!',
      data: {
        tenant_id: tenant.id,
        tenant_name: tenant.tenant_name,
        subdomain: tenant.subdomain,
        supabase_api_url: SHARED_URL,
        supabase_anon_key: SHARED_ANON_KEY,
        supabase_service_key: SHARED_SERVICE_KEY,
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        user: {
          id: data.user?.id,
          email: data.user?.email,
        },
      },
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({
        error: true,
        message: err.errors.map((e) => e.message).join(', '),
      });
    }
    console.error('[Auth] register error:', err.message);
    return res.status(500).json({
      error: true,
      message: err.message || 'Lỗi hệ thống. Vui lòng thử lại sau.',
    });
  }
});

/**
 * POST /api/auth/login
 *
 * Đăng nhập bằng email + password.
 * Tự động xác định tenant từ user_metadata trong JWT.
 */
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = LoginSchema.parse(req.body);

    const client = getAnonClient();
    const { data, error } = await client.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return res.status(401).json({
        error: true,
        message: error.message.includes('Invalid login')
          ? 'Sai email hoặc mật khẩu.'
          : error.message,
      });
    }

    if (!data.session) {
      return res.status(500).json({
        error: true,
        message: 'Không nhận được session.',
      });
    }

    // Lấy tenant_id từ user_metadata
    const meta = data.session.user?.user_metadata || {};
    let tenantId = meta.tenant_id;
    let tenantName = meta.tenant_name || '';

    // Nếu chưa có tenant_id trong metadata (user cũ), tra qua email
    if (!tenantId) {
      const tenantResult = await query(
        `SELECT id, tenant_name FROM tenants WHERE email = $1 LIMIT 1`,
        [email]
      );
      if (tenantResult.rows.length > 0) {
        tenantId = tenantResult.rows[0].id;
        tenantName = tenantResult.rows[0].tenant_name;
      }
    }

    // Kiểm tra tenant còn hoạt động không
    if (tenantId) {
      const tResult = await query(
        `SELECT status FROM tenants WHERE id = $1`,
        [tenantId]
      );
      if (tResult.rows.length > 0 && tResult.rows[0].status === 'suspended') {
        return res.status(403).json({
          error: true,
          message: 'Tài khoản đã bị tạm khóa. Liên hệ quản trị viên.',
        });
      }
    }

    return res.json({
      error: false,
      data: {
        tenant_id: tenantId || '',
        tenant_name: tenantName,
        subdomain: meta.subdomain || '',
        supabase_api_url: SHARED_URL,
        supabase_anon_key: SHARED_ANON_KEY,
        supabase_service_key: SHARED_SERVICE_KEY,
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        user: {
          id: data.user?.id,
          email: data.user?.email,
        },
      },
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({
        error: true,
        message: err.errors[0]?.message || 'Dữ liệu không hợp lệ',
      });
    }
    console.error('[Auth] login error:', err.message);
    return res.status(500).json({
      error: true,
      message: 'Lỗi hệ thống. Vui lòng thử lại sau.',
    });
  }
});

/**
 * POST /api/auth/resolve-tenant
 *
 * (Legacy) Giữ lại cho tương thích ngược.
 */
router.post('/resolve-tenant', async (_req: Request, res: Response) => {
  return res.json({
    error: false,
    data: {
        supabase_api_url: SHARED_URL,
        supabase_anon_key: SHARED_ANON_KEY,
        supabase_service_key: SHARED_SERVICE_KEY,
    },
  });
});

export default router;
