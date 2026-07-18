import React, { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { Plus, Search, Shield, Key, Trash2, RefreshCw, AlertCircle, CheckCircle2 } from 'lucide-react'

interface Account {
  id: string
  username: string
  password: string
  role: string
  target_id?: string
  display_name?: string
  created_at?: string
}

interface Zone {
  id: string
  name: string
}

export const AdminAccountsView: React.FC = () => {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [zones, setZones] = useState<Zone[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')

  // Modals state
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [staffName, setStaffName] = useState('')
  const [staffEmail, setStaffEmail] = useState('')
  const [selectedZoneId, setSelectedZoneId] = useState('')
  const [formRole, setFormRole] = useState<'staff' | 'admin'>('staff')
  const [adminUsername, setAdminUsername] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  const isCloudMode = localStorage.getItem('app_db_mode') === 'supabase'

  // Confirmation Modal State
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean
    title: string
    message: string
    type: 'success' | 'error' | 'warning'
    onConfirm?: () => void
  }>({
    isOpen: false,
    title: '',
    message: '',
    type: 'success'
  })

  async function loadData() {
    setLoading(true)
    try {
      if (isCloudMode) {
        const { data: profiles } = await supabase.from('app_profiles').select('*')
        const staffFromProfiles = (profiles || []).map((p: any) => ({
          id: p.id, username: p.email, password: '',
          role: p.role || 'admin', target_id: p.target_id || null,
          display_name: p.display_name || p.email, created_at: p.created_at,
        }))
        const { data: allFromAccounts } = await supabase.from('accounts').select('*').order('created_at', { ascending: false })
        const merged = [...staffFromProfiles]
        for (const acc of (allFromAccounts || [])) {
          if (!merged.find(m => m.id === acc.id || m.username === acc.username)) {
            merged.push(acc)
          }
        }
        setAccounts(merged)
      } else {
        const { data: accs } = await supabase.from('accounts').select('*').order('created_at', { ascending: false })
        setAccounts(accs || [])
      }

      const { data: zs } = await supabase.from('zones').select('id, name')
      setZones(zs || [])
    } catch (err) {
      console.error('Error loading accounts:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    window.addEventListener('refresh-active-view', loadData)
    return () => window.removeEventListener('refresh-active-view', loadData)
  }, [])

  function removeVietnameseAccents(str: string): string {
    return str
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/\s+/g, '')
      .toLowerCase();
  }

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault()
    if (formRole === 'staff') {
      if (!staffName.trim()) {
        setFormError('Vui lòng nhập tên nhân viên!')
        return
      }
      if (!selectedZoneId) {
        setFormError('Vui lòng chọn khu vực quản lý!')
        return
      }
    } else {
      if (!staffName.trim()) {
        setFormError('Vui lòng nhập họ và tên Admin!')
        return
      }
      if (!adminUsername.trim()) {
        setFormError('Vui lòng nhập tên đăng nhập Admin!')
        return
      }
    }

    setSubmitting(true)
    setFormError('')

    try {
      let username = ''
      let displayName = ''
      let targetId: string | null = null

      if (formRole === 'staff') {
        const zone = zones.find(z => z.id === selectedZoneId)
        const zoneClean = zone ? removeVietnameseAccents(zone.name) : 'khu'
        const nameClean = removeVietnameseAccents(staffName)
        username = isCloudMode ? staffEmail.trim() : `nhanvien${zoneClean}${nameClean}`
        displayName = `NV ${staffName} (${zone?.name})`
        targetId = selectedZoneId
      } else {
        username = adminUsername.trim()
        displayName = staffName.trim()
      }

      if (isCloudMode) {
        const defaultPassword = '123456'
        const sessionObj = JSON.parse(localStorage.getItem('ql_nhatro_session') || '{}')
        const currentAdminId = sessionObj.user?.id || null
        const { error } = await supabase.from('accounts').insert({
          id: `acc-${formRole}-${Date.now()}`,
          username, password: defaultPassword, role: formRole,
          target_id: targetId, display_name: displayName, owner_id: currentAdminId,
        })
        if (error) throw error
      } else {
        // Check if username already exists
        const { data: existing } = await supabase
          .from('accounts')
          .select('id')
          .eq('username', username)
          .limit(1)
          .maybeSingle()
        
        if (existing) {
          setFormError('Tên đăng nhập này đã tồn tại! Vui lòng chọn tên đăng nhập khác.')
          setSubmitting(false)
          return
        }

        const sessionObj = JSON.parse(localStorage.getItem('ql_nhatro_session') || '{}')
        const currentAdminId = sessionObj.user?.id || null

        const payload = {
          id: `acc-${formRole}-${Date.now()}`,
          username: username,
          password: '123456',
          role: formRole,
          target_id: targetId,
          display_name: displayName,
          owner_id: currentAdminId
        }

        const { error } = await supabase.from('accounts').insert(payload)
        if (error) throw error
      }

      setIsModalOpen(false)
      setStaffName('')
      setStaffEmail('')
      setAdminUsername('')
      setSelectedZoneId('')
      setFormRole('staff')
      await loadData()
      window.dispatchEvent(new Event('refresh-active-view'))

      setConfirmModal({
        isOpen: true,
        title: 'Tạo tài khoản thành công',
        message: `Đã tạo tài khoản ${formRole === 'admin' ? 'Admin' : 'nhân viên'}:\nTên đăng nhập: ${username}\nMật khẩu mặc định: 123456`,
        type: 'success'
      })
    } catch (err: any) {
      setFormError(err.message || 'Lỗi khi tạo tài khoản.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteAccount = async (id: string, name: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Xác nhận xóa tài khoản',
      message: `Bạn có chắc chắn muốn xóa tài khoản "${name}" khỏi hệ thống?`,
      type: 'warning',
      onConfirm: async () => {
        try {
          const { error } = await supabase.from('accounts').delete().eq('id', id)
          if (error) throw error
          await loadData()
          window.dispatchEvent(new Event('refresh-active-view'))
          setConfirmModal({
            isOpen: true,
            title: 'Đã xóa',
            message: 'Tài khoản đã được gỡ bỏ thành công.',
            type: 'success'
          })
        } catch (err: any) {
          console.error(err)
        }
      }
    })
  }

  const handleResetPassword = async (acc: Account) => {
    const defaultPassword = acc.role === 'tenant' ? acc.username : '123456'
    setConfirmModal({
      isOpen: true,
      title: 'Đặt lại mật khẩu',
      message: `Đặt lại mật khẩu cho tài khoản "${acc.display_name}" về mặc định: "${defaultPassword}"?`,
      type: 'warning',
      onConfirm: async () => {
        try {
          const { error } = await supabase.from('accounts').update({ password: defaultPassword }).eq('id', acc.id)
          if (error) throw error
          await loadData()
          window.dispatchEvent(new Event('refresh-active-view'))
          setConfirmModal({
            isOpen: true,
            title: 'Thành công',
            message: 'Đã khôi phục mật khẩu mặc định thành công.',
            type: 'success'
          })
        } catch (err: any) {
          console.error(err)
        }
      }
    })
  }

  const filteredAccounts = accounts.filter(acc => {
    const matchesSearch = 
      (acc.display_name?.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (acc.username.toLowerCase().includes(searchTerm.toLowerCase()))
    
    const matchesRole = roleFilter === 'all' ? true : acc.role === roleFilter
    return matchesSearch && matchesRole
  })

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#E1E2EC] pb-4 md:pb-6">
        <div>
          <h2 className="text-xl md:text-3xl font-extrabold text-[#1D3557] tracking-tight">Quản lý tài khoản truy cập</h2>
          <p className="text-xs md:text-sm text-slate-500 mt-0.5">Danh sách tài khoản hệ thống của Admin, Nhân viên khu vực và Khách thuê phòng.</p>
        </div>
        <button
          onClick={() => {
            setFormError('')
            setStaffEmail('')
            setIsModalOpen(true)
          }}
          className="flex items-center justify-center gap-1.5 px-3 py-2 md:px-5 md:py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-xs md:text-sm font-bold transition-all w-full md:w-auto shrink-0 whitespace-nowrap"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span className="md:hidden">Thêm tài khoản</span>
          <span className="hidden md:inline">Thêm tài khoản mới</span>
        </button>
      </div>

      {/* Filter and search bar */}
      <div className="bg-white p-4 rounded-3xl border border-slate-200/40 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between shadow-sm">
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo tên, tài khoản..."
            className="w-full pl-9 pr-4 py-2 border border-slate-100 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto w-full sm:w-auto shrink-0 pb-1 sm:pb-0 select-none scrollbar-none">
          {[
            { id: 'all', label: 'Tất cả' },
            { id: 'admin', label: 'Admin' },
            { id: 'staff', label: 'Nhân viên' },
            { id: 'tenant', label: 'Khách thuê' }
          ].map(role => (
            <button
              key={role.id}
              onClick={() => setRoleFilter(role.id)}
              className={`px-3 py-2 rounded-xl text-[10px] md:text-xs font-bold transition-all border whitespace-nowrap shrink-0 ${
                roleFilter === role.id
                  ? 'bg-[#1D3557] text-white border-[#1D3557]'
                  : 'bg-white text-slate-600 border-slate-200/40 hover:bg-slate-50'
              }`}
            >
              {role.label}
            </button>
          ))}
        </div>
      </div>

      {/* Accounts list table */}
      <div className="bg-white rounded-3xl border border-slate-200/40 shadow-sm overflow-hidden">
        {loading ? (
          <div className="text-center py-16 text-slate-400 text-sm font-semibold gap-2 flex items-center justify-center animate-pulse">
            <RefreshCw className="h-5 w-5 animate-spin" />
            Đang tải tài khoản...
          </div>
        ) : filteredAccounts.length === 0 ? (
          <div className="text-center py-16 text-slate-400 text-xs italic">
            Không tìm thấy tài khoản nào khớp với bộ lọc.
          </div>
        ) : (
          <div 
            className="overflow-x-auto cursor-grab active:cursor-grabbing select-none"
            onMouseDown={(e) => {
              const container = e.currentTarget;
              const startX = e.pageX - container.offsetLeft;
              const scrollLeft = container.scrollLeft;
              
              const handleMouseMove = (moveEvent: MouseEvent) => {
                const x = moveEvent.pageX - container.offsetLeft;
                const walk = (x - startX) * 1.5;
                container.scrollLeft = scrollLeft - walk;
              };
              
              const handleMouseUp = () => {
                document.removeEventListener('mousemove', handleMouseMove);
                document.removeEventListener('mouseup', handleMouseUp);
              };
              
              document.addEventListener('mousemove', handleMouseMove);
              document.addEventListener('mouseup', handleMouseUp);
            }}
          >
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-bold text-slate-500 uppercase bg-slate-50/80">
                  <th className="py-3.5 px-6 whitespace-nowrap">Tên hiển thị</th>
                  <th className="py-3.5 px-6 whitespace-nowrap">Tên đăng nhập (Username)</th>
                  <th className="py-3.5 px-6 whitespace-nowrap">Vai trò</th>
                  <th className="py-3.5 px-6 text-center whitespace-nowrap">Hành động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                {filteredAccounts.map(acc => {
                  const isAdmin = acc.role === 'admin'
                  return (
                    <tr key={acc.id} className="hover:bg-slate-50/50">
                      <td className="py-4 px-6 font-bold text-[#1D3557] whitespace-nowrap">{acc.display_name || 'Hệ thống'}</td>
                      <td className="py-4 px-6 font-mono font-bold text-slate-800 whitespace-nowrap">{acc.username}</td>
                      <td className="py-4 px-6 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-lg text-[9px] font-bold uppercase tracking-wider ${
                          acc.role === 'admin' 
                            ? 'bg-rose-50 text-rose-700' 
                            : acc.role === 'staff' 
                              ? 'bg-amber-50 text-amber-700' 
                              : 'bg-sky-50 text-sky-700'
                        }`}>
                          {acc.role === 'admin' ? 'Admin' : acc.role === 'staff' ? 'Nhân viên' : 'Khách thuê'}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => handleResetPassword(acc)}
                            className="p-1.5 text-slate-500 hover:text-[#4EA8DE] hover:bg-slate-100 rounded-lg transition-all"
                            title="Khôi phục mật khẩu mặc định"
                          >
                            <Key className="h-4 w-4" />
                          </button>
                          {!isAdmin && (
                            <button
                              onClick={() => handleDeleteAccount(acc.id, acc.display_name || acc.username)}
                              className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all"
                              title="Xóa tài khoản"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Account Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 border border-slate-100 shadow-2xl space-y-4">
            <h3 className="text-sm font-extrabold text-[#1D3557] uppercase tracking-wider flex items-center gap-2">
              <Shield className="h-5 w-5 text-[#4EA8DE]" />
              Thêm tài khoản truy cập mới
            </h3>

            {formError && (
              <div className="p-3 bg-rose-50 text-rose-800 text-xs font-semibold rounded-xl border border-rose-100 text-center">
                {formError}
              </div>
            )}

            <form onSubmit={handleCreateAccount} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600">Vai trò truy cập *</label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setFormRole('staff')}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all border ${
                      formRole === 'staff'
                        ? 'bg-[#1D3557] text-white border-[#1D3557]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Nhân viên khu vực
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormRole('admin')}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all border ${
                      formRole === 'admin'
                        ? 'bg-[#1D3557] text-white border-[#1D3557]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Admin quản trị
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600">
                  {formRole === 'staff' ? 'Họ và tên nhân viên *' : 'Họ và tên Admin *'}
                </label>
                <input
                  type="text"
                  required
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder={formRole === 'staff' ? 'Ví dụ: Nguyễn Văn A' : 'Ví dụ: Lê Thị B'}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-semibold"
                />
              </div>

              {isCloudMode && formRole === 'staff' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Email nhân viên *</label>
                  <input
                    type="email"
                    required
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    placeholder="nhanvien@email.com"
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-semibold"
                  />
                </div>
              )}

              {formRole === 'staff' ? (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Khu vực bàn giao quản lý *</label>
                  <select
                    required
                    value={selectedZoneId}
                    onChange={(e) => setSelectedZoneId(e.target.value)}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-white text-slate-800 font-semibold"
                  >
                    <option value="" disabled>-- Chọn Khu vực --</option>
                    {zones.map(z => (
                      <option key={z.id} value={z.id}>{z.name}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Tên đăng nhập (Email / Username) *</label>
                  <input
                    type="text"
                    required
                    value={adminUsername}
                    onChange={(e) => setAdminUsername(e.target.value)}
                    placeholder="Ví dụ: admin2@example.com"
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-semibold"
                  />
                </div>
              )}

              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-150 space-y-1.5 text-[10px] text-slate-500 font-medium">
                <p className="font-bold uppercase text-slate-600">Thông tin mặc định của tài khoản:</p>
                {formRole === 'staff' ? (
                  isCloudMode ? (
                    <>
                      <p>• Tên đăng nhập: <span className="font-bold text-slate-700">email bạn nhập ở trên</span></p>
                      <p>• Mật khẩu mặc định: <span className="font-bold text-slate-700">123456</span></p>
                    </>
                  ) : (
                    <>
                      <p>• Tên đăng nhập: <span className="font-bold text-slate-700">nhanvien + (tên khu) + (tên nhân viên)</span> (viết liền không dấu)</p>
                      <p>• Mật khẩu mặc định: <span className="font-bold text-slate-700">123456</span></p>
                    </>
                  )
                ) : (
                  <>
                    <p>• Tên đăng nhập: <span className="font-bold text-slate-700">tên đăng nhập bạn nhập ở trên</span></p>
                    <p>• Mật khẩu mặc định: <span className="font-bold text-slate-700">123456</span></p>
                  </>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-250 rounded-xl text-slate-600 hover:bg-slate-50 text-xs font-semibold"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-xs font-bold shadow-sm"
                >
                  Tạo tài khoản
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialog Modal */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
          <div className="bg-white rounded-[24px] w-full max-w-sm shadow-2xl border border-slate-150 p-6 space-y-4 text-center">
            {confirmModal.type === 'success' ? (
              <div className="w-12 h-12 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-500 mx-auto">
                <CheckCircle2 className="h-6 w-6" />
              </div>
            ) : confirmModal.type === 'error' ? (
              <div className="w-12 h-12 bg-rose-50 rounded-full flex items-center justify-center text-rose-500 mx-auto">
                <AlertCircle className="h-6 w-6" />
              </div>
            ) : (
              <div className="w-12 h-12 bg-amber-50 rounded-full flex items-center justify-center text-amber-500 mx-auto">
                <AlertCircle className="h-6 w-6" />
              </div>
            )}
            <div className="space-y-1">
              <h3 className="font-extrabold text-sm text-[#1D3557] uppercase tracking-wider">{confirmModal.title}</h3>
              <p className="text-xs text-slate-500 font-semibold leading-relaxed whitespace-pre-line">{confirmModal.message}</p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              {confirmModal.onConfirm ? (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                    className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-full text-xs font-bold transition-all"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirmModal.onConfirm) confirmModal.onConfirm()
                      setConfirmModal(prev => ({ ...prev, isOpen: false }))
                    }}
                    className={`px-6 py-2.5 text-white rounded-full text-xs font-bold transition-all shadow-md ${
                      confirmModal.type === 'success' 
                        ? 'bg-emerald-600 hover:bg-emerald-700' 
                        : confirmModal.type === 'error' 
                          ? 'bg-rose-600 hover:bg-rose-700' 
                          : 'bg-amber-600 hover:bg-amber-700'
                    }`}
                  >
                    Xác nhận
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                  className="px-8 py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-full text-xs font-bold transition-all shadow-md"
                >
                  Đồng ý
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
