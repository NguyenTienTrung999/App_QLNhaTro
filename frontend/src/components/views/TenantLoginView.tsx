import React, { useState } from 'react'
import { Key, Mail, LogIn, Loader2, AlertCircle, UserPlus, Building } from 'lucide-react'
import { loginToCentral, registerToCentral } from '../../lib/multiTenantClient'
import { initDynamicClient } from '../../lib/supabaseMultiTenant'
import { setDynamicClient, supabase } from '../../lib/supabaseClient'

interface Props {
  onLoginSuccess: () => void
}

export const TenantLoginView: React.FC<Props> = ({ onLoginSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [tenantName, setTenantName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const finalize = (apiUrl: string, anonKey: string) => {
    const client = initDynamicClient(apiUrl, anonKey)
    if (client) {
      setDynamicClient(client)
      // Gán JWT để auth.uid() hoạt động với RLS
      const sessionData = localStorage.getItem('ql_nhatro_session')
      if (sessionData) {
        try {
          const parsed = JSON.parse(sessionData)
          if (parsed.access_token && parsed.refresh_token) {
            client.auth.setSession({
              access_token: parsed.access_token,
              refresh_token: parsed.refresh_token,
            })
          }
        } catch {}
      }
    }
    onLoginSuccess()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const input = email.trim()
    if (!input || !password.trim()) {
      setError('Vui lòng nhập email và mật khẩu')
      setLoading(false)
      return
    }

    if (mode === 'register' && !tenantName.trim()) {
      setError('Vui lòng nhập tên tổ chức')
      setLoading(false)
      return
    }

    // Dùng local auth (accounts table hoặc real Supabase Auth) cho tất cả login
    if (mode === 'login') {
      const { error: authErr } = await supabase.auth.signInWithPassword({
        email: input,
        password: password.trim(),
      })
      if (authErr) {
        console.error('local auth error:', authErr)
        // Fallback: thử central backend nếu local auth thất bại (email)
        if (input.includes('@')) {
          const result = await loginToCentral(input, password.trim())
          if (result.error) {
            setError(result.message || 'Đăng nhập thất bại')
            setLoading(false)
            return
          }
          if (result.data) {
            finalize(result.data.supabase_api_url, result.data.supabase_anon_key)
          }
        } else {
          setError(authErr.message || 'Không tìm thấy tài khoản với số CCCD/phone này.')
          setLoading(false)
          return
        }
      } else {
        // Local auth thành công — khởi tạo dynamic client từ config đã lưu
        const url = localStorage.getItem('app_supabase_url')
        const key = localStorage.getItem('app_supabase_anon_key')
        if (url && key) finalize(url, key)
      }
      setLoading(false)
      onLoginSuccess()
      return
    }

    // Register mode — vẫn dùng central backend
    const result = await registerToCentral(input, password.trim(), tenantName.trim())
    if (result.error) {
      setError(result.message || 'Thao tác thất bại')
      setLoading(false)
      return
    }
    if (result.data) {
      finalize(result.data.supabase_api_url, result.data.supabase_anon_key)
    }
    setLoading(false)
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1D3557] to-[#2B4A6F] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-white/10 backdrop-blur rounded-2xl mb-4">
            <Building className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white">Quản lý Nhà Trọ</h1>
          <p className="text-white/60 text-sm mt-1">
            {mode === 'login' ? 'Đăng nhập để quản lý nhà trọ của bạn' : 'Tạo tài khoản quản lý nhà trọ mới'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="bg-white rounded-3xl p-8 shadow-2xl space-y-5">
          {/* Tabs */}
          <div className="flex bg-slate-100 rounded-xl p-1">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(null) }}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold transition-all ${
                mode === 'login' ? 'bg-white text-[#1D3557] shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <LogIn className="h-4 w-4" />
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(null) }}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold transition-all ${
                mode === 'register' ? 'bg-white text-[#1D3557] shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <UserPlus className="h-4 w-4" />
              Đăng ký
            </button>
          </div>

          {/* Email */}
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1.5 uppercase tracking-wider">Email</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-[#1D3557]/20 focus:border-[#1D3557] transition-all"
                autoFocus
              />
            </div>
          </div>

          {/* Password */}
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1.5 uppercase tracking-wider">Mật khẩu</label>
            <div className="relative">
              <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-[#1D3557]/20 focus:border-[#1D3557] transition-all"
              />
            </div>
          </div>

          {/* Tenant Name (register only) */}
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1.5 uppercase tracking-wider">Tên nhà trọ / tổ chức</label>
              <div className="relative">
                <Building className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={tenantName}
                  onChange={(e) => setTenantName(e.target.value)}
                  placeholder="VD: Nhà Trọ An Khang"
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-[#1D3557]/20 focus:border-[#1D3557] transition-all"
                />
              </div>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-100 rounded-xl">
              <AlertCircle className="h-4 w-4 text-red-500 mt-0.5 shrink-0" />
              <p className="text-xs text-red-600">{error}</p>
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-3.5 bg-[#1D3557] hover:bg-[#1D3557]/90 disabled:bg-slate-300 text-white font-bold rounded-xl transition-all text-sm"
          >
            {loading ? (
              <><Loader2 className="h-4 w-4 animate-spin" />{mode === 'login' ? 'Đang đăng nhập...' : 'Đang tạo tài khoản...'}</>
            ) : (
              <><span>{mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</span></>
            )}
          </button>

          {/* Switch */}
          <p className="text-[10px] text-center text-slate-400">
            {mode === 'login' ? 'Chưa có tài khoản? ' : 'Đã có tài khoản? '}
            <button type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null) }}
              className="text-[#1D3557] font-bold hover:underline">
              {mode === 'login' ? 'Đăng ký ngay' : 'Đăng nhập ngay'}
            </button>
          </p>
        </form>
      </div>
    </div>
  )
}
