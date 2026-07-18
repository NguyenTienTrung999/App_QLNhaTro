/**
 * Supabase Proxy Routes
 *
 * Các endpoint này chạy server-side với service key.
 * Client gửi kèm JWT (từ real Supabase Auth) để xác thực.
 */
import { Router, Request, Response } from 'express';
import { createClient } from '@supabase/supabase-js';

const router = Router();

const SHARED_URL = process.env.SHARED_SUPABASE_URL || '';
const SHARED_SERVICE_KEY = process.env.SHARED_SUPABASE_SERVICE_KEY || '';

function getAdminClient() {
  if (!SHARED_URL || !SHARED_SERVICE_KEY) {
    throw new Error('Supabase chưa được cấu hình');
  }
  return createClient(SHARED_URL, SHARED_SERVICE_KEY);
}

function getAnonClient() {
  if (!SHARED_URL) throw new Error('Supabase URL chưa được cấu hình');
  return createClient(SHARED_URL, '');
}

async function verifyJWT(token: string): Promise<{ id: string; email?: string } | null> {
  try {
    const supabase = getAnonClient()
    const { data, error } = await supabase.auth.getUser(token.replace('Bearer ', ''))
    if (error || !data.user) return null
    return { id: data.user.id, email: data.user.email }
  } catch {
    return null
  }
}

function requireAuth(req: Request, res: Response, next: any) {
  const authHeader = req.headers.authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: true, message: 'Thiếu token xác thực' })
  }
  verifyJWT(authHeader).then(user => {
    if (!user) return res.status(401).json({ error: true, message: 'Token không hợp lệ' })
    ;(req as any).authUser = user
    next()
  })
}

/**
 * POST /api/proxy/tenant-login
 *
 * Tenant login bằng CCCD + phone password (không cần JWT).
 * Tạo real Supabase Auth account nếu chưa có.
 */
router.post('/tenant-login', async (req: Request, res: Response) => {
  try {
    const { id_card, password } = req.body
    if (!id_card || !password) {
      return res.status(400).json({ error: true, message: 'Thiếu CCCD hoặc mật khẩu' })
    }

    const admin = getAdminClient()
    const { data: tenant, error: tenantErr } = await admin
      .from('tenants')
      .select('*')
      .eq('id_card', id_card)
      .maybeSingle()

    if (tenantErr) throw tenantErr
    if (!tenant) {
      return res.status(404).json({ error: true, message: 'Không tìm thấy CCCD' })
    }

    // Check password (phone or id_card)
    if (tenant.phone !== password && tenant.id_card !== password) {
      return res.status(401).json({ error: true, message: 'Sai mật khẩu' })
    }

    // Find or create real Supabase Auth account
    let authUserId = tenant.user_id || null
    if (!authUserId) {
      const fakeEmail = `tenant-${tenant.id}@local.tenant`
      const { data: newUser, error: createErr } = await admin.auth.admin.createUser({
        email: fakeEmail,
        password: password,
        email_confirm: true,
        user_metadata: { role: 'tenant', tenant_id: tenant.id, owner_id: tenant.owner_id },
      })
      if (createErr) throw createErr
      authUserId = newUser.user.id

      // Link tenant to auth.users
      await admin.from('tenants').update({ user_id: authUserId }).eq('id', tenant.id)
    }

    // Sign in with the real auth account
    const signInResult: any = await admin.auth.signInWithPassword({
      email: `tenant-${tenant.id}@local.tenant`,
      password,
    })
    if (signInResult.error) {
      // Password might have changed — reset it
      await admin.auth.admin.updateUserById(authUserId, { password })
      const retry: any = await admin.auth.signInWithPassword({ email: `tenant-${tenant.id}@local.tenant`, password })
      if (retry.error) throw retry.error
      return res.json({ error: false, data: { session: retry.data?.session, tenant } })
    }

    res.json({ error: false, data: { session: signInResult.data?.session, tenant } })
  } catch (e: any) {
    res.status(500).json({ error: true, message: e.message })
  }
})

router.use(requireAuth)

router.post('/select', async (req: Request, res: Response) => {
  try {
    const { table, columns = '*', eq, order, limit, range } = req.body
    const admin = getAdminClient()
    let query = admin.from(table).select(columns)
    if (eq) { for (const [k, v] of Object.entries(eq)) query = query.eq(k, v) }
    if (order) query = query.order(order.column, { ascending: order.ascending ?? true })
    if (limit) query = query.limit(limit)
    if (range) query = query.range(range.from, range.to)
    const { data, error } = await query
    if (error) throw error
    res.json({ error: false, data })
  } catch (e: any) {
    res.status(500).json({ error: true, message: e.message })
  }
})

router.post('/insert', async (req: Request, res: Response) => {
  try {
    const { table, data: insertData } = req.body
    const admin = getAdminClient()
    const { data, error } = await admin.from(table).insert(insertData).select()
    if (error) throw error
    res.json({ error: false, data })
  } catch (e: any) {
    res.status(500).json({ error: true, message: e.message })
  }
})

router.post('/update', async (req: Request, res: Response) => {
  try {
    const { table, data: updateData, eq } = req.body
    const admin = getAdminClient()
    let query = admin.from(table).update(updateData)
    if (eq) { for (const [k, v] of Object.entries(eq)) query = query.eq(k, v) }
    const { data, error } = await query.select()
    if (error) throw error
    res.json({ error: false, data })
  } catch (e: any) {
    res.status(500).json({ error: true, message: e.message })
  }
})

router.post('/delete', async (req: Request, res: Response) => {
  try {
    const { table, eq } = req.body
    const admin = getAdminClient()
    let query = admin.from(table).delete()
    if (eq) { for (const [k, v] of Object.entries(eq)) query = query.eq(k, v) }
    const { data, error } = await query
    if (error) throw error
    res.json({ error: false, data })
  } catch (e: any) {
    res.status(500).json({ error: true, message: e.message })
  }
})

router.post('/rpc', async (req: Request, res: Response) => {
  try {
    const { fn, params } = req.body
    const admin = getAdminClient()
    const { data, error } = await admin.rpc(fn, params)
    if (error) throw error
    res.json({ error: false, data })
  } catch (e: any) {
    res.status(500).json({ error: true, message: e.message })
  }
})

export default router
