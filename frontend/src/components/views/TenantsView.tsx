import React, { useEffect, useState } from 'react'
import { Plus, Search, Eye, Receipt, User, ArrowLeft, ChevronRight, FileText, Download, ArrowRight, ShieldCheck, Edit, Trash2, AlertCircle, Loader2, Check, Home } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { TenantFormModal } from '../modals/TenantFormModal'

interface Tenant {
  id: string
  full_name: string
  phone: string
  id_card: string
  id_card_date?: string
  id_card_place?: string
  hometown?: string
  occupation?: string
  avatar_url?: string
  created_at?: string
  room_name?: string
  start_date?: string
  status?: string
  gender?: string
  birth_year?: string
  permanent_address?: string
  reason?: string
  arrival_date?: string
  departure_date?: string
}

export const TenantsView: React.FC<{ onSelectBilling?: (tenantId: string) => void }> = ({ onSelectBilling }) => {
  const [tenants, setTenants] = useState<Tenant[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')

  // Tenant details view state
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null)
  const [activeTenantContract, setActiveTenantContract] = useState<any | null>(null)
  const [activeTenantInvoices, setActiveTenantInvoices] = useState<any[]>([])
  const [loadingTenantDetails, setLoadingTenantDetails] = useState(false)

  // Form Modal state
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create')
  const [editingTenantId, setEditingTenantId] = useState<string | null>(null)

  // Custom Confirmation Dialog State
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean
    title: string
    message: string
    showCancel?: boolean
    type?: 'success' | 'error' | 'warning' | 'danger'
    onConfirm: () => void
  }>({
    isOpen: false,
    title: '',
    message: '',
    showCancel: true,
    type: 'warning',
    onConfirm: () => {}
  })

  async function loadTenants() {
    setLoading(true)
    try {
      const { data: tenantsData } = await supabase.from('tenants').select('*, rooms(name)')
      
      if (tenantsData) {
        const loadedTenants = tenantsData.map((tenant: any) => {
          return {
            ...tenant,
            room_name: tenant.rooms?.name || 'Chưa nhận phòng',
            start_date: tenant.contracts?.start_date || 'N/A',
            status: tenant.contracts?.id ? 'active' : 'inactive',
          }
        })
        setTenants(loadedTenants)
      }
    } catch (error) {
      console.error('Error loading tenants:', error)
    } finally {
      setLoading(false)
    }
  }

  async function loadTenantDetails(tenantId: string) {
    setLoadingTenantDetails(true)
    try {
      const { data: contractData } = await supabase
        .from('contracts')
        .select('*, rooms(*)')
        .eq('tenant_id', tenantId)
        .eq('status', 'active')
        .limit(1)
        .maybeSingle()

      setActiveTenantContract(contractData)

      const { data: invoicesData } = await supabase
        .from('invoices')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('billing_month', { ascending: false })

      setActiveTenantInvoices(invoicesData || [])
    } catch (error) {
      console.error('Error loading tenant details:', error)
    } finally {
      setLoadingTenantDetails(false)
    }
  }

  useEffect(() => {
    loadTenants()
    window.addEventListener('refresh-active-view', loadTenants)
    return () => window.removeEventListener('refresh-active-view', loadTenants)
  }, [])

  useEffect(() => {
    if (selectedTenantId) {
      loadTenantDetails(selectedTenantId)
    }
  }, [selectedTenantId])

  const handleOpenCreateModal = () => {
    setModalMode('create')
    setEditingTenantId(null)
    setIsModalOpen(true)
  }

  const handleOpenEditModal = (tenant: Tenant) => {
    setModalMode('edit')
    setEditingTenantId(tenant.id)
    setIsModalOpen(true)
  }

  const handleDeleteTenant = async (tenantId: string, name: string) => {
    const tenant = tenants.find(t => t.id === tenantId)
    if (tenant && tenant.status === 'active') {
      setConfirmModal({
        isOpen: true,
        title: 'Không thể xóa khách thuê',
        message: `Khách thuê ${name} hiện đang có hợp đồng thuê hoạt động. Vui lòng thanh lý hoặc kết thúc hợp đồng thuê trước khi xóa hồ sơ khách thuê.`,
        showCancel: false,
        type: 'error',
        onConfirm: () => {}
      })
      return
    }

    setConfirmModal({
      isOpen: true,
      title: 'Xác nhận xóa khách thuê',
      message: `Bạn có chắc chắn muốn xóa hồ sơ khách thuê ${name} không? Hành động này không thể hoàn tác.`,
      showCancel: true,
      type: 'warning',
      onConfirm: async () => {
        try {
          const { error } = await supabase.from('tenants').delete().eq('id', tenantId)
          if (error) {
            setConfirmModal({
              isOpen: true,
              title: 'Không thể xóa',
              message: `Không thể xóa khách thuê này.\nChi tiết: ${error.message || 'Dữ liệu ràng buộc trong hóa đơn/hợp đồng cũ.'}`,
              showCancel: false,
              type: 'error',
              onConfirm: () => {}
            })
            console.error(error)
          } else {
            await loadTenants()
            setSelectedTenantId(null)
            setConfirmModal({
              isOpen: true,
              title: 'Xóa thành công',
              message: `Đã xóa hồ sơ khách thuê ${name} thành công.`,
              showCancel: false,
              type: 'success',
              onConfirm: () => {}
            })
          }
        } catch (err: any) {
          setConfirmModal({
            isOpen: true,
            title: 'Lỗi hệ thống',
            message: err.message || 'Lỗi không xác định',
            showCancel: false,
            type: 'error',
            onConfirm: () => {}
          })
        }
      }
    })
  }

  const handleExportExcel = async () => {
    const pywebview = (window as any).pywebview
    if (pywebview && pywebview.api && pywebview.api.export_tenants_excel) {
      const res = await pywebview.api.export_tenants_excel()
      if (res.status === 'success') {
        setConfirmModal({
          isOpen: true,
          title: 'Xuất file thành công',
          message: `Đã lưu danh sách đăng ký tạm trú tại:\n${res.path}`,
          showCancel: false,
          type: 'success',
          onConfirm: () => {}
        })
      } else if (res.error) {
        setConfirmModal({
          isOpen: true,
          title: 'Lỗi xuất file',
          message: `Không thể xuất báo cáo tạm trú.\nChi tiết: ${res.error}`,
          showCancel: false,
          type: 'error',
          onConfirm: () => {}
        })
      }
    } else {
      alert('Chức năng xuất file chỉ khả dụng khi chạy ứng dụng Desktop qua Pywebview.')
    }
  }

  const filteredTenants = tenants.filter(t => {
    const matchesSearch = 
      (t.full_name || '').toLowerCase().includes(searchTerm.toLowerCase()) || 
      (t.phone || '').includes(searchTerm) ||
      (t.room_name || '').toLowerCase().includes(searchTerm.toLowerCase())
      
    if (!matchesSearch) return false
    
    if (statusFilter === 'all') return true
    if (statusFilter === 'active') return t.status === 'active'
    if (statusFilter === 'inactive') return t.status === 'inactive'
    return true
  })

  const currentTenant = tenants.find(t => t.id === selectedTenantId)

  const formatContractDate = (dateStr: any) => {
    if (!dateStr || dateStr === 'N/A') return 'N/A'
    try {
      const d = new Date(dateStr)
      if (isNaN(d.getTime())) return 'N/A'
      return d.toLocaleDateString('vi-VN')
    } catch {
      return 'N/A'
    }
  }

  return (
    <div className="space-y-8">
      {selectedTenantId && currentTenant ? (
        // ================= TENANT DETAILS VIEW =================
        <div className="space-y-8 animate-fadeIn">
          {/* Breadcrumbs & Title */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <nav className="flex items-center gap-2 text-slate-400 mb-2">
                <button onClick={() => setSelectedTenantId(null)} className="font-semibold text-xs uppercase tracking-wider hover:text-primary transition-colors">
                  Khách thuê
                </button>
                <ChevronRight className="h-3 w-3 text-slate-300" />
                <span className="font-semibold text-xs uppercase tracking-wider text-primary">
                  Chi tiết Khách thuê
                </span>
              </nav>
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setSelectedTenantId(null)}
                  className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-900 transition-colors"
                  title="Quay lại"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <h2 className="text-3xl font-extrabold text-[#1D3557] tracking-tight">{currentTenant.full_name || 'Chưa đặt tên'}</h2>
                <span className={`inline-flex px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border ${
                  currentTenant.status === 'active'
                    ? 'bg-sky-50 text-[#4EA8DE] border-sky-200'
                    : 'bg-slate-50 text-slate-500 border-slate-200'
                }`}>
                  {currentTenant.status === 'active' ? 'Đang hoạt động' : 'Đã thanh lý'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 font-semibold">Mã khách thuê: #TS-{(currentTenant.id || '').slice(0, 8).toUpperCase()}</p>
            </div>
            <div className="flex items-center gap-3">
              <button 
                onClick={() => handleOpenEditModal(currentTenant)}
                className="flex items-center gap-2 px-5 py-2.5 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 font-semibold text-sm rounded-xl transition-all shadow-sm"
              >
                <Edit className="h-4 w-4" />
                Chỉnh sửa hồ sơ
              </button>
              <button 
                onClick={() => handleDeleteTenant(currentTenant.id, currentTenant.full_name)}
                className="flex items-center gap-2 px-5 py-2.5 bg-white border border-rose-200 hover:border-rose-300 text-rose-600 hover:bg-rose-50 font-semibold text-sm rounded-xl transition-all shadow-sm"
              >
                <Trash2 className="h-4 w-4" />
                Xóa hồ sơ
              </button>
              <button 
                onClick={() => setSelectedTenantId(null)}
                className="flex items-center gap-2 px-5 py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white font-semibold text-sm rounded-xl transition-all shadow-md shadow-[#1D3557]/10"
              >
                Quay lại danh sách
              </button>
            </div>
          </div>

          {/* Bento Layout */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            {/* Left Column: Tenant Bio Card */}
            <div className="md:col-span-5 space-y-6">
              <section className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm">
                <div className="relative w-32 h-32 mx-auto mb-6">
                  {currentTenant.avatar_url ? (
                    <img 
                      src={currentTenant.avatar_url} 
                      alt={currentTenant.full_name || ''} 
                      className="w-full h-full rounded-2xl bg-slate-50 border border-slate-100 object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-slate-100 rounded-2xl border border-slate-100 flex items-center justify-center text-slate-400">
                      <User className="h-12 w-12" />
                    </div>
                  )}
                  <div className="absolute -bottom-2 -right-2 bg-sky-50 text-[#4EA8DE] p-2 rounded-lg border border-sky-100">
                    <ShieldCheck className="h-4.5 w-4.5" />
                  </div>
                </div>

                <div className="space-y-4 border-t border-slate-100 pt-6">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Giới tính</label>
                      <p className="font-semibold text-sm text-slate-800">{currentTenant.gender || 'Nam'}</p>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Năm sinh</label>
                      <p className="font-semibold text-sm text-slate-800">{currentTenant.birth_year || 'Chưa cập nhật'}</p>
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Số điện thoại</label>
                    <p className="font-semibold text-sm text-slate-800">{currentTenant.phone || 'Chưa cập nhật'}</p>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Số CCCD</label>
                    <p className="font-semibold text-sm text-slate-800">{currentTenant.id_card || 'Chưa cập nhật'}</p>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Quê quán</label>
                    <p className="font-semibold text-sm text-slate-800">{currentTenant.hometown || 'Chưa cập nhật'}</p>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Nơi đăng ký hộ khẩu thường trú</label>
                    <p className="font-semibold text-sm text-slate-800">{currentTenant.permanent_address || 'Chưa cập nhật'}</p>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Nghề nghiệp</label>
                    <p className="font-semibold text-sm text-slate-800">{currentTenant.occupation || 'Chưa cập nhật'}</p>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Lý do tạm trú</label>
                    <p className="font-semibold text-sm text-slate-800">{currentTenant.reason || 'Thuê nhà để ở'}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Ngày đến tạm trú</label>
                      <p className="font-semibold text-sm text-slate-800">{formatContractDate(currentTenant.arrival_date)}</p>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Ngày đi tạm trú</label>
                      <p className="font-semibold text-sm text-slate-800">{formatContractDate(currentTenant.departure_date)}</p>
                    </div>
                  </div>
                </div>
              </section>
            </div>

            {/* Right Column: Property & Lease Stats */}
            <div className="md:col-span-7 space-y-6">
              {/* Skyline Tower, Apt 402 style property link card */}
              {loadingTenantDetails ? (
                <div className="p-6 bg-slate-50 rounded-3xl border border-slate-200/80 flex items-center justify-center py-12">
                  <Loader2 className="h-6 w-6 animate-spin text-[#1D3557]" />
                </div>
              ) : currentTenant.status === 'active' && activeTenantContract ? (
                <section className="bg-[#1D3557] text-white rounded-3xl p-6 flex flex-col md:flex-row items-center gap-6 relative overflow-hidden">
                  <div className="relative z-10 w-full md:w-48 h-32 rounded-2xl bg-white/10 overflow-hidden shrink-0 flex items-center justify-center">
                    {activeTenantContract.rooms?.image_url ? (
                      <img src={activeTenantContract.rooms.image_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <Home className="h-12 w-12 text-white/20" />
                    )}
                  </div>
                  <div className="relative z-10 flex-1 space-y-3">
                    <div>
                      <h3 className="text-xl font-extrabold">Phòng {activeTenantContract.rooms?.name}</h3>
                      <p className="text-xs text-white/60">Elite Residence Apartment</p>
                    </div>
                    <div className="flex gap-8">
                      <div>
                        <p className="text-[10px] text-white/40 uppercase tracking-widest font-semibold">Giá thuê</p>
                        <p className="text-base font-extrabold font-mono text-[#70c7ff]">
                          {Number(activeTenantContract.rooms?.rent_price || 0).toLocaleString('vi-VN')}đ
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-white/40 uppercase tracking-widest font-semibold">Tiền cọc hợp đồng</p>
                        <p className="text-base font-extrabold font-mono text-white">
                          {Number(activeTenantContract.deposit || 0).toLocaleString('vi-VN')}đ
                        </p>
                      </div>
                    </div>
                  </div>
                  {/* Decorative circle */}
                  <div className="absolute -right-8 -bottom-8 w-32 h-32 bg-[#4EA8DE] opacity-10 rounded-full blur-3xl"></div>
                </section>
              ) : (
                <section className="bg-slate-50 border border-dashed border-slate-200 text-slate-500 rounded-3xl p-6 flex items-center justify-center py-12 text-center">
                  <div>
                    <User className="h-10 w-10 text-slate-300 mx-auto mb-2" />
                    <h5 className="font-bold text-sm text-slate-700">Chưa có hợp đồng thuê hoạt động</h5>
                    <p className="text-xs text-slate-400 mt-1">Khách thuê này hiện chưa nhận phòng trọ nào.</p>
                  </div>
                </section>
              )}

              {/* Lease Progress & Quick Stats */}
              {currentTenant.status === 'active' && activeTenantContract && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <section className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm">
                    <h3 className="font-bold text-sm text-slate-900 mb-4 font-body-sm">Tiến trình hợp đồng</h3>
                    <div className="space-y-4">
                      <div className="relative pt-1">
                        <div className="flex mb-2 items-center justify-between">
                          <div>
                            <span className="text-[10px] font-bold inline-block py-1 px-2.5 uppercase rounded-full text-[#1D3557] bg-slate-100">
                              Đang diễn ra
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-xs font-bold text-[#4EA8DE]">
                              66%
                            </span>
                          </div>
                        </div>
                        <div className="overflow-hidden h-2 mb-4 text-xs flex rounded bg-slate-100">
                          <div className="shadow-none flex flex-col text-center whitespace-nowrap text-white justify-center bg-[#4EA8DE] transition-all duration-500" style={{width: '66%'}}></div>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4 text-xs">
                        <div className="p-3 bg-slate-50/50 rounded-xl border border-slate-100">
                          <p className="text-[10px] font-bold text-slate-400 uppercase mb-0.5">Ngày bắt đầu</p>
                          <p className="font-bold text-slate-800">{formatContractDate(activeTenantContract.start_date)}</p>
                        </div>
                        <div className="p-3 bg-slate-50/50 rounded-xl border border-slate-100">
                          <p className="text-[10px] font-bold text-slate-400 uppercase mb-0.5">Ngày kết thúc</p>
                          <p className="font-bold text-slate-800">{formatContractDate(activeTenantContract.end_date)}</p>
                        </div>
                      </div>
                    </div>
                  </section>

                  <section className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm">
                    <h3 className="font-bold text-sm text-slate-900 mb-4 font-body-sm">Đánh giá & Chỉ số</h3>
                    <div className="space-y-3 text-xs">
                      <div className="flex items-center justify-between py-2 border-b border-slate-100">
                        <span className="text-slate-500">Số lần yêu cầu sửa chữa</span>
                        <span className="font-bold text-slate-800">02 lần</span>
                      </div>
                      <div className="flex items-center justify-between py-2 border-b border-slate-100">
                        <span className="text-slate-500">Độ tin cậy thanh toán</span>
                        <span className="font-bold text-emerald-600">Rất tốt (Excellent)</span>
                      </div>
                      <div className="flex items-center justify-between py-2">
                        <span className="text-slate-500">Đăng ký tạm trú</span>
                        <span className="font-bold text-slate-800">{currentTenant.arrival_date ? 'Đã hoàn tất khai báo' : 'Chưa khai báo'}</span>
                      </div>
                    </div>
                  </section>
                </div>
              )}

              {/* Payment History Table */}
              <section className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
                <div className="px-6 py-4 flex items-center justify-between border-b border-slate-100">
                  <h3 className="font-bold text-base text-slate-900 font-body-sm">Lịch sử đóng tiền phòng</h3>
                  <button className="text-xs font-bold text-[#4EA8DE] hover:underline flex items-center gap-1">
                    Xem chi tiết sổ cái
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="overflow-x-auto">
                  {activeTenantInvoices.length > 0 ? (
                    <table className="w-full text-left text-sm text-slate-600">
                      <thead className="bg-slate-50/50 text-slate-400">
                        <tr>
                          <th className="px-6 py-3 font-semibold text-xs uppercase tracking-wider">Hóa đơn</th>
                          <th className="px-6 py-3 font-semibold text-xs uppercase tracking-wider">Kỳ hóa đơn</th>
                          <th className="px-6 py-3 font-semibold text-xs uppercase tracking-wider">Tổng tiền</th>
                          <th className="px-6 py-3 font-semibold text-xs uppercase tracking-wider">Trạng thái</th>
                          <th className="px-6 py-3 font-semibold text-xs uppercase tracking-wider text-right">Tải về</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeTenantInvoices.map((inv) => (
                          <tr key={inv.id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="px-6 py-4 font-semibold text-[#1D3557]">INV-{(inv.billing_month || '').replace('-', '')}</td>
                            <td className="px-6 py-4 text-xs font-medium text-slate-500">Tháng {inv.billing_month || 'N/A'}</td>
                            <td className="px-6 py-4 font-bold text-slate-800 font-mono">
                              {Number(inv.total_amount || 0).toLocaleString('vi-VN')}đ
                            </td>
                            <td className="px-6 py-4">
                              <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                inv.status === 'paid'
                                  ? 'bg-emerald-50 text-emerald-600'
                                  : 'bg-rose-50 text-rose-500'
                              }`}>
                                {inv.status === 'paid' ? 'Đã đóng' : 'Chưa đóng'}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-right">
                              <button className="p-1.5 text-slate-400 hover:text-primary rounded-lg transition-colors">
                                <Download className="h-4.5 w-4.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <div className="text-center py-12 text-slate-400 text-xs italic bg-slate-50/20">
                      Chưa ghi nhận hóa đơn thanh toán nào từ khách thuê này.
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>
        </div>
      ) : (
        // ================= MAIN TENANTS LIST VIEW =================
        <div className="space-y-8 animate-fadeIn">
          {/* View Header */}
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-3xl font-extrabold text-[#1D3557] tracking-tight">Quản lý Khách thuê</h2>
              <p className="text-slate-500 mt-1">Danh sách hồ sơ khách thuê trọ và các thông tin liên lạc liên quan</p>
            </div>
            <div className="flex items-center gap-3">
              <button 
                onClick={handleExportExcel}
                className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold transition-all duration-200 shadow-sm"
                title="Xuất file Excel theo chuẩn Công an để khai báo"
              >
                <FileText className="h-4 w-4" />
                Xuất danh sách tạm trú (Công an)
              </button>
              <button 
                onClick={handleOpenCreateModal}
                className="flex items-center gap-2 px-4 py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-sm font-semibold transition-all duration-200"
              >
                <Plus className="h-4 w-4" />
                Thêm khách thuê mới
              </button>
            </div>
          </div>

          {/* Bento Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tổng số khách thuê</p>
                <p className="text-2xl font-extrabold text-slate-800">{tenants.length}</p>
              </div>
              <div className="h-10 w-10 bg-slate-50 text-slate-500 border border-slate-100 rounded-xl flex items-center justify-center">
                <User className="h-5 w-5" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Đang thuê</p>
                <p className="text-2xl font-extrabold text-[#4EA8DE]">{tenants.filter(t => t.status === 'active').length}</p>
              </div>
              <div className="h-10 w-10 bg-sky-50 text-[#4EA8DE] border border-sky-100 rounded-xl flex items-center justify-center">
                <Check className="h-5 w-5" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Đã rời đi</p>
                <p className="text-2xl font-extrabold text-slate-500">{tenants.filter(t => t.status === 'inactive').length}</p>
              </div>
              <div className="h-10 w-10 bg-slate-50 text-slate-500 border border-slate-100 rounded-xl flex items-center justify-center">
                <Trash2 className="h-5 w-5" />
              </div>
            </div>
          </div>

          {/* Filter Bar & Search */}
          <div className="flex flex-col lg:flex-row lg:items-center gap-4 bg-white p-4 rounded-xl border border-slate-200/80 shadow-[0_5px_15px_rgba(0,0,0,0.01)]">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm kiếm khách thuê theo tên, số điện thoại, số phòng..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-slate-200/80 rounded-lg text-sm focus:outline-none focus:border-[#4EA8DE] focus:ring-1 focus:ring-[#4EA8DE] transition-all bg-slate-50/30"
              />
            </div>
            
            {/* Stateful detailed filter buttons */}
            <div className="flex items-center flex-wrap gap-2 text-xs font-semibold">
              <button 
                onClick={() => setStatusFilter('all')}
                className={`px-3.5 py-2 rounded-lg transition-all ${statusFilter === 'all' ? 'bg-[#1D3557] text-white shadow-sm' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'}`}
              >
                Tất cả ({tenants.length})
              </button>
              <button 
                onClick={() => setStatusFilter('active')}
                className={`px-3.5 py-2 rounded-lg transition-all ${statusFilter === 'active' ? 'bg-[#1D3557] text-white shadow-sm' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'}`}
              >
                Đang thuê ({tenants.filter(t => t.status === 'active').length})
              </button>
              <button 
                onClick={() => setStatusFilter('inactive')}
                className={`px-3.5 py-2 rounded-lg transition-all ${statusFilter === 'inactive' ? 'bg-[#1D3557] text-white shadow-sm' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'}`}
              >
                Đã rời đi ({tenants.filter(t => t.status === 'inactive').length})
              </button>
            </div>
          </div>

          {/* Tenants Table inside container */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_10px_30px_rgba(0,0,0,0.02)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm text-slate-600">
                <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-4">Họ và tên</th>
                    <th className="px-6 py-4">Số điện thoại</th>
                    <th className="px-6 py-4">Số CCCD</th>
                    <th className="px-6 py-4">Phòng đang thuê</th>
                    <th className="px-6 py-4">Ngày bắt đầu ở</th>
                    <th className="px-6 py-4">Trạng thái</th>
                    <th className="px-6 py-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-slate-400">Đang tải hồ sơ khách thuê...</td>
                    </tr>
                  ) : filteredTenants.length > 0 ? (
                    filteredTenants.map((tenant) => (
                      <tr key={tenant.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-6 py-4 flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-500 font-semibold">
                            {tenant.avatar_url ? (
                              <img src={tenant.avatar_url} alt="" className="h-full w-full rounded-full object-cover" />
                            ) : (
                              <User className="h-4 w-4" />
                            )}
                          </div>
                          <span className="font-semibold text-slate-800">{tenant.full_name}</span>
                        </td>
                        <td className="px-6 py-4 font-mono">{tenant.phone}</td>
                        <td className="px-6 py-4 font-mono">{tenant.id_card}</td>
                        <td className="px-6 py-4">
                          <span className="px-2 py-1 bg-slate-50 rounded-lg border border-slate-100 text-slate-700 font-semibold font-mono">
                            {tenant.room_name}
                          </span>
                        </td>
                        <td className="px-6 py-4 font-mono text-slate-500">{tenant.start_date}</td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${
                              tenant.status === 'active'
                                ? 'bg-sky-50 text-[#4EA8DE]'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {tenant.status === 'active' ? 'Đang hoạt động' : 'Đã thanh lý'}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right space-x-2">
                          <button 
                            onClick={() => setSelectedTenantId(tenant.id)}
                            className="p-1.5 text-slate-400 hover:text-[#1D3557] rounded-lg hover:bg-slate-50 transition-colors" 
                            title="Xem chi tiết"
                          >
                            <Eye className="h-4.5 w-4.5" />
                          </button>
                          <button 
                            onClick={() => onSelectBilling && onSelectBilling(tenant.id)}
                            className="p-1.5 text-slate-400 hover:text-[#4EA8DE] rounded-lg hover:bg-slate-50 transition-colors" 
                            title="Tính tiền phòng"
                          >
                            <Receipt className="h-4.5 w-4.5" />
                          </button>
                          <button 
                            onClick={() => handleDeleteTenant(tenant.id, tenant.full_name)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-50 transition-colors" 
                            title="Xóa hồ sơ"
                          >
                            <Trash2 className="h-4.5 w-4.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-slate-400">Không tìm thấy khách thuê nào phù hợp.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Edit/Create Tenant Modal */}
      <TenantFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={async () => {
          await loadTenants()
          if (selectedTenantId && editingTenantId === selectedTenantId) {
            await loadTenantDetails(selectedTenantId)
          }
          setConfirmModal({
            isOpen: true,
            title: modalMode === 'create' ? 'Thêm thành công' : 'Cập nhật thành công',
            message: modalMode === 'create' 
              ? 'Đã thêm khách thuê mới vào hệ thống thành công.'
              : 'Đã cập nhật hồ sơ khách thuê thành công.',
            showCancel: false,
            type: 'success',
            onConfirm: () => {}
          })
        }}
        mode={modalMode}
        editingTenantId={editingTenantId}
      />
      {/* Custom Confirmation Modal */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-backdrop-in">
          <div className="bg-white rounded-3xl w-full max-w-sm shadow-2xl border border-slate-100 p-6 space-y-4 animate-content-in text-center">
            {confirmModal.type === 'success' ? (
              <div className="w-12 h-12 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-500 mx-auto">
                <Check className="h-6 w-6" />
              </div>
            ) : (
              <div className="w-12 h-12 bg-rose-50 rounded-full flex items-center justify-center text-rose-500 mx-auto">
                <AlertCircle className="h-6 w-6" />
              </div>
            )}
            <div className="space-y-1">
              <h3 className="font-bold text-lg text-slate-900">{confirmModal.title}</h3>
              <p className="text-sm text-slate-500 whitespace-pre-line">{confirmModal.message}</p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              {confirmModal.showCancel !== false && (
                <button
                  type="button"
                  onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 text-sm font-semibold transition-colors"
                >
                  Hủy bỏ
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  confirmModal.onConfirm()
                  setConfirmModal(prev => ({ ...prev, isOpen: false }))
                }}
                className={`px-5 py-2 text-white rounded-xl text-sm font-semibold transition-all shadow-md ${
                  confirmModal.type === 'success'
                    ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/10'
                    : 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/10'
                }`}
              >
                {confirmModal.showCancel === false ? 'Đã hiểu' : 'Xác nhận'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
