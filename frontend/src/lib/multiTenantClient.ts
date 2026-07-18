import { getApiBaseUrl } from './supabaseClient'

const CENTRAL_API_URL =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_CENTRAL_API_URL) ||
  getApiBaseUrl()

interface AuthResponse {
  error: boolean
  message?: string
  data?: {
    tenant_id: string
    tenant_name: string
    subdomain: string
    supabase_api_url: string
    supabase_anon_key: string
    supabase_service_key?: string
    access_token: string
    refresh_token: string
    user: {
      id: string
      email: string
    }
  }
}

function saveSession(result: AuthResponse) {
  if (result.error || !result.data) return
  const d = result.data
  localStorage.setItem('app_tenant_config', JSON.stringify({
    tenant_id: d.tenant_id,
    tenant_name: d.tenant_name,
    supabase_api_url: d.supabase_api_url,
    supabase_anon_key: d.supabase_anon_key,
  }))
  localStorage.setItem('app_tenant_subdomain', d.subdomain)
  localStorage.setItem('ql_nhatro_session', JSON.stringify({
    access_token: d.access_token,
    refresh_token: d.refresh_token,
    user: d.user,
  }))
  localStorage.setItem('app_supabase_url', d.supabase_api_url)
  localStorage.setItem('app_supabase_anon_key', d.supabase_anon_key)
  if (d.supabase_service_key) {
    // Service key không còn được lưu ở client nữa — dùng proxy API thay thế
    console.log('[multiTenantClient] ignoring service key (using proxy API instead)')
  }
  localStorage.setItem('app_db_mode', 'supabase')
}

export async function loginToCentral(email: string, password: string): Promise<AuthResponse> {
  try {
    const res = await fetch(`${CENTRAL_API_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), password }),
    })
    const result: AuthResponse = await res.json()
    saveSession(result)
    return result
  } catch (err: any) {
    return { error: true, message: `Không thể kết nối server: ${err.message}` }
  }
}

export async function registerToCentral(email: string, password: string, tenantName: string): Promise<AuthResponse> {
  try {
    const res = await fetch(`${CENTRAL_API_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), password, tenant_name: tenantName.trim() }),
    })
    const result: AuthResponse = await res.json()
    saveSession(result)
    return result
  } catch (err: any) {
    return { error: true, message: `Không thể kết nối server: ${err.message}` }
  }
}

export function getTenantConfig(): { supabase_api_url: string; supabase_anon_key: string; tenant_name: string } | null {
  const raw = localStorage.getItem('app_tenant_config')
  if (!raw) return null
  try { return JSON.parse(raw) } catch { return null }
}

export function logoutTenant() {
  const keys = ['app_tenant_config', 'app_tenant_subdomain', 'ql_nhatro_session',
    'app_supabase_url', 'app_supabase_anon_key', 'app_dynamic_supabase_url', 'app_dynamic_supabase_anon_key']
  keys.forEach(k => localStorage.removeItem(k))
}
