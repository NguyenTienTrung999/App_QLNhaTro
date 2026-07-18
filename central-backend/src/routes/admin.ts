/**
 * Admin Routes
 *
 * POST /api/admin/register-tenant
 *   - Tạo tenant mới + tự động provision Supabase project
 *
 * GET /api/admin/tenants
 *   - Danh sách tenants
 *
 * GET /api/admin/tenants/:id
 *   - Chi tiết tenant
 *
 * POST /api/admin/tenants/:id/suspend
 *   - Tạm khóa tenant
 *
 * POST /api/admin/tenants/:id/activate
 *   - Kích hoạt lại tenant
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query } from '../db/connection';
import { provisionTenant } from '../services/tenant-provisioner';
import { requireAdminAuth } from '../middleware/auth';

const router = Router();

const RegisterTenantSchema = z.object({
  tenant_name: z.string().min(1, 'Thiếu tên khách hàng'),
  email: z.string().email('Email không hợp lệ'),
  subdomain: z
    .string()
    .min(3, 'Subdomain phải có ít nhất 3 ký tự')
    .max(50)
    .regex(
      /^[a-z0-9-]+$/,
      'Subdomain chỉ được chứa chữ thường, số và dấu gạch ngang'
    ),
  phone: z.string().optional(),
});

/**
 * POST /api/admin/register-tenant
 *
 * Tạo khách hàng mới:
 * 1. Validate input
 * 2. Kiểm tra subdomain + email chưa tồn tại
 * 3. Tạo Supabase project + chạy migration (bất đồng bộ)
 * 4. Trả về thông tin tenant
 */
router.post(
  '/register-tenant',
  requireAdminAuth,
  async (req: Request, res: Response) => {
    try {
      const input = RegisterTenantSchema.parse(req.body);
      const { tenant_name, email, subdomain, phone } = input;

      // Kiểm tra trùng
      const existing = await query(
        `SELECT id FROM tenants WHERE subdomain = $1 OR email = $2`,
        [subdomain.toLowerCase(), email]
      );

      if (existing.rows.length > 0) {
        return res.status(409).json({
          error: true,
          message: 'Subdomain hoặc email đã tồn tại trong hệ thống.',
        });
      }

      // Ghi log audit
      await query(
        `INSERT INTO tenant_audit_logs (tenant_id, action, details)
         VALUES (NULL, 'register_tenant_started', $1)`,
        [JSON.stringify({ tenant_name, email, subdomain })]
      );

      // Bắt đầu provisioning (bất đồng bộ, không chờ)
      const provisionPromise = provisionTenant({
        tenant_name,
        email,
        subdomain,
      });

      // Trả về ngay cho client
      return res.status(202).json({
        error: false,
        message:
          'Đã tiếp nhận yêu cầu tạo tenant. Hệ thống đang khởi tạo dữ liệu...',
        data: {
          tenant_name,
          email,
          subdomain,
          status: 'pending',
        },
      });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          error: true,
          message: err.errors.map((e) => e.message).join(', '),
        });
      }

      console.error('[Admin] register-tenant error:', err.message);
      return res.status(500).json({
        error: true,
        message: 'Lỗi hệ thống khi tạo tenant.',
      });
    }
  }
);

/**
 * GET /api/admin/tenants
 */
router.get('/tenants', requireAdminAuth, async (_req: Request, res: Response) => {
  try {
    const result = await query(
      `SELECT id, tenant_name, email, subdomain, status, provisioning_status,
              provisioning_error, created_at
       FROM tenants
       ORDER BY created_at DESC`
    );

    return res.json({
      error: false,
      data: result.rows,
    });
  } catch (err: any) {
    console.error('[Admin] list tenants error:', err.message);
    return res.status(500).json({
      error: true,
      message: 'Lỗi khi lấy danh sách tenant.',
    });
  }
});

/**
 * GET /api/admin/tenants/:id
 */
router.get(
  '/tenants/:id',
  requireAdminAuth,
  async (req: Request, res: Response) => {
    try {
      const result = await query(
        `SELECT * FROM tenants WHERE id = $1`,
        [req.params.id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          error: true,
          message: 'Không tìm thấy tenant.',
        });
      }

      // Ẩn anon key trong response
      const tenant = result.rows[0];
      tenant.supabase_anon_key = '***';

      return res.json({ error: false, data: tenant });
    } catch (err: any) {
      console.error('[Admin] get tenant error:', err.message);
      return res.status(500).json({
        error: true,
        message: 'Lỗi khi lấy thông tin tenant.',
      });
    }
  }
);

/**
 * POST /api/admin/tenants/:id/suspend
 */
router.post(
  '/tenants/:id/suspend',
  requireAdminAuth,
  async (req: Request, res: Response) => {
    try {
      await query(
        `UPDATE tenants SET status = 'suspended' WHERE id = $1`,
        [req.params.id]
      );

      await query(
        `INSERT INTO tenant_audit_logs (tenant_id, action, details)
         VALUES ($1, 'tenant_suspended', '{}')`,
        [req.params.id]
      );

      return res.json({
        error: false,
        message: 'Đã tạm khóa tenant thành công.',
      });
    } catch (err: any) {
      console.error('[Admin] suspend error:', err.message);
      return res.status(500).json({
        error: true,
        message: 'Lỗi khi tạm khóa tenant.',
      });
    }
  }
);

/**
 * POST /api/admin/tenants/:id/activate
 */
router.post(
  '/tenants/:id/activate',
  requireAdminAuth,
  async (req: Request, res: Response) => {
    try {
      await query(
        `UPDATE tenants SET status = 'active' WHERE id = $1`,
        [req.params.id]
      );

      await query(
        `INSERT INTO tenant_audit_logs (tenant_id, action, details)
         VALUES ($1, 'tenant_activated', '{}')`,
        [req.params.id]
      );

      return res.json({
        error: false,
        message: 'Đã kích hoạt tenant thành công.',
      });
    } catch (err: any) {
      console.error('[Admin] activate error:', err.message);
      return res.status(500).json({
        error: true,
        message: 'Lỗi khi kích hoạt tenant.',
      });
    }
  }
);

export default router;
