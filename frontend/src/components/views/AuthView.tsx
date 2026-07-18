import React, { useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { Lock, Mail, Loader2, ArrowRight } from 'lucide-react'

export const AuthView: React.FC = () => {
  const [isLogin, setIsLogin] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setMessage(null)

    if (!isLogin && password !== confirmPassword) {
      setMessage({ type: 'error', text: 'Mật khẩu xác nhận không khớp!' })
      setLoading(false)
      return
    }

    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        })
        if (error) throw error
        setMessage({ type: 'success', text: 'Đăng nhập thành công!' })
        setTimeout(() => {
          window.location.reload()
        }, 500)
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
        })
        if (error) throw error
        setMessage({ type: 'success', text: 'Đăng ký thành công! Hãy kiểm tra hộp thư của bạn (nếu có yêu cầu xác nhận) hoặc đăng nhập ngay.' })
        setIsLogin(true)
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Đã xảy ra lỗi!' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen w-screen flex items-center justify-center bg-gradient-to-tr from-[#1D3557] via-[#1D3557]/95 to-[#4EA8DE]/40 p-4 font-sans">
      <div className="w-full max-w-md bg-white/95 backdrop-blur-md rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.3)] border border-white/20 p-8 space-y-6 transition-all duration-300">
        
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex h-12 w-12 rounded-2xl bg-[#1D3557] items-center justify-center text-white font-black text-2xl shadow-lg">
            E
          </div>
          <h2 className="text-2xl font-black text-[#1D3557] tracking-tight">Estate Precision</h2>
          <p className="text-sm text-slate-500 font-medium">
            {isLogin ? 'Đăng nhập hệ thống quản lý nhà trọ' : 'Tạo tài khoản quản trị mới'}
          </p>
        </div>

        {/* Status Message */}
        {message && (
          <div
            className={`p-3.5 rounded-xl border text-sm text-center font-medium ${
              message.type === 'success'
                ? 'bg-emerald-50 border-emerald-200/80 text-emerald-800'
                : 'bg-rose-50 border-rose-200/80 text-rose-800'
            }`}
          >
            {message.text}
          </div>
        )}

        {/* Auth Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {isLogin ? 'Email hoặc Số CCCD' : 'Địa chỉ Email'}
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={isLogin ? "Email hoặc số CCCD của bạn" : "Email hoặc số CCCD"}
                className="w-full pl-10 pr-4 py-3 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] focus:ring-1 focus:ring-[#4EA8DE] transition-all bg-slate-50/50 text-slate-800"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Mật khẩu</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-3 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] focus:ring-1 focus:ring-[#4EA8DE] transition-all bg-slate-50/50 text-slate-800"
              />
            </div>
          </div>

          {!isLogin && (
            <div className="space-y-1.5 animate-fadeIn">
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Xác nhận mật khẩu</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-3 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] focus:ring-1 focus:ring-[#4EA8DE] transition-all bg-slate-50/50 text-slate-800"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-[#1D3557] hover:bg-[#1D3557]/95 text-white rounded-xl font-bold text-sm tracking-wide transition-all duration-200 flex items-center justify-center gap-2 shadow-lg shadow-[#1D3557]/15 disabled:bg-slate-200 disabled:text-slate-400"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <span>{isLogin ? 'Đăng nhập' : 'Tạo tài khoản'}</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        {/* Footer switch */}
        <div className="pt-4 border-t border-slate-100 text-center">
          <p className="text-xs text-slate-500 font-medium">
            {isLogin ? 'Chưa có tài khoản quản lý?' : 'Đã có tài khoản quản lý?'}
            <button
              onClick={() => {
                setIsLogin(!isLogin)
                setMessage(null)
              }}
              className="ml-1.5 text-[#4EA8DE] hover:underline font-bold transition-all"
            >
              {isLogin ? 'Đăng ký ngay' : 'Đăng nhập ngay'}
            </button>
          </p>
        </div>
      </div>
    </div>
  )
}
