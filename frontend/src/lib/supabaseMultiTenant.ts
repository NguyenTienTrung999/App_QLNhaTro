/**
 * Supabase Multi-Tenant Adapter
 *
 * Kết nối supabaseClient.ts với multi-tenant flow.
 * Cho phép khởi tạo dynamic Supabase client từ tenant config
 * mà không cần hardcode key.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { Preferences } from '@capacitor/preferences'

let dynamicClient: SupabaseClient | null = null
let dynamicAnonKey: string = ''

/**
 * Khởi tạo Supabase client từ tenant config (URL + anon key động)
 * Gọi hàm này sau khi login/resolve tenant
 */
export function initDynamicClient(apiUrl: string, anonKey: string) {
  dynamicClient = createClient(apiUrl, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  })
  dynamicAnonKey = anonKey

  // Lưu vào localStorage + native Preferences
  localStorage.setItem('app_dynamic_supabase_url', apiUrl)
  localStorage.setItem('app_dynamic_supabase_anon_key', anonKey)
  try {
    Preferences.set({ key: 'app_dynamic_supabase_url', value: apiUrl })
    Preferences.set({ key: 'app_dynamic_supabase_anon_key', value: anonKey })
  } catch {}

  return dynamicClient
}

/**
 * Khôi phục dynamic client từ storage (gọi khi app start)
 */
export async function restoreDynamicClient(): Promise<boolean> {
  let apiUrl = localStorage.getItem('app_dynamic_supabase_url')
  let anonKey = localStorage.getItem('app_dynamic_supabase_anon_key')

  if (!apiUrl || !anonKey) {
    try {
      const urlResult = await Preferences.get({ key: 'app_dynamic_supabase_url' })
      const keyResult = await Preferences.get({ key: 'app_dynamic_supabase_anon_key' })
      if (urlResult.value && keyResult.value) {
        apiUrl = urlResult.value
        anonKey = keyResult.value
        localStorage.setItem('app_dynamic_supabase_url', apiUrl)
        localStorage.setItem('app_dynamic_supabase_anon_key', anonKey)
      }
    } catch {}
  }

  if (apiUrl && anonKey) {
    initDynamicClient(apiUrl, anonKey)
    return true
  }

  return false
}

/**
 * Lấy dynamic client hiện tại
 */
export function getDynamicClient(): SupabaseClient | null {
  return dynamicClient
}

/**
 * Lấy dynamic anon key
 */
export function getDynamicAnonKey(): string {
  return dynamicAnonKey
}

/**
 * Xóa dynamic client (khi logout)
 */
export function clearDynamicClient() {
  dynamicClient = null
  dynamicAnonKey = ''
  localStorage.removeItem('app_dynamic_supabase_url')
  localStorage.removeItem('app_dynamic_supabase_anon_key')
  try {
    Preferences.remove({ key: 'app_dynamic_supabase_url' })
    Preferences.remove({ key: 'app_dynamic_supabase_anon_key' })
  } catch {}
}

/**
 * Helper: lấy Supabase client ưu tiên dynamic (multi-tenant),
 * fallback về supabase gốc (single-tenant cũ)
 */
export function getBestClient(): any {
  if (dynamicClient) return dynamicClient
  return null
}
