import React, { useState, useEffect } from 'react'
import { Save, RefreshCw, Download, CreditCard, DollarSign, MessageSquare, AlertTriangle, Database, User, Lock, Key } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'

export interface SystemSettingsData {
  ownerName: string
  bankAccountNumber: string
  bankName: string
  qrImageUrl: string
  defaultElectricityPrice: number
  defaultWaterPrice: number
  defaultInternetPrice: number
  defaultCleaningPrice: number
  defaultBillingDay: number
  invoiceSmsTemplate: string
  reminderSmsTemplate: string
  paymentDueDays: number
  maxAllowedDebt: number
}

const DEFAULT_SETTINGS: SystemSettingsData = {
  ownerName: 'NGUYEN TIEN TRUNG',
  bankAccountNumber: '4606062005',
  bankName: 'Techcombank',
  qrImageUrl: 'https://img.vietqr.io/image/VCB-1234567890-compact2.png',
  defaultElectricityPrice: 3500,
  defaultWaterPrice: 15000,
  defaultInternetPrice: 100000,
  defaultCleaningPrice: 30000,
  defaultBillingDay: 5,
  invoiceSmsTemplate: 'Chào [TenKhach], nhà trọ Hương Xuân thông báo tiền phòng [Phong] tháng [Thang] là [TongTien]đ. Chi tiết hóa đơn: [LinkHoaDon]. Vui lòng thanh toán trước ngày [NgayHan]. Xin cảm ơn!',
  reminderSmsTemplate: 'Nhắc nhở đóng tiền: Phòng [Phong] hiện vẫn còn dư nợ [ConNo]đ của kỳ tháng [Thang]. Vui lòng thanh toán sớm để tránh phát sinh phí trễ hạn. Xin cảm ơn!',
  paymentDueDays: 5,
  maxAllowedDebt: 5000000
}

type TabType = 'payment' | 'pricing' | 'sms' | 'policy' | 'account' | 'data'

export const SettingsView: React.FC = () => {
  const [settings, setSettings] = useState<SystemSettingsData>(DEFAULT_SETTINGS)
  const [loading, setLoading] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [activeTab, setActiveTab] = useState<TabType>('payment')

  // Password change states
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordLoading, setPasswordLoading] = useState(false)
  const [passwordMessage, setPasswordMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    const saved = localStorage.getItem('app_system_settings')
    if (saved) {
      try {
        setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(saved) })
      } catch (e) {
        console.error(e)
      }
    }
  }, [])

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setSaveSuccess(false)
    
    try {
      localStorage.setItem('app_system_settings', JSON.stringify(settings))
      setSaveSuccess(true)
      setTimeout(() => setSaveSuccess(false), 3000)
    } catch (err) {
      alert('Không thể lưu cài đặt.')
    } finally {
      setLoading(false)
    }
  }

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault()
    setPasswordMessage(null)

    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'Mật khẩu mới và xác nhận mật khẩu không khớp!' })
      return
    }

    if (newPassword.length < 6) {
      setPasswordMessage({ type: 'error', text: 'Mật khẩu mới phải có ít nhất 6 ký tự!' })
      return
    }

    setPasswordLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) throw error

      setPasswordMessage({ type: 'success', text: 'Thay đổi mật khẩu thành công!' })
      setNewPassword('')
      setConfirmPassword('')
    } catch (err: any) {
      setPasswordMessage({ type: 'error', text: `Lỗi: ${err.message}` })
    } finally {
      setPasswordLoading(false)
    }
  }

  const handleReset = () => {
    if (confirm('Bạn có chắc chắn muốn khôi phục toàn bộ cài đặt về trạng thái mặc định của nhà trọ?')) {
      setSettings(DEFAULT_SETTINGS)
      localStorage.setItem('app_system_settings', JSON.stringify(DEFAULT_SETTINGS))
      alert('Cài đặt đã được đặt lại thành công!')
    }
  }

  const handleExportData = async () => {
    try {
      const { data: invoices } = await supabase.from('invoices').select('*')
      const { data: expenses } = await supabase.from('expenses').select('*')
      const { data: tenants } = await supabase.from('tenants').select('*')
      
      const backupData = {
        exportedAt: new Date().toISOString(),
        invoices: invoices || [],
        expenses: expenses || [],
        tenants: tenants || [],
        settings
      }

      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupData, null, 2))
      const downloadAnchor = document.createElement('a')
      downloadAnchor.setAttribute("href", dataStr)
      downloadAnchor.setAttribute("download", `Sao_luu_NhaTro_HuongXuan_${new Date().toISOString().split('T')[0]}.json`)
      document.body.appendChild(downloadAnchor)
      downloadAnchor.click()
      downloadAnchor.remove()
    } catch (e: any) {
      alert(`Lỗi khi sao lưu dữ liệu: ${e.message}`)
    }
  }

  // Sidebar Tabs Config
  const tabs = [
    { id: 'payment', label: 'Tài khoản & QR nhận tiền', icon: CreditCard },
    { id: 'pricing', label: 'Đơn giá dịch vụ mặc định', icon: DollarSign },
    { id: 'sms', label: 'Mẫu thông báo Zalo/SMS', icon: MessageSquare },
    { id: 'policy', label: 'Hạn thanh toán & Chính sách', icon: AlertTriangle },
    { id: 'account', label: 'Tài khoản & Mật khẩu', icon: Lock },
    { id: 'data', label: 'Sao lưu & Reset dữ liệu', icon: Database },
  ] as const

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-[#1D3557]">Cài đặt hệ thống</h2>
        <p className="text-xs text-slate-500 font-medium">Cấu hình đơn giá chốt phòng, thông tin VietQR, mẫu tin nhắn Zalo/SMS và tài khoản cá nhân.</p>
      </div>

      {saveSuccess && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-100 text-emerald-800 rounded-2xl text-xs font-bold text-center animate-fadeIn">
          Cài đặt hệ thống đã được lưu thành công!
        </div>
      )}

      {/* Main Split Layout */}
      <div className="flex flex-col md:flex-row gap-6">
        
        {/* Left Settings Sidebar */}
        <div className="w-full md:w-64 shrink-0 bg-white p-4 rounded-3xl border border-slate-200/40 shadow-[0_4px_12px_rgba(0,0,0,0.01)] flex flex-col gap-1.5 h-fit">
          {tabs.map((tab) => {
            const Icon = tab.icon
            const isSelected = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-left text-xs font-bold transition-all ${
                  isSelected
                    ? 'bg-[#1D3557] text-white shadow-sm'
                    : 'text-[#49454F] hover:bg-slate-50 hover:text-[#1C1B1F]'
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                {tab.label}
              </button>
            )
          })}
        </div>

        {/* Right Settings Content Block */}
        <div className="flex-1 bg-white p-6 rounded-[28px] border border-slate-200/40 shadow-sm min-h-[400px]">
          
          {/* TAB 1: PAYMENT */}
          {activeTab === 'payment' && (
            <form onSubmit={handleSave} className="space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-sm font-bold text-[#1D3557] uppercase tracking-wider flex items-center gap-2">
                  <CreditCard className="h-4.5 w-4.5 text-[#4EA8DE]" />
                  Thiết lập Thông tin Thanh toán & VietQR
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">Thông tin này sẽ được dùng để tự động sinh mã QR chuyển khoản động đính kèm hóa đơn.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Tên ngân hàng</label>
                  <input
                    type="text"
                    value={settings.bankName}
                    onChange={(e) => setSettings({ ...settings, bankName: e.target.value })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE]"
                    placeholder="Ví dụ: Techcombank"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Số tài khoản nhận tiền</label>
                  <input
                    type="text"
                    value={settings.bankAccountNumber}
                    onChange={(e) => setSettings({ ...settings, bankAccountNumber: e.target.value })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] font-mono"
                    placeholder="Ví dụ: 4606062005"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">Tên chủ tài khoản (Viết hoa không dấu)</label>
                <input
                  type="text"
                  value={settings.ownerName}
                  onChange={(e) => setSettings({ ...settings, ownerName: e.target.value })}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE]"
                  placeholder="Ví dụ: NGUYEN TIEN TRUNG"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">Đường dẫn API VietQR Template (Tự động tạo QR động)</label>
                <input
                  type="text"
                  value={settings.qrImageUrl}
                  onChange={(e) => setSettings({ ...settings, qrImageUrl: e.target.value })}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] font-mono text-slate-500"
                  placeholder="https://img.vietqr.io/image/VCB-1234567890-compact2.png"
                />
              </div>

              <div className="flex justify-end pt-4 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex items-center gap-1.5 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all"
                >
                  <Save className="h-4 w-4" />
                  Lưu thay đổi
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: PRICING */}
          {activeTab === 'pricing' && (
            <form onSubmit={handleSave} className="space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-sm font-bold text-[#1D3557] uppercase tracking-wider flex items-center gap-2">
                  <DollarSign className="h-4.5 w-4.5 text-emerald-600" />
                  Đơn giá Dịch vụ Mặc định
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">Hệ thống tự động điền các đơn giá này khi bạn tạo hóa đơn phòng mới.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Giá Điện (VNĐ/kWh)</label>
                  <input
                    type="number"
                    value={settings.defaultElectricityPrice}
                    onChange={(e) => setSettings({ ...settings, defaultElectricityPrice: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Giá Nước (VNĐ/m³)</label>
                  <input
                    type="number"
                    value={settings.defaultWaterPrice}
                    onChange={(e) => setSettings({ ...settings, defaultWaterPrice: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Mạng Internet (VNĐ/Phòng)</label>
                  <input
                    type="number"
                    value={settings.defaultInternetPrice}
                    onChange={(e) => setSettings({ ...settings, defaultInternetPrice: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Rác & Vệ sinh (VNĐ/Phòng)</label>
                  <input
                    type="number"
                    value={settings.defaultCleaningPrice}
                    onChange={(e) => setSettings({ ...settings, defaultCleaningPrice: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1 max-w-xs">
                <label className="text-[11px] font-bold text-slate-600">Ngày chốt sổ mặc định trong tháng</label>
                <select
                  value={settings.defaultBillingDay}
                  onChange={(e) => setSettings({ ...settings, defaultBillingDay: Number(e.target.value) })}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-white focus:outline-none focus:border-[#4EA8DE] font-mono text-slate-700 font-semibold"
                >
                  {Array.from({ length: 31 }, (_, i) => i + 1).map(day => (
                    <option key={day} value={day}>Ngày {day} hàng tháng</option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end pt-4 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex items-center gap-1.5 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all"
                >
                  <Save className="h-4 w-4" />
                  Lưu thay đổi
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: SMS TEMPLATES */}
          {activeTab === 'sms' && (
            <form onSubmit={handleSave} className="space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-sm font-bold text-[#1D3557] uppercase tracking-wider flex items-center gap-2">
                  <MessageSquare className="h-4.5 w-4.5 text-blue-600" />
                  Quản lý Mẫu Tin nhắn Zalo & SMS
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">Tùy biến nội dung tin nhắn gửi thông báo tiền phòng cho khách hàng.</p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Mẫu tin nhắn gửi hóa đơn mới</label>
                  <textarea
                    value={settings.invoiceSmsTemplate}
                    onChange={(e) => setSettings({ ...settings, invoiceSmsTemplate: e.target.value })}
                    rows={4}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] leading-relaxed"
                  />
                  <span className="text-[9px] text-slate-400 font-semibold">Từ khóa thay thế động: <code className="font-mono text-slate-600 bg-slate-100 px-1 rounded">[TenKhach], [Phong], [Thang], [TongTien], [NgayHan], [LinkHoaDon]</code></span>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Mẫu tin nhắc nợ tự động</label>
                  <textarea
                    value={settings.reminderSmsTemplate}
                    onChange={(e) => setSettings({ ...settings, reminderSmsTemplate: e.target.value })}
                    rows={4}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] leading-relaxed"
                  />
                  <span className="text-[9px] text-slate-400 font-semibold">Từ khóa thay thế động: <code className="font-mono text-slate-600 bg-slate-100 px-1 rounded">[TenKhach], [Phong], [Thang], [ConNo]</code></span>
                </div>
              </div>

              <div className="flex justify-end pt-4 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex items-center gap-1.5 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all"
                >
                  <Save className="h-4 w-4" />
                  Lưu thay đổi
                </button>
              </div>
            </form>
          )}

          {/* TAB 4: POLICY */}
          {activeTab === 'policy' && (
            <form onSubmit={handleSave} className="space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-sm font-bold text-[#1D3557] uppercase tracking-wider flex items-center gap-2">
                  <AlertTriangle className="h-4.5 w-4.5 text-amber-500" />
                  Hạn thanh toán & Quy tắc quản lý nợ
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">Cấu hình thời hạn đóng tiền và giới hạn công nợ tối đa cho toàn trọ.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Số ngày gia hạn đóng tiền (từ lúc lập hóa đơn)</label>
                  <input
                    type="number"
                    value={settings.paymentDueDays}
                    onChange={(e) => setSettings({ ...settings, paymentDueDays: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Dư nợ tích lũy tối đa cho phép (VNĐ)</label>
                  <input
                    type="number"
                    value={settings.maxAllowedDebt}
                    onChange={(e) => setSettings({ ...settings, maxAllowedDebt: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-4 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex items-center gap-1.5 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all"
                >
                  <Save className="h-4 w-4" />
                  Lưu thay đổi
                </button>
              </div>
            </form>
          )}

          {/* TAB 5: CHANGE PASSWORD (PERSONAL ACCOUNT) */}
          {activeTab === 'account' && (
            <form onSubmit={handlePasswordChange} className="space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-sm font-bold text-[#1D3557] uppercase tracking-wider flex items-center gap-2">
                  <User className="h-4.5 w-4.5 text-[#1D3557]" />
                  Tài khoản & Đổi mật khẩu
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">Cập nhật mật khẩu đăng nhập hệ thống quản lý nhà trọ.</p>
              </div>

              {passwordMessage && (
                <div className={`p-3 rounded-2xl text-center text-xs font-bold border transition-all ${
                  passwordMessage.type === 'success' 
                    ? 'bg-emerald-50 border-emerald-100 text-emerald-800' 
                    : 'bg-rose-50 border-rose-100 text-rose-800'
                }`}>
                  {passwordMessage.text}
                </div>
              )}

              <div className="space-y-4 max-w-sm">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Mật khẩu mới</label>
                  <div className="relative">
                    <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Tối thiểu 6 ký tự"
                      className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Xác nhận mật khẩu mới</label>
                  <div className="relative">
                    <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu mới"
                      className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-4 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={passwordLoading}
                  className="flex items-center gap-1.5 px-6 py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-xs font-bold transition-all"
                >
                  <Lock className="h-4 w-4" />
                  {passwordLoading ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
                </button>
              </div>
            </form>
          )}

          {/* TAB 6: DATA SAO LUU */}
          {activeTab === 'data' && (
            <div className="space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-sm font-bold text-[#1D3557] uppercase tracking-wider flex items-center gap-2">
                  <Database className="h-4.5 w-4.5 text-slate-500" />
                  Quản lý & Sao lưu dữ liệu
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">Xuất tệp sao lưu lưu trữ trên máy cá nhân hoặc đặt lại các cài đặt hệ thống.</p>
              </div>

              <div className="space-y-4 bg-slate-50/50 p-5 rounded-2xl border border-slate-100">
                <h4 className="text-xs font-bold text-slate-800">1. Xuất cơ sở dữ liệu dự phòng</h4>
                <p className="text-[11px] text-slate-400">Tải xuống tệp lưu trữ cục bộ toàn bộ danh sách phòng trọ, khách thuê, hóa đơn và chi phí hiện tại dưới định dạng tệp tin JSON để nhập lại sau này khi cần.</p>
                <button
                  type="button"
                  onClick={handleExportData}
                  className="flex items-center gap-1.5 px-5 py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-xs font-bold shadow-sm transition-all"
                >
                  <Download className="h-4 w-4" />
                  Tải xuống tệp Sao lưu (JSON)
                </button>
              </div>

              <div className="space-y-4 bg-rose-50/10 p-5 rounded-2xl border border-rose-100/30">
                <h4 className="text-xs font-bold text-rose-800">2. Khôi phục cài đặt mặc định</h4>
                <p className="text-[11px] text-slate-400">Thao tác này sẽ xóa sạch các thiết lập tài khoản thanh toán và đơn giá tùy chỉnh hiện tại trên thiết bị, đưa toàn bộ cấu hình hệ thống về trạng thái mặc định của nhà trọ.</p>
                <button
                  type="button"
                  onClick={handleReset}
                  className="flex items-center gap-1.5 px-5 py-2.5 border border-rose-200 hover:bg-rose-50 text-rose-600 rounded-xl text-xs font-bold transition-all"
                >
                  <RefreshCw className="h-4 w-4 animate-hover" />
                  Khôi phục cấu hình gốc
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  )
}
