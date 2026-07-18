import React, { useEffect, useState } from 'react'
import { Plus, Search, Eye, Receipt, User, ArrowLeft, ChevronRight, FileText, Download, ShieldCheck, Edit, Trash2, AlertCircle, Loader2, Check, Home, X, Calendar, CreditCard, DollarSign, CheckCircle2, Clock } from 'lucide-react'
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
  room_count?: number
  start_date?: string
  status?: string
  gender?: string
  birth_year?: string
  permanent_address?: string
  reason?: string
  arrival_date?: string
  departure_date?: string
  hasOverdueInvoice?: boolean
}

export const TenantsView: React.FC<{ onSelectBilling?: (tenantId: string) => void }> = ({ onSelectBilling }) => {
  const [tenants, setTenants] = useState<Tenant[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')

  // Tenant details view state
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null)
  const [activeTenantContracts, setActiveTenantContracts] = useState<any[]>([])
  const [activeTenantInvoices, setActiveTenantInvoices] = useState<any[]>([])
  const [loadingTenantDetails, setLoadingTenantDetails] = useState(false)

  // Form Modal state
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create')
  const [editingTenantId, setEditingTenantId] = useState<string | null>(null)

  // Selected invoice for detail modal (inside tenant detail view)
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null)
  const [isInvoiceDetailOpen, setIsInvoiceDetailOpen] = useState(false)
  const [updatingInvoiceStatus, setUpdatingInvoiceStatus] = useState(false)
  const [invoiceModalMessage, setInvoiceModalMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [invoicePaymentMethod, setInvoicePaymentMethod] = useState<'transfer' | 'cash'>('transfer')
  const [invoiceAmountPaidInput, setInvoiceAmountPaidInput] = useState('')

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
      const { data: tenantsData } = await supabase.from('tenants').select('*')
      const { data: contractsData } = await supabase
        .from('contracts')
        .select('*, rooms(name)')
        .eq('status', 'active')
      const { data: invoicesData } = await supabase
        .from('invoices')
        .select('id, tenant_id, status, created_at, total_amount, amount_paid')
        .neq('status', 'paid')

      // Helper function to check if invoice is overdue (created more than 5 days ago and not paid)
      const isInvoiceOverdue = (inv: any) => {
        if (!inv.created_at) return false
        try {
          const created = new Date(inv.created_at)
          const now = new Date()
          const diffTime = Math.abs(now.getTime() - created.getTime())
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
          return diffDays >= 5
        } catch (e) {
          return false
        }
      }

      if (tenantsData) {
        const loadedTenants = tenantsData.map((tenant: any) => {
          const activeContracts = (contractsData || []).filter((c: any) => c.tenant_id === tenant.id)
          const roomNames = activeContracts.map((c: any) => c?.rooms?.name).filter(Boolean)
          
          // Check if this tenant has any unpaid & overdue invoice
          const tenantUnpaidInvoices = (invoicesData || []).filter((inv: any) => inv.tenant_id === tenant.id)
          const hasOverdue = tenantUnpaidInvoices.some(inv => isInvoiceOverdue(inv))

          return {
            ...tenant,
            room_name: roomNames.length > 0 ? roomNames.join(', ') : 'Chưa nhận phòng',
            room_count: roomNames.length,
            start_date: activeContracts.length > 0 ? activeContracts[0]?.start_date : 'N/A',
            status: activeContracts.length > 0 ? 'active' : 'inactive',
            hasOverdueInvoice: hasOverdue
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
      const { data: contractsData } = await supabase
        .from('contracts')
        .select('*, rooms(*)')
        .eq('tenant_id', tenantId)
        .eq('status', 'active')

      setActiveTenantContracts(contractsData || [])

      const { data: invoicesData } = await supabase
        .from('invoices')
        .select('*, rooms(name), tenants(full_name, phone)')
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

  // Renewal Modal state
  const [isRenewalOpen, setIsRenewalOpen] = useState(false)
  const [renewingContract, setRenewingContract] = useState<any | null>(null)
  const [renewalMonths, setRenewalMonths] = useState<number>(6)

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
          await supabase.from('contracts').delete().eq('tenant_id', tenantId)
          await supabase.from('invoices').delete().eq('tenant_id', tenantId)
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
            window.dispatchEvent(new Event('refresh-active-view'))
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
      try {
        // Fetch data from Supabase (works in both online and desktop mode)
        const { data: tenants } = await supabase.from('tenants').select('*')
        const { data: contracts } = await supabase
          .from('contracts')
          .select('*, rooms(name)')
          .eq('status', 'active')

        const tenantsData = (tenants || []).map((t: any) => {
          const activeContracts = (contracts || []).filter((c: any) => c.tenant_id === t.id)
          const roomNames = activeContracts.map((c: any) => c?.rooms?.name).filter(Boolean)
          return {
            full_name: t.full_name || '',
            gender: t.gender || 'Nam',
            birth_year: t.birth_year || '',
            permanent_address: t.permanent_address || '',
            id_card: t.id_card || '',
            occupation: t.occupation || '',
            room_name: roomNames[0] || '',
            reason: t.reason || 'Thuê nhà để ở',
            arrival_date: t.arrival_date || '',
            departure_date: t.departure_date || ''
          }
        })

        const res = await pywebview.api.export_tenants_excel(tenantsData)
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
      } catch (e: any) {
        setConfirmModal({
          isOpen: true,
          title: 'Lỗi kết nối',
          message: `Không thể tải dữ liệu từ máy chủ.\nChi tiết: ${e.message}`,
          showCancel: false,
          type: 'error',
          onConfirm: () => {}
        })
      }
    } else {
      setConfirmModal({
        isOpen: true,
        title: 'Chức năng yêu cầu Desktop',
        message: 'Xuất file Excel chỉ khả dụng khi chạy ứng dụng Desktop qua Pywebview.',
        showCancel: false,
        type: 'error',
        onConfirm: () => {}
      })
    }
  }

  const filteredTenants = tenants
    .filter(t => {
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
    .sort((a, b) => {
      // Sort tenants with overdue invoices first
      const aOverdue = a.hasOverdueInvoice ? 1 : 0
      const bOverdue = b.hasOverdueInvoice ? 1 : 0
      return bOverdue - aOverdue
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

  const getContractProgress = (contract: any) => {
    if (!contract || !contract.start_date) return { percent: 0, statusText: 'N/A', statusClass: 'bg-slate-100 text-slate-500' }
    
    const start = new Date(contract.start_date).getTime()
    const end = contract.end_date ? new Date(contract.end_date).getTime() : null
    const now = new Date().getTime()
    
    if (isNaN(start)) {
      return { percent: 0, statusText: 'N/A', statusClass: 'bg-slate-100 text-slate-500' }
    }
    
    if (now < start) {
      return { percent: 0, statusText: 'Chưa bắt đầu', statusClass: 'bg-yellow-50 text-yellow-600 border border-yellow-100' }
    }
    
    if (!end) {
      return { percent: 100, statusText: 'Vô thời hạn', statusClass: 'bg-emerald-50 text-emerald-600 border border-emerald-100' }
    }
    
    if (isNaN(end)) {
      return { percent: 0, statusText: 'N/A', statusClass: 'bg-slate-100 text-slate-500' }
    }
    
    if (now >= end) {
      return { percent: 100, statusText: 'Đã hết hạn', statusClass: 'bg-rose-50 text-rose-500 border border-rose-100' }
    }
    
    const total = end - start
    const elapsed = now - start
    const percent = Math.max(0, Math.min(100, Math.round((elapsed / total) * 100)))
    
    return { 
      percent, 
      statusText: 'Đang diễn ra', 
      statusClass: 'bg-sky-50 text-[#4EA8DE] border-sky-200' 
    }
  }


  const getPaymentReliability = (invoices: any[]) => {
    if (!invoices || invoices.length === 0) {
      return { text: 'Chưa có lịch sử', class: 'text-slate-500 font-bold' }
    }
    const unpaid = invoices.filter(inv => inv.status !== 'paid')
    if (unpaid.length === 0) {
      return { text: 'Rất tốt (Excellent)', class: 'text-emerald-600 font-bold' }
    } else if (unpaid.length === 1) {
      return { text: 'Tốt (Good)', class: 'text-sky-600 font-bold' }
    } else if (unpaid.length === 2) {
      return { text: 'Khá (Fair)', class: 'text-yellow-600 font-bold' }
    } else {
      return { text: 'Cần chú ý (Warning)', class: 'text-rose-600 font-bold' }
    }
  }

  const getInvoiceStatus = (inv: any): string => {
    const paidAmount = Number(inv.amount_paid || 0)
    const total = Number(inv.total_amount || 0)

    if (inv.status === 'paid' || paidAmount >= total) return 'paid'
    if (paidAmount > 0 && paidAmount < total) return 'partially_paid'

    if (!inv.created_at) return 'unpaid'
    
    try {
      const createdDate = new Date(inv.created_at)
      const now = new Date()
      createdDate.setHours(0, 0, 0, 0)
      now.setHours(0, 0, 0, 0)
      
      const diffTime = now.getTime() - createdDate.getTime()
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24))
      
      if (diffDays >= 5) {
        return 'overdue'
      } else if (diffDays >= 3) {
        return 'almost_expired'
      }
    } catch (e) {
      console.error(e)
    }
    return 'unpaid'
  }

  const getQty = (curr: number, prev: number) => Math.max(0, curr - prev)

  const handleQuickRenewal = async () => {
    if (!renewingContract) return
    try {
      const currentEndDate = renewingContract.end_date ? new Date(renewingContract.end_date) : new Date()
      // Add months
      const newEndDate = new Date(currentEndDate)
      newEndDate.setMonth(newEndDate.getMonth() + renewalMonths)
      
      const formattedDate = newEndDate.toISOString().split('T')[0]

      const { error } = await supabase
        .from('contracts')
        .update({ end_date: formattedDate })
        .eq('id', renewingContract.id)

      if (error) throw error

      setConfirmModal({
        isOpen: true,
        title: 'Gia hạn thành công',
        message: `Hợp đồng phòng ${renewingContract.rooms?.name || ''} đã được gia hạn thành công đến ngày ${newEndDate.toLocaleDateString('vi-VN')}.`,
        showCancel: false,
        type: 'success',
        onConfirm: () => {}
      })

      setIsRenewalOpen(false)
      setRenewingContract(null)
      
      // Reload UI data
      if (selectedTenantId) {
        await loadTenantDetails(selectedTenantId)
      }
      await loadTenants()
      window.dispatchEvent(new Event('refresh-active-view'))
    } catch (err: any) {
      setConfirmModal({
        isOpen: true,
        title: 'Lỗi gia hạn',
        message: `Lỗi gia hạn hợp đồng: ${err.message}`,
        showCancel: false,
        type: 'error',
        onConfirm: () => {}
      })
    }
  }

  const handleOpenInvoiceDetail = (inv: any) => {
    setSelectedInvoice(inv)
    setInvoicePaymentMethod(inv.payment_method || 'transfer')
    setInvoiceAmountPaidInput(inv.amount_paid !== undefined ? String(inv.amount_paid) : '')
    setInvoiceModalMessage(null)
    setIsInvoiceDetailOpen(true)
  }

  const handleSaveInvoicePayment = async (invoiceId: string) => {
    if (!selectedInvoice) return
    setUpdatingInvoiceStatus(true)
    try {
      const paidVal = Number(invoiceAmountPaidInput || 0)
      const totalVal = Number(selectedInvoice.total_amount || 0)
      
      let computedStatus = 'unpaid'
      if (paidVal >= totalVal) {
        computedStatus = 'paid'
      } else if (paidVal > 0) {
        computedStatus = 'partially_paid'
      }
      
      const today = new Date().toISOString().split('T')[0]
      const updateData: any = {
        amount_paid: paidVal,
        status: computedStatus,
        payment_date: (computedStatus === 'paid' || computedStatus === 'partially_paid') ? today : null,
        payment_method: (computedStatus === 'paid' || computedStatus === 'partially_paid') ? invoicePaymentMethod : null
      }

      const { error } = await supabase
        .from('invoices')
        .update(updateData)
        .eq('id', invoiceId)

      if (error) throw error

      if (computedStatus === 'paid') {
        const roomName = selectedInvoice?.rooms?.name || 'N/A'
        const tenantName = selectedInvoice?.tenants?.full_name || 'Khách thuê'
        window.dispatchEvent(new CustomEvent('app-notification', {
          detail: {
            type: 'payment',
            title: 'Khách đóng tiền phòng!',
            message: `Khách thuê ${tenantName} đã đóng tiền đủ cho phòng ${roomName}.`,
            invoiceId: invoiceId
          }
        }))
      }

      // Refresh invoice list for current tenant
      if (selectedTenantId) {
        await loadTenantDetails(selectedTenantId)
      }
      
      // Refresh global tenants list to recalculate red dot warnings immediately
      await loadTenants()
      window.dispatchEvent(new Event('refresh-active-view'))
      
      // Update selectedInvoice state locally to keep modal UI updated
      setSelectedInvoice((prev: any) => {
        if (!prev) return null;
        return {
          ...prev,
          ...updateData
        }
      })
      
      setInvoiceModalMessage({ type: 'success', text: 'Ghi nhận thanh toán thành công!' })
      setTimeout(() => setInvoiceModalMessage(null), 3000)
    } catch (err: any) {
      setInvoiceModalMessage({ type: 'error', text: `Lỗi cập nhật thanh toán: ${err.message}` })
    } finally {
      setUpdatingInvoiceStatus(false)
    }
  }

  const handleDeleteInvoice = async (invoiceId: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Xác nhận xóa',
      message: 'Bạn có chắc chắn muốn xóa hóa đơn này không?',
      showCancel: true,
      type: 'danger',
      onConfirm: async () => {
        try {
          const { error } = await supabase.from('invoices').delete().eq('id', invoiceId)
          if (error) throw error
          setIsInvoiceDetailOpen(false)
          setSelectedInvoice(null)
          if (selectedTenantId) {
            await loadTenantDetails(selectedTenantId)
          }
          await loadTenants()
          window.dispatchEvent(new Event('refresh-active-view'))
        } catch (err: any) {
          setConfirmModal({
            isOpen: true,
            title: 'Lỗi',
            message: `Lỗi xóa hóa đơn: ${err.message}`,
            showCancel: false,
            type: 'error',
            onConfirm: () => {}
          })
        }
      }
    })
  }

  const handleExportInvoicePDF = async (inv: any) => {
    const api = (window as any).pywebview?.api
    if (!api) {
      setConfirmModal({
        isOpen: true,
        title: 'Tính năng giới hạn',
        message: 'Tính năng xuất PDF chỉ hoạt động khi chạy ứng dụng desktop.',
        showCancel: false,
        type: 'warning',
        onConfirm: () => {}
      })
      return
    }
    try {
      const result = await api.export_invoice_pdf(inv)
      if (result?.status === 'cancelled') return
      if (result?.error) {
        setConfirmModal({
          isOpen: true,
          title: 'Lỗi xuất PDF',
          message: `Lỗi xuất PDF: ${result.error}`,
          showCancel: false,
          type: 'error',
          onConfirm: () => {}
        })
      }
    } catch (err: any) {
      setConfirmModal({
        isOpen: true,
        title: 'Lỗi',
        message: `Lỗi: ${err.message}`,
        showCancel: false,
        type: 'error',
        onConfirm: () => {}
      })
    }
  }

  return (
    <div className="space-y-8">
      {selectedTenantId && currentTenant ? (
        // ================= TENANT DETAILS VIEW =================
        <div className="space-y-8 animate-fadeIn">
          {/* Breadcrumbs & Title */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#E1E2EC] pb-4 md:pb-6">
            <div>
              <nav className="flex items-center gap-2 text-slate-400 mb-1">
                <button onClick={() => setSelectedTenantId(null)} className="font-semibold text-[10px] md:text-xs uppercase tracking-wider hover:text-primary transition-colors">
                  Khách thuê
                </button>
                <ChevronRight className="h-3 w-3 text-slate-300" />
                <span className="font-semibold text-[10px] md:text-xs uppercase tracking-wider text-primary">
                  Chi tiết Khách thuê
                </span>
              </nav>
              <div className="flex items-start md:items-center gap-2">
                <button 
                  onClick={() => setSelectedTenantId(null)}
                  className="p-1 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-900 transition-colors mt-0.5 md:mt-0"
                  title="Quay lại"
                >
                  <ArrowLeft className="h-4.5 w-4.5" />
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl md:text-3xl font-extrabold text-[#1D3557] tracking-tight">{currentTenant.full_name || 'Chưa đặt tên'}</h2>
                  <span className={`inline-flex px-2 py-0.5 rounded-full text-[9px] md:text-xs font-bold uppercase tracking-wider border ${
                    currentTenant.status === 'active'
                      ? 'bg-sky-50 text-[#4EA8DE] border-sky-200'
                      : 'bg-slate-50 text-slate-500 border-slate-200'
                  }`}>
                    {currentTenant.status === 'active' ? 'Đang hoạt động' : 'Đã thanh lý'}
                  </span>
                </div>
              </div>
              <p className="text-[10px] text-slate-400 mt-0.5 font-semibold">Mã khách thuê: #TS-{(currentTenant.id || '').slice(0, 8).toUpperCase()}</p>
            </div>
            <div className="grid grid-cols-3 md:flex items-center gap-2 w-full md:w-auto">
              <button 
                onClick={() => handleOpenEditModal(currentTenant)}
                className="flex flex-col md:flex-row items-center justify-center gap-1.5 p-3 md:px-5 md:py-2.5 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 font-semibold text-xs rounded-xl transition-all shadow-sm"
              >
                <Edit className="h-4 w-4 shrink-0" />
                <span className="text-center">Chỉnh sửa hồ sơ</span>
              </button>
              <button 
                onClick={() => handleDeleteTenant(currentTenant.id, currentTenant.full_name)}
                className="flex flex-col md:flex-row items-center justify-center gap-1.5 p-3 md:px-5 md:py-2.5 bg-white border border-rose-200 hover:border-rose-300 text-rose-600 hover:bg-rose-50 font-semibold text-xs rounded-xl transition-all shadow-sm"
              >
                <Trash2 className="h-4 w-4 shrink-0" />
                <span className="text-center">Xóa hồ sơ</span>
              </button>
              <button 
                onClick={() => setSelectedTenantId(null)}
                className="flex flex-col md:flex-row items-center justify-center gap-1.5 p-3 md:px-5 md:py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white font-semibold text-xs rounded-xl transition-all shadow-sm"
              >
                <span className="text-center">Quay lại danh sách</span>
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
              ) : currentTenant.status === 'active' && activeTenantContracts.length > 0 ? (
                <div className="space-y-3">
                  {activeTenantContracts.map((contract: any, idx: number) => (
                    <section key={contract.id} className="bg-[#1D3557] text-white rounded-3xl p-6 flex flex-col md:flex-row items-center gap-6 relative overflow-hidden">
                      <div className="relative z-10 w-full md:w-48 h-32 rounded-2xl bg-white/10 overflow-hidden shrink-0 flex items-center justify-center">
                        {contract.rooms?.image_url ? (
                          <img src={contract.rooms.image_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <Home className="h-12 w-12 text-white/20" />
                        )}
                      </div>
                      <div className="relative z-10 flex-1 space-y-3">
                        <div className="flex items-center gap-3">
                          <h3 className="text-xl font-extrabold">Phòng {contract.rooms?.name}</h3>
                          {activeTenantContracts.length > 1 && (
                            <span className="text-[10px] font-bold bg-white/15 px-2.5 py-0.5 rounded-full">
                              Hợp đồng {idx + 1}/{activeTenantContracts.length}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-white/60">Elite Residence Apartment</p>
                        <div className="flex gap-8">
                          <div>
                            <p className="text-[10px] text-white/40 uppercase tracking-widest font-semibold">Giá thuê</p>
                            <p className="text-base font-extrabold font-mono text-[#70c7ff]">
                              {Number(contract.rooms?.rent_price || 0).toLocaleString('vi-VN')}đ
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-white/40 uppercase tracking-widest font-semibold">Tiền cọc hợp đồng</p>
                            <p className="text-base font-extrabold font-mono text-white">
                              {Number(contract.deposit || 0).toLocaleString('vi-VN')}đ
                            </p>
                          </div>
                        </div>
                      </div>
                      <div className="absolute -right-8 -bottom-8 w-32 h-32 bg-[#4EA8DE] opacity-10 rounded-full blur-3xl"></div>
                    </section>
                  ))}
                </div>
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
              {currentTenant.status === 'active' && activeTenantContracts.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <section className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm">
                    <h3 className="font-bold text-sm text-slate-900 mb-4 font-body-sm">
                      Tiến trình hợp đồng
                      {activeTenantContracts.length > 1 && <span className="text-slate-400 font-medium ml-1">({activeTenantContracts.length} hợp đồng)</span>}
                    </h3>
                    <div className="space-y-6">
                      {activeTenantContracts.map((contract: any, idx: number) => {
                        const progress = getContractProgress(contract);
                        return (
                          <div key={contract.id}>
                            {activeTenantContracts.length > 1 && (
                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                                Phòng {contract.rooms?.name}
                              </p>
                            )}
                            <div className="relative pt-1">
                              <div className="flex mb-2 items-center justify-between">
                                <div>
                                  <span className={`text-[10px] font-bold inline-block py-1 px-2.5 uppercase rounded-full ${progress.statusClass}`}>
                                    {progress.statusText}
                                  </span>
                                </div>
                                <div className="text-right">
                                  <span className="text-xs font-bold text-[#4EA8DE]">
                                    {progress.percent}%
                                  </span>
                                </div>
                              </div>
                              <div className="overflow-hidden h-2 mb-4 text-xs flex rounded bg-slate-100">
                                <div className="shadow-none flex flex-col text-center whitespace-nowrap text-white justify-center bg-[#4EA8DE] transition-all duration-500" style={{width: `${progress.percent}%`}}></div>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4 text-xs">
                              <div className="p-3 bg-slate-50/50 rounded-xl border border-slate-100">
                                <p className="text-[10px] font-bold text-slate-400 uppercase mb-0.5">Ngày bắt đầu</p>
                                <p className="font-bold text-slate-800">{formatContractDate(contract.start_date)}</p>
                              </div>
                              <div className="p-3 bg-slate-50/50 rounded-xl border border-slate-100">
                                <p className="text-[10px] font-bold text-slate-400 uppercase mb-0.5">Ngày kết thúc</p>
                                <p className="font-bold text-slate-800">{formatContractDate(contract.end_date)}</p>
                              </div>
                            </div>
                            <div className="mt-3">
                              <button
                                onClick={() => {
                                  setRenewingContract(contract)
                                  setRenewalMonths(6)
                                  setIsRenewalOpen(true)
                                }}
                                className="w-full flex items-center justify-center gap-1.5 py-2 border border-sky-100 hover:border-sky-200 bg-sky-50 text-[#4EA8DE] hover:bg-sky-100/60 rounded-xl text-xs font-bold transition-all duration-200"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                <span>Gia hạn hợp đồng trọ</span>
                              </button>
                            </div>
                            {idx < activeTenantContracts.length - 1 && <hr className="my-4 border-slate-100" />}
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  <section className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm">
                    <h3 className="font-bold text-sm text-slate-900 mb-4 font-body-sm">Đánh giá & Chỉ số</h3>
                    <div className="space-y-3 text-xs">
                      <div className="flex items-center justify-between py-2 border-b border-slate-100">
                        <span className="text-slate-500">Số lần thanh toán</span>
                        <span className="font-bold text-slate-800">{activeTenantInvoices.filter(inv => inv.status === 'paid').length} lần</span>
                      </div>
                      <div className="flex items-center justify-between py-2 border-b border-slate-100">
                        <span className="text-slate-500">Số lần nợ</span>
                        <span className="font-bold text-rose-500">{activeTenantInvoices.filter(inv => inv.status !== 'paid').length} lần</span>
                      </div>
                      <div className="flex items-center justify-between py-2 border-b border-slate-100">
                        <span className="text-slate-500">Độ tin cậy thanh toán</span>
                        {(() => {
                          const reliability = getPaymentReliability(activeTenantInvoices);
                          return (
                            <span className={reliability.class}>{reliability.text}</span>
                          );
                        })()}
                      </div>
                      <div className="flex items-center justify-between py-2">
                        <span className="text-slate-500">Đăng ký tạm trú</span>
                        <span className="font-bold text-slate-800">{currentTenant.arrival_date ? 'Đã hoàn tất khai báo' : 'Chưa khai báo'}</span>
                      </div>
                    </div>
                  </section>
                </div>
              )}

               {/* Invoices List Table */}
              <section className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
                <div className="px-6 py-4 flex items-center justify-between border-b border-slate-100">
                  <h3 className="font-bold text-base text-slate-900 font-body-sm">Danh sách hóa đơn</h3>
                </div>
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
                  {activeTenantInvoices.length > 0 ? (
                    <table className="w-full text-left text-sm text-slate-600 min-w-[700px]">
                      <thead className="bg-slate-50/50 text-slate-400">
                        <tr>
                          <th className="px-6 py-3 font-semibold text-xs uppercase tracking-wider whitespace-nowrap">Hóa đơn</th>
                          <th className="px-6 py-3 font-semibold text-xs uppercase tracking-wider whitespace-nowrap">Kỳ hóa đơn</th>
                          <th className="px-6 py-3 font-semibold text-xs uppercase tracking-wider whitespace-nowrap">Tổng tiền</th>
                          <th className="px-6 py-3 font-semibold text-xs uppercase tracking-wider whitespace-nowrap">Trạng thái</th>
                          <th className="px-6 py-3 font-semibold text-xs uppercase tracking-wider text-right whitespace-nowrap">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeTenantInvoices.map((inv) => (
                          <tr key={inv.id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="px-6 py-4 font-semibold text-[#1D3557] whitespace-nowrap">INV-{(inv.billing_month || '').replace('-', '')}</td>
                            <td className="px-6 py-4 text-xs font-medium text-slate-500 whitespace-nowrap">Tháng {inv.billing_month || 'N/A'}</td>
                            <td className="px-6 py-4 font-bold text-slate-800 font-mono whitespace-nowrap">
                              {Number(inv.total_amount || 0).toLocaleString('vi-VN')}đ
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              {(() => {
                                const s = getInvoiceStatus(inv)
                                return (
                                  <span
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                                      s === 'paid'
                                        ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                                        : s === 'partially_paid'
                                        ? 'bg-amber-50 text-amber-600 border border-amber-200'
                                        : s === 'almost_expired'
                                        ? 'bg-orange-50 text-orange-600 border border-orange-200'
                                        : s === 'unpaid'
                                        ? 'bg-rose-50 text-rose-500 border border-rose-100'
                                        : 'bg-rose-50 text-rose-700 border border-rose-150'
                                    }`}
                                  >
                                    {s === 'paid' ? (
                                      <CheckCircle2 className="h-3 w-3" />
                                    ) : (
                                      <Clock className="h-3 w-3" />
                                    )}
                                    {s === 'paid'
                                      ? 'Đã thu đủ'
                                      : s === 'partially_paid'
                                      ? 'Nợ một phần'
                                      : s === 'almost_expired'
                                      ? 'Sắp trễ hạn'
                                      : s === 'unpaid'
                                      ? 'Chưa đóng'
                                      : 'Quá hạn'}
                                  </span>
                                )
                              })()}
                            </td>
                            <td className="px-6 py-4 text-right space-x-2 whitespace-nowrap">
                              <button 
                                onClick={() => handleOpenInvoiceDetail(inv)}
                                className="p-1.5 text-slate-400 hover:text-[#1D3557] rounded-lg hover:bg-slate-50 transition-colors"
                                title="Xem chi tiết / Ghi nhận thu tiền"
                              >
                                <Eye className="h-4.5 w-4.5" />
                              </button>
                              <button 
                                onClick={() => handleExportInvoicePDF(inv)}
                                className="p-1.5 text-slate-400 hover:text-emerald-600 rounded-lg hover:bg-slate-50 transition-colors"
                                title="Tải về hóa đơn PDF"
                              >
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
        <div className="space-y-4 md:space-y-8 animate-fadeIn">
          {/* View Header */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-[#E1E2EC] pb-4 md:pb-6">
            <div>
              <h2 className="text-xl md:text-3xl font-extrabold text-[#1D3557] tracking-tight">Quản lý Khách thuê</h2>
              <p className="text-xs md:text-sm text-slate-500 mt-0.5">Danh sách hồ sơ khách thuê trọ và các thông tin liên lạc liên quan</p>
            </div>
            <div className="grid grid-cols-2 md:flex items-center gap-2 w-full md:w-auto">
              <button 
                onClick={handleExportExcel}
                className="flex items-center justify-center gap-1.5 px-3 py-2 md:px-5 md:py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs md:text-sm font-bold transition-all duration-200 shadow-sm w-full md:w-auto"
                title="Xuất file Excel theo chuẩn Công an để khai báo"
              >
                <FileText className="h-4 w-4 shrink-0" />
                <span>Xuất báo cáo</span>
              </button>
              <button 
                onClick={handleOpenCreateModal}
                className="flex items-center justify-center gap-1.5 px-3 py-2 md:px-5 md:py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-xs md:text-sm font-bold transition-all duration-200 w-full md:w-auto"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span className="md:hidden">Thêm</span>
                <span className="hidden md:inline">Thêm khách thuê</span>
              </button>
            </div>
          </div>

          {/* Bento Summary Cards */}
          <div className="grid grid-cols-3 gap-2 md:gap-6">
            <div className="bg-white p-3 md:p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
              <div className="space-y-0.5">
                <p className="text-[8px] md:text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tổng số khách</p>
                <p className="text-lg md:text-2xl font-extrabold text-slate-800">{tenants.length}</p>
              </div>
              <div className="h-8 w-8 md:h-10 md:w-10 bg-slate-50 text-slate-500 border border-slate-100 rounded-xl flex items-center justify-center shrink-0">
                <User className="h-4.5 w-4.5 md:h-5 md:w-5" />
              </div>
            </div>

            <div className="bg-white p-3 md:p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
              <div className="space-y-0.5">
                <p className="text-[8px] md:text-[10px] font-bold text-slate-400 uppercase tracking-wider">Đang thuê</p>
                <p className="text-lg md:text-2xl font-extrabold text-[#4EA8DE]">{tenants.filter(t => t.status === 'active').length}</p>
              </div>
              <div className="h-8 w-8 md:h-10 md:w-10 bg-sky-50 text-[#4EA8DE] border border-sky-100 rounded-xl flex items-center justify-center shrink-0">
                <Check className="h-4.5 w-4.5 md:h-5 md:w-5" />
              </div>
            </div>

            <div className="bg-white p-3 md:p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
              <div className="space-y-0.5">
                <p className="text-[8px] md:text-[10px] font-bold text-slate-400 uppercase tracking-wider">Đã rời đi</p>
                <p className="text-lg md:text-2xl font-extrabold text-slate-500">{tenants.filter(t => t.status === 'inactive').length}</p>
              </div>
              <div className="h-8 w-8 md:h-10 md:w-10 bg-slate-50 text-slate-500 border border-slate-100 rounded-xl flex items-center justify-center shrink-0">
                <Trash2 className="h-4.5 w-4.5 md:h-5 md:w-5" />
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
            <div 
              className="overflow-x-auto cursor-grab active:cursor-grabbing select-none"
              onMouseDown={(e) => {
                const container = e.currentTarget;
                const startX = e.pageX - container.offsetLeft;
                const scrollLeft = container.scrollLeft;
                
                const handleMouseMove = (moveEvent: MouseEvent) => {
                  const x = moveEvent.pageX - container.offsetLeft;
                  const walk = (x - startX) * 1.5; // Scroll speed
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
              <table className="w-full border-collapse text-left text-sm text-slate-600 min-w-[800px]">
                <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-4 whitespace-nowrap">Họ và tên</th>
                    <th className="px-6 py-4 whitespace-nowrap">Số điện thoại</th>
                    <th className="px-6 py-4 whitespace-nowrap">Số CCCD</th>
                    <th className="px-6 py-4 whitespace-nowrap">Phòng đang thuê</th>
                    <th className="px-6 py-4 whitespace-nowrap">Ngày bắt đầu ở</th>
                    <th className="px-6 py-4 whitespace-nowrap">Trạng thái</th>
                    <th className="px-6 py-4 text-right whitespace-nowrap">Thao tác</th>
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
                        <td className="px-6 py-4 flex items-center gap-3 whitespace-nowrap">
                          <div className="relative shrink-0">
                            <div className="h-9 w-9 rounded-full bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-500 font-semibold">
                              {tenant.avatar_url ? (
                                <img src={tenant.avatar_url} alt="" className="h-full w-full rounded-full object-cover" />
                              ) : (
                                <User className="h-4 w-4" />
                              )}
                            </div>
                            {tenant.hasOverdueInvoice && (
                              <>
                                <span className="absolute -top-0.5 -right-0.5 flex h-3 w-3">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                                  <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500 border border-white"></span>
                                </span>
                              </>
                            )}
                          </div>
                          <span className="font-semibold text-slate-800">{tenant.full_name}</span>
                        </td>
                        <td className="px-6 py-4 font-mono whitespace-nowrap">{tenant.phone}</td>
                        <td className="px-6 py-4 font-mono whitespace-nowrap">{tenant.id_card}</td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 px-2 py-1 bg-slate-50 rounded-lg border border-slate-100 text-slate-700 font-semibold font-mono">
                            {tenant.room_name}
                            {tenant.room_count && tenant.room_count > 1 ? (
                              <span className="text-[10px] bg-[#1D3557] text-white px-1.5 py-0.5 rounded-full font-bold">{tenant.room_count} phòng</span>
                            ) : null}
                          </span>
                        </td>
                        <td className="px-6 py-4 font-mono text-slate-500 whitespace-nowrap">{tenant.start_date}</td>
                        <td className="px-6 py-4 whitespace-nowrap">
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
                        <td className="px-6 py-4 text-right space-x-2 whitespace-nowrap">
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
          window.dispatchEvent(new Event('refresh-active-view'))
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

      {/* Invoice Detail Modal */}
      {isInvoiceDetailOpen && selectedInvoice && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-backdrop-in">
          <div className="bg-white rounded-3xl w-full max-w-2xl shadow-[0_25px_60px_rgba(0,0,0,0.15)] border border-slate-100 overflow-hidden animate-content-in flex flex-col max-h-[90vh]">
            
            {/* Modal Header */}
            <div className="bg-[#1D3557] px-6 py-4 flex items-center justify-between text-white flex-shrink-0">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-[#4EA8DE]" />
                <h3 className="font-bold text-lg">Hóa đơn phòng {selectedInvoice.rooms?.name} — Kỳ {selectedInvoice.billing_month}</h3>
              </div>
              <button onClick={() => setIsInvoiceDetailOpen(false)} className="p-1 text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition-colors">
                <X className="h-5 w-5" />
              </button>
            </div>

            {invoiceModalMessage && (
              <div className="px-6 pt-4">
                <div
                  className={`p-3 rounded-xl text-center text-xs font-bold border transition-all ${
                    invoiceModalMessage.type === 'success'
                      ? 'bg-emerald-50 border-emerald-100 text-emerald-800'
                      : 'bg-rose-50 border-rose-100 text-rose-800'
                  }`}
                >
                  {invoiceModalMessage.text}
                </div>
              </div>
            )}

            {/* Modal Content - Scrollable */}
            <div className="p-6 space-y-6 overflow-y-auto flex-1 text-slate-700">
              
              {/* Receipt Layout Card */}
              <div className="border border-slate-200/80 rounded-2xl p-5 bg-slate-50/50 space-y-4 shadow-[0_4px_12px_rgba(0,0,0,0.01)]">
                
                {/* Invoice Top Details */}
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-[10px] text-slate-400 uppercase font-semibold">Khách thuê</p>
                    <p className="font-bold text-slate-800">{selectedInvoice.tenants?.full_name || 'N/A'}</p>
                    <p className="text-xs text-slate-500 font-medium">SĐT: {selectedInvoice.tenants?.phone || 'N/A'}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-slate-400 uppercase font-semibold">Trạng thái hiện tại</p>
                    {(() => {
                      const s = getInvoiceStatus(selectedInvoice)
                      return (
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold mt-1 ${
                            s === 'paid'
                              ? 'bg-emerald-50 text-emerald-600'
                              : s === 'partially_paid'
                              ? 'bg-amber-50 text-amber-600'
                              : 'bg-rose-50 text-rose-600'
                          }`}
                        >
                          {s === 'paid' 
                            ? 'Đã thu đủ' 
                            : s === 'partially_paid' 
                            ? 'Nợ một phần' 
                            : 'Chưa thanh toán'}
                        </span>
                      )
                    })()}
                  </div>
                </div>

                {/* Bill details Table */}
                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <div className="flex justify-between text-xs text-slate-400 uppercase font-bold tracking-wider pb-1">
                    <span>Khoản mục</span>
                    <span>Thành tiền</span>
                  </div>
                  
                  {/* Rent */}
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Tiền phòng cơ bản</span>
                    <span className="font-mono text-slate-800 font-semibold">{Number(selectedInvoice.base_rent || 0).toLocaleString('vi-VN')}đ</span>
                  </div>

                  {/* Electricity */}
                  <div className="flex justify-between text-sm">
                    <div className="text-slate-600 flex flex-col">
                      <span>Tiền điện</span>
                      <span className="text-[11px] text-slate-400">
                        Chỉ số: {selectedInvoice.electricity_prev} → {selectedInvoice.electricity_curr} ({getQty(selectedInvoice.electricity_curr, selectedInvoice.electricity_prev)} kWh x {Number(selectedInvoice.electricity_price).toLocaleString('vi-VN')}đ)
                      </span>
                    </div>
                    <span className="font-mono text-slate-800 font-semibold">
                      {(getQty(selectedInvoice.electricity_curr, selectedInvoice.electricity_prev) * selectedInvoice.electricity_price).toLocaleString('vi-VN')}đ
                    </span>
                  </div>

                  {/* Water */}
                  <div className="flex justify-between text-sm">
                    <div className="text-slate-600 flex flex-col">
                      <span>Tiền nước</span>
                      <span className="text-[11px] text-slate-400">
                        Chỉ số: {selectedInvoice.water_prev} → {selectedInvoice.water_curr} ({getQty(selectedInvoice.water_curr, selectedInvoice.water_prev)} m3 x {Number(selectedInvoice.water_price).toLocaleString('vi-VN')}đ)
                      </span>
                    </div>
                    <span className="font-mono text-slate-800 font-semibold">
                      {(getQty(selectedInvoice.water_curr, selectedInvoice.water_prev) * selectedInvoice.water_price).toLocaleString('vi-VN')}đ
                    </span>
                  </div>

                  {/* Internet */}
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Phí Internet (Cố định)</span>
                    <span className="font-mono text-slate-800 font-semibold">{Number(selectedInvoice.internet_price).toLocaleString('vi-VN')}đ</span>
                  </div>

                  {/* Cleaning */}
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Phí vệ sinh & Rác thải</span>
                    <span className="font-mono text-slate-800 font-semibold">{Number(selectedInvoice.cleaning_price).toLocaleString('vi-VN')}đ</span>
                  </div>

                  {/* Old Debt */}
                  {Number(selectedInvoice.old_debt || 0) > 0 && (
                    <div className="flex justify-between text-sm p-2 bg-amber-50 rounded-xl text-amber-800 border border-amber-100">
                      <span className="font-semibold text-amber-700">Nợ cũ cộng dồn</span>
                      <span className="font-mono font-bold">+{Number(selectedInvoice.old_debt).toLocaleString('vi-VN')}đ</span>
                    </div>
                  )}

                  {/* Total */}
                  <div className="flex justify-between border-t border-slate-200 pt-3 text-sm font-semibold">
                    <span className="text-slate-600">Tổng hóa đơn</span>
                    <span className="font-mono text-slate-800">{Number(selectedInvoice.total_amount).toLocaleString('vi-VN')}đ</span>
                  </div>

                  {/* Amount Paid */}
                  <div className="flex justify-between text-sm font-semibold text-emerald-600">
                    <span>Đã thanh toán</span>
                    <span className="font-mono">-{Number(selectedInvoice.amount_paid || 0).toLocaleString('vi-VN')}đ</span>
                  </div>

                  {/* Remaining Debt */}
                  <div className="flex justify-between border-t border-slate-300 pt-3 text-base font-bold">
                    <span className="text-slate-800">Dư nợ còn lại</span>
                    <span className="font-mono text-[#1D3557]">
                      {Math.max(0, Number(selectedInvoice.total_amount) - Number(selectedInvoice.amount_paid || 0)).toLocaleString('vi-VN')}đ
                    </span>
                  </div>
                </div>

                {/* Paid Info if payment existed */}
                {selectedInvoice.status === 'paid' && (
                  <div className="border-t border-slate-200 pt-4 text-xs space-y-1 bg-emerald-50/50 -mx-5 -mb-4 p-4 rounded-b-2xl">
                    <div className="flex justify-between">
                      <span className="text-emerald-700 font-semibold flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        Ngày thanh toán:
                      </span>
                      <span className="font-mono text-slate-700 font-semibold">{selectedInvoice.payment_date}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-emerald-700 font-semibold flex items-center gap-1">
                        <CreditCard className="h-3.5 w-3.5" />
                        Phương thức:
                      </span>
                      <span className="font-semibold text-slate-700">
                        {selectedInvoice.payment_method === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt'}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Status Update Control Panel */}
              <div className="border border-slate-200 rounded-2xl p-5 space-y-4">
                <h4 className="text-xs font-bold text-[#1D3557] uppercase tracking-wider flex items-center gap-1.5">
                  <DollarSign className="h-4 w-4 text-[#4EA8DE]" />
                  Ghi nhận thu tiền
                </h4>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-slate-500">Số tiền khách đã trả *</label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        value={invoiceAmountPaidInput}
                        onChange={(e) => setInvoiceAmountPaidInput(e.target.value)}
                        placeholder="Nhập số tiền đã nhận..."
                        className="flex-1 px-3.5 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-slate-50/10 text-slate-800 font-semibold font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setInvoiceAmountPaidInput(String(selectedInvoice.total_amount))}
                        className="px-3.5 py-2 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-xl border border-emerald-100 hover:bg-emerald-100/80 transition-all shrink-0"
                      >
                        Trả đủ 100%
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1.5 border-t border-slate-100">
                    <span className="font-semibold text-slate-500 uppercase">Hình thức thanh toán:</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setInvoicePaymentMethod('transfer')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border ${
                          invoicePaymentMethod === 'transfer'
                            ? 'bg-[#1D3557] text-white border-[#1D3557] shadow-sm'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Chuyển khoản
                      </button>
                      <button
                        type="button"
                        onClick={() => setInvoicePaymentMethod('cash')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border ${
                          invoicePaymentMethod === 'cash'
                            ? 'bg-[#1D3557] text-white border-[#1D3557] shadow-sm'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Tiền mặt
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSaveInvoicePayment(selectedInvoice.id)}
                    disabled={updatingInvoiceStatus}
                    className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all mt-2"
                  >
                    {updatingInvoiceStatus ? 'Đang lưu...' : 'Lưu thông tin thanh toán'}
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 px-6 py-4 flex items-center justify-between border-t border-slate-100 flex-shrink-0">
              <button
                onClick={() => handleDeleteInvoice(selectedInvoice.id)}
                className="flex items-center gap-1.5 px-3 py-2 border border-rose-200 text-rose-600 rounded-xl text-xs font-bold hover:bg-rose-50 transition-colors"
              >
                <Trash2 className="h-4 w-4" />
                Xóa hóa đơn này
              </button>
              <button
                onClick={() => setIsInvoiceDetailOpen(false)}
                className="px-5 py-2 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-sm font-semibold transition-all"
              >
                Đóng lại
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QUICK RENEWAL MODAL */}
      {isRenewalOpen && renewingContract && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[90] flex items-center justify-center p-4 animate-backdrop-in">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden flex flex-col animate-content-in">
            {/* Modal Header */}
            <div className="bg-slate-50 px-6 py-4 flex items-center justify-between border-b border-slate-100">
              <h3 className="font-bold text-[#1D3557] text-base flex items-center gap-2">
                <Calendar className="h-5 w-5 text-[#4EA8DE]" />
                Gia hạn Hợp đồng nhanh
              </h3>
              <button
                onClick={() => {
                  setIsRenewalOpen(false)
                  setRenewingContract(null)
                }}
                className="p-1 hover:bg-slate-200/80 rounded-lg text-slate-400 hover:text-slate-700 transition-all"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-6">
              <div className="p-4 bg-sky-50/50 border border-sky-100 rounded-2xl space-y-2">
                <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider">Thông tin phòng trọ:</p>
                <div className="flex justify-between text-sm font-semibold text-slate-800">
                  <span>Phòng:</span>
                  <span>{renewingContract.rooms?.name || 'N/A'}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-500 font-medium">
                  <span>Hạn cũ hiện tại:</span>
                  <span className="font-mono">{formatContractDate(renewingContract.end_date)}</span>
                </div>
              </div>

              <div className="space-y-3">
                <label className="text-xs font-bold text-slate-700 block uppercase tracking-wider">Chọn thời gian gia hạn thêm:</label>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { label: 'Thêm 3 tháng', value: 3 },
                    { label: 'Thêm 6 tháng', value: 6 },
                    { label: 'Thêm 1 năm (12t)', value: 12 },
                    { label: 'Thêm 2 năm (24t)', value: 24 }
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setRenewalMonths(opt.value)}
                      className={`py-3 rounded-xl border text-xs font-bold transition-all ${
                        renewalMonths === opt.value
                          ? 'bg-[#1D3557] text-white border-[#1D3557] shadow-sm'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl flex justify-between items-center text-xs">
                <span className="text-slate-500 font-semibold">Thời hạn kết thúc mới dự kiến:</span>
                <span className="font-bold text-emerald-600 font-mono text-sm">
                  {(() => {
                    const d = renewingContract.end_date ? new Date(renewingContract.end_date) : new Date()
                    const newD = new Date(d)
                    newD.setMonth(newD.getMonth() + renewalMonths)
                    return newD.toLocaleDateString('vi-VN')
                  })()}
                </span>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 px-6 py-4 flex items-center justify-end gap-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setIsRenewalOpen(false)
                  setRenewingContract(null)
                }}
                className="px-4 py-2 border border-slate-200 text-slate-600 font-semibold rounded-xl text-xs hover:bg-slate-100 transition-colors"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleQuickRenewal}
                className="px-5 py-2 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-xs font-bold shadow-sm transition-all"
              >
                Xác nhận gia hạn
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
