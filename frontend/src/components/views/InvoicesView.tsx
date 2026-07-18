import React, { useEffect, useState } from 'react'
import { Search, Eye, Download, FileText, CheckCircle2, Clock, X, Trash2, Calendar, CreditCard, DollarSign } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'

interface InvoicesViewProps {
  preselectedInvoiceId?: string | null
  onClearInvoice?: () => void
}

interface Invoice {
  id: string
  room_id: string
  tenant_id: string
  billing_month: string
  electricity_prev: number
  electricity_curr: number
  electricity_price: number
  water_prev: number
  water_curr: number
  water_price: number
  internet_price: number
  cleaning_price: number
  base_rent: number
  old_debt?: number
  amount_paid?: number
  total_amount: number
  payment_date?: string
  payment_method?: string
  status: string
  created_at?: string
  rooms?: {
    name: string
  }
  tenants?: {
    full_name: string
    phone: string
    id_card?: string
  }
  room_name?: string
  tenant_name?: string
  tenant_citizen_id?: string
}

export const InvoicesView: React.FC<InvoicesViewProps> = ({ preselectedInvoiceId, onClearInvoice }) => {
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedStatus, setSelectedStatus] = useState('all')

  // Selected invoice for detail modal
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null)
  const [isDetailOpen, setIsDetailOpen] = useState(false)
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [modalMessage, setModalMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  
  // Payment quick state inside modal
  const [paymentMethod, setPaymentMethod] = useState<'transfer' | 'cash'>('transfer')
  const [amountPaidInput, setAmountPaidInput] = useState('')

  // 3-Tier Storage States
  const [activeInvoiceTab, setActiveInvoiceTab] = useState<'hot' | 'warm' | 'cold'>('hot')
  const [archivesList, setArchivesList] = useState<any[]>([])
  const [loadingArchives, setLoadingArchives] = useState(false)
  const [archivedInvoices, setArchivedInvoices] = useState<any[]>([])
  const [selectedArchiveYear, setSelectedArchiveYear] = useState<string | null>(null)
  const [archivingInProgress, setArchivingInProgress] = useState(false)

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

  // Get current and last month dynamically for Hot Tier filtering
  const dateInfo = (() => {
    const d = new Date()
    const currentYear = d.getFullYear()
    const currentMonth = d.getMonth() + 1
    const currentMonthStr = `${currentYear}-${String(currentMonth).padStart(2, '0')}`
    
    let lastMonthVal = currentMonth - 1
    let lastMonthYear = currentYear
    if (lastMonthVal === 0) {
      lastMonthVal = 12
      lastMonthYear = currentYear - 1
    }
    const lastMonthStr = `${lastMonthYear}-${String(lastMonthVal).padStart(2, '0')}`
    return { currentMonthStr, lastMonthStr }
  })()

  async function loadArchives() {
    setLoadingArchives(true)
    const pywebview = (window as any).pywebview
    if (pywebview && pywebview.api && pywebview.api.list_cold_archives) {
      try {
        const res = await pywebview.api.list_cold_archives()
        if (res.status === 'success') {
          setArchivesList(res.archives || [])
        }
      } catch (e) {
        console.error('Error loading archives:', e)
      }
    }
    setLoadingArchives(false)
  }

  async function runArchiving() {
    setConfirmModal({
      isOpen: true,
      title: 'Xác nhận cất kho',
      message: 'Bạn có chắc chắn muốn cất kho dữ liệu các năm cũ (từ 3 năm trước trở về trước) không?\n\nDữ liệu này sẽ được xóa khỏi cơ sở dữ liệu MySQL hoạt động và nén thành tệp lưu trữ.',
      showCancel: true,
      type: 'warning',
      onConfirm: async () => {
        setArchivingInProgress(true)
        const pywebview = (window as any).pywebview
        if (pywebview && pywebview.api && pywebview.api.archive_cold_invoices) {
          try {
            const res = await pywebview.api.archive_cold_invoices()
            if (res.status === 'success') {
              setConfirmModal({
                isOpen: true,
                title: 'Thành công',
                message: res.message || 'Cất kho thành công!',
                showCancel: false,
                type: 'success',
                onConfirm: () => {}
              })
              await loadInvoices()
              await loadArchives()
            } else if (res.error) {
              setConfirmModal({
                isOpen: true,
                title: 'Lỗi cất kho',
                message: `Lỗi cất kho: ${res.error}`,
                showCancel: false,
                type: 'error',
                onConfirm: () => {}
              })
            }
          } catch (e: any) {
            setConfirmModal({
              isOpen: true,
              title: 'Lỗi hệ thống',
              message: `Lỗi hệ thống: ${e.message}`,
              showCancel: false,
              type: 'error',
              onConfirm: () => {}
            })
          }
        }
        setArchivingInProgress(false)
      }
    })
  }

  async function viewArchiveData(filename: string, year: string) {
    setLoading(true)
    const pywebview = (window as any).pywebview
    if (pywebview && pywebview.api && pywebview.api.get_cold_archive_data) {
      try {
        const res = await pywebview.api.get_cold_archive_data(filename)
        if (res.status === 'success') {
          setArchivedInvoices(res.data || [])
          setSelectedArchiveYear(year)
        } else if (res.error) {
          setConfirmModal({
            isOpen: true,
            title: 'Lỗi',
            message: `Không thể đọc tệp lưu trữ: ${res.error}`,
            showCancel: false,
            type: 'error',
            onConfirm: () => {}
          })
        }
      } catch (e: any) {
        setConfirmModal({
          isOpen: true,
          title: 'Lỗi',
          message: `Lỗi: ${e.message}`,
          showCancel: false,
          type: 'error',
          onConfirm: () => {}
        })
      }
    }
    setLoading(false)
  }

  async function loadInvoices() {
    setLoading(true)
    try {
      const { data } = await supabase
        .from('invoices')
        .select('*, rooms(name), tenants(full_name, phone, id_card)')
        .order('created_at', { ascending: false })

      if (data) {
        setInvoices(data as any)
      }
    } catch (error) {
      console.error('Error loading invoices:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadInvoices()
    loadArchives()
    const handleRefresh = () => {
      loadInvoices()
      loadArchives()
    }
    window.addEventListener('refresh-active-view', handleRefresh)
    return () => window.removeEventListener('refresh-active-view', handleRefresh)
  }, [])

  // Auto-open invoice detail when navigated from notification
  useEffect(() => {
    if (preselectedInvoiceId && invoices.length > 0) {
      const inv = invoices.find(i => i.id === preselectedInvoiceId)
      if (inv) {
        setSelectedInvoice(inv)
        setPaymentMethod((inv.payment_method as any) || 'transfer')
        setAmountPaidInput(inv.amount_paid !== undefined ? String(inv.amount_paid) : '')
        setModalMessage(null)
        setIsDetailOpen(true)
        onClearInvoice?.()
      }
    }
  }, [preselectedInvoiceId, invoices])

  const handleOpenDetail = (inv: Invoice) => {
    setSelectedInvoice(inv)
    setPaymentMethod((inv.payment_method as any) || 'transfer')
    setAmountPaidInput(inv.amount_paid !== undefined ? String(inv.amount_paid) : '')
    setModalMessage(null)
    setIsDetailOpen(true)
  }

  const handleSavePayment = async (invoiceId: string) => {
    if (!selectedInvoice) return
    setUpdatingStatus(true)
    try {
      const paidVal = Number(amountPaidInput || 0)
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
        payment_method: (computedStatus === 'paid' || computedStatus === 'partially_paid') ? paymentMethod : null
      }

      const { error } = await supabase
        .from('invoices')
        .update(updateData)
        .eq('id', invoiceId)

      if (error) throw error

      if (computedStatus === 'paid') {
        const roomName = selectedInvoice?.rooms?.name || selectedInvoice.room_name || 'N/A'
        const tenantName = selectedInvoice?.tenants?.full_name || selectedInvoice.tenant_name || 'Khách thuê'
        window.dispatchEvent(new CustomEvent('app-notification', {
          detail: {
            type: 'payment',
            title: 'Khách đóng tiền phòng!',
            message: `Khách thuê ${tenantName} đã đóng tiền đủ cho phòng ${roomName}.`,
            invoiceId: invoiceId
          }
        }))
      }

      // Refresh both active list and modal view
      await loadInvoices()
      window.dispatchEvent(new Event('refresh-active-view'))
      if (selectedInvoice && selectedInvoice.id === invoiceId) {
        setSelectedInvoice({
          ...selectedInvoice,
          ...updateData
        })
      }
      setModalMessage({ type: 'success', text: 'Ghi nhận thanh toán thành công!' })
      setTimeout(() => setModalMessage(null), 3000)
    } catch (err: any) {
      setModalMessage({ type: 'error', text: `Lỗi cập nhật thanh toán: ${err.message}` })
    } finally {
      setUpdatingStatus(false)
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
          setIsDetailOpen(false)
          setSelectedInvoice(null)
          loadInvoices()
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

  const handleExportPDF = async (inv: Invoice) => {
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

  const [selectedSort, setSelectedSort] = useState<string>('newest')

  const currentMonthStr = dateInfo.currentMonthStr

  // Dynamic invoice status calculator helper
  const getInvoiceStatus = (inv: Invoice): string => {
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

  // Apply search, status, and sorting filters
  const filteredInvoices = invoices
    .filter(inv => {
      // 3-Tier Storage Tab Filtering
      if (activeInvoiceTab === 'hot') {
        const isHot = inv.billing_month === dateInfo.currentMonthStr || inv.billing_month === dateInfo.lastMonthStr
        if (!isHot) return false
      } else if (activeInvoiceTab === 'warm') {
        const isHot = inv.billing_month === dateInfo.currentMonthStr || inv.billing_month === dateInfo.lastMonthStr
        if (isHot) return false
      } else {
        // Cold tab displays completely different UI
        return false
      }

      const computedStatus = getInvoiceStatus(inv)
      const matchesSearch = (inv.rooms?.name || inv.room_name || '').toLowerCase().includes(searchTerm.toLowerCase()) || 
                            (inv.tenants?.full_name || inv.tenant_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                            (inv.tenants?.id_card || inv.tenant_citizen_id || '').toLowerCase().includes(searchTerm.toLowerCase())
      const matchesStatus = selectedStatus === 'all' || computedStatus === selectedStatus
      
      const matchesTimeFilter = selectedSort !== 'this_month' || inv.billing_month === currentMonthStr

      return matchesSearch && matchesStatus && matchesTimeFilter
    })
    .sort((a, b) => {
      if (selectedSort === 'oldest') {
        return a.billing_month.localeCompare(b.billing_month) || a.id.localeCompare(b.id)
      } else {
        return b.billing_month.localeCompare(a.billing_month) || b.id.localeCompare(a.id)
      }
    })

  // Filter archived invoices (Cold Tier sub-view)
  const filteredArchivedInvoices = archivedInvoices
    .filter(inv => {
      const computedStatus = getInvoiceStatus(inv)
      const matchesSearch = (inv.rooms?.name || inv.room_name || '').toLowerCase().includes(searchTerm.toLowerCase()) || 
                            (inv.tenants?.full_name || inv.tenant_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                            (inv.tenants?.id_card || inv.tenant_citizen_id || '').toLowerCase().includes(searchTerm.toLowerCase())
      const matchesStatus = selectedStatus === 'all' || computedStatus === selectedStatus
      return matchesSearch && matchesStatus
    })

  // Calculations for billing in modal
  const getQty = (curr: number, prev: number) => Math.max(0, curr - prev)

  // Stats Calculator
  const activeInvoicesList = selectedArchiveYear !== null ? filteredArchivedInvoices : filteredInvoices
  const stats = (() => {
    let total = activeInvoicesList.length
    let paid = 0
    let partiallyPaid = 0
    let unpaid = 0
    let almostExpired = 0
    let overdue = 0
    
    activeInvoicesList.forEach(inv => {
      const s = getInvoiceStatus(inv)
      if (s === 'paid') paid++
      else if (s === 'partially_paid') partiallyPaid++
      else if (s === 'unpaid') unpaid++
      else if (s === 'almost_expired') almostExpired++
      else if (s === 'overdue') overdue++
    })
    
    return { total, paid, partiallyPaid, unpaid, almostExpired, overdue }
  })()

  return (
    <div className="space-y-6">
      {/* Tabs and Filters Row */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-white p-3 md:p-4 rounded-xl md:rounded-2xl border border-slate-200/80 shadow-[0_5px_15px_rgba(0,0,0,0.01)]">
        {/* 3-Tier Storage Tab Switcher */}
        <div className="flex bg-[#F3F4FD] p-1 rounded-xl text-xs font-bold w-full sm:w-auto border border-[#E1E2EC]/40 shrink-0">
          <button
            onClick={() => {
              setActiveInvoiceTab('hot')
              setSelectedArchiveYear(null)
            }}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg transition-all ${
              activeInvoiceTab === 'hot'
                ? 'bg-[#1D3557] text-white shadow-sm'
                : 'text-[#49454F] hover:text-[#1C1B1F]'
            }`}
          >
            <span className="text-[10px] md:text-xs">🔥 Hiện hành</span>
          </button>
          <button
            onClick={() => {
              setActiveInvoiceTab('warm')
              setSelectedArchiveYear(null)
            }}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg transition-all ${
              activeInvoiceTab === 'warm'
                ? 'bg-[#1D3557] text-white shadow-sm'
                : 'text-[#49454F] hover:text-[#1C1B1F]'
            }`}
          >
            <span className="text-[10px] md:text-xs">🌤️ Lịch sử</span>
          </button>
          <button
            onClick={() => {
              setActiveInvoiceTab('cold')
              setSelectedArchiveYear(null)
            }}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg transition-all ${
              activeInvoiceTab === 'cold'
                ? 'bg-[#1D3557] text-white shadow-sm'
                : 'text-[#49454F] hover:text-[#1C1B1F]'
            }`}
          >
            <span className="text-[10px] md:text-xs">❄️ Kho lưu trữ</span>
          </button>
        </div>

        {/* Search and Filters inside Tab row */}
        {(activeInvoiceTab !== 'cold' || selectedArchiveYear !== null) && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto flex-1 lg:justify-end">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm theo phòng, khách..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 border border-slate-200/80 rounded-lg text-xs focus:outline-none focus:border-[#4EA8DE] focus:ring-1 focus:ring-[#4EA8DE] transition-all bg-slate-50/30 text-slate-800"
              />
            </div>

            {selectedArchiveYear === null && (
              <div className="grid grid-cols-2 gap-2 w-full sm:w-auto">
                {/* Time / Sort Filter */}
                <select
                  value={selectedSort}
                  onChange={(e) => setSelectedSort(e.target.value)}
                  className="px-2 py-1.5 border border-slate-200 rounded-lg text-[10px] md:text-xs focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 font-medium text-slate-700 w-full"
                >
                  <option value="newest">Mới nhất</option>
                  <option value="oldest">Cũ nhất</option>
                  <option value="this_month">Tháng này</option>
                </select>

                {/* Status Filter */}
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="px-2 py-1.5 border border-slate-200 rounded-lg text-[10px] md:text-xs focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 font-medium text-slate-700 w-full"
                >
                  <option value="all">Tất cả Trạng thái</option>
                  <option value="paid">Đã thanh toán</option>
                  <option value="partially_paid">Nợ một phần</option>
                  <option value="unpaid">Chưa thanh toán</option>
                  <option value="almost_expired">Sắp hết hạn</option>
                  <option value="overdue">Quá hạn</option>
                </select>
              </div>
            )}
          </div>
        )}
      </div>

      {selectedArchiveYear !== null && (
        <div className="flex items-center justify-between bg-slate-50 p-4 rounded-xl border border-slate-200 text-sm text-slate-700">
          <button 
            onClick={() => setSelectedArchiveYear(null)}
            className="text-xs font-bold text-[#1D3557] hover:underline flex items-center gap-1.5"
          >
            ← Quay lại danh sách kho lưu trữ
          </button>
          <span className="font-bold text-slate-700">Dữ liệu lưu trữ năm {selectedArchiveYear} (Chỉ đọc)</span>
        </div>
      )}

      {activeInvoiceTab !== 'cold' || selectedArchiveYear !== null ? (
        <>
          {/* Quick Statistics Summary Card Grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="bg-white p-2.5 md:p-4 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-2 text-slate-700">
              <div className="p-1.5 md:p-2.5 bg-blue-50 text-blue-600 rounded-lg shrink-0">
                <FileText className="h-4.5 w-4.5 md:h-5 md:w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[8px] md:text-[10px] text-slate-400 font-bold uppercase tracking-wider truncate">Tổng hóa đơn</p>
                <p className="text-xs md:text-sm font-extrabold text-slate-800 truncate">{stats.total} HĐ</p>
              </div>
            </div>

            <div className="bg-white p-2.5 md:p-4 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-2 text-slate-700">
              <div className="p-1.5 md:p-2.5 bg-emerald-50 text-emerald-600 rounded-lg shrink-0">
                <CheckCircle2 className="h-4.5 w-4.5 md:h-5 md:w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[8px] md:text-[10px] text-slate-400 font-bold uppercase tracking-wider truncate">Đã thu đủ</p>
                <p className="text-xs md:text-sm font-extrabold text-emerald-600 truncate">{stats.paid} HĐ</p>
              </div>
            </div>

            <div className="bg-white p-2.5 md:p-4 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-2 text-slate-700">
              <div className="p-1.5 md:p-2.5 bg-sky-50 text-sky-600 rounded-lg shrink-0">
                <FileText className="h-4.5 w-4.5 md:h-5 md:w-5 text-sky-500" />
              </div>
              <div className="min-w-0">
                <p className="text-[8px] md:text-[10px] text-slate-400 font-bold uppercase tracking-wider truncate">Nợ một phần</p>
                <p className="text-xs md:text-sm font-extrabold text-sky-600 truncate">{stats.partiallyPaid} HĐ</p>
              </div>
            </div>

            <div className="bg-white p-2.5 md:p-4 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-2 text-slate-700">
              <div className="p-1.5 md:p-2.5 bg-slate-100 text-slate-600 rounded-lg shrink-0">
                <FileText className="h-4.5 w-4.5 md:h-5 md:w-5 text-slate-500" />
              </div>
              <div className="min-w-0">
                <p className="text-[8px] md:text-[10px] text-slate-400 font-bold uppercase tracking-wider truncate">Chưa đóng</p>
                <p className="text-xs md:text-sm font-extrabold text-slate-500 truncate">{stats.unpaid} HĐ</p>
              </div>
            </div>

            <div className="bg-white p-2.5 md:p-4 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-2 text-slate-700">
              <div className="p-1.5 md:p-2.5 bg-amber-50 text-amber-600 rounded-lg shrink-0">
                <Clock className="h-4.5 w-4.5 md:h-5 md:w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[8px] md:text-[10px] text-slate-400 font-bold uppercase tracking-wider truncate">Sắp đến hạn</p>
                <p className="text-xs md:text-sm font-extrabold text-amber-600 truncate">{stats.almostExpired} HĐ</p>
              </div>
            </div>

            <div className="bg-white p-2.5 md:p-4 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-2 text-slate-700">
              <div className="p-1.5 md:p-2.5 bg-rose-50 text-rose-600 rounded-lg shrink-0">
                <Clock className="h-4.5 w-4.5 md:h-5 md:w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[8px] md:text-[10px] text-slate-400 font-bold uppercase tracking-wider truncate">Quá hạn</p>
                <p className="text-xs md:text-sm font-extrabold text-rose-600 truncate">{stats.overdue} HĐ</p>
              </div>
            </div>
          </div>

          {/* Invoices Table */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_10px_30px_rgba(0,0,0,0.02)] overflow-hidden">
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
              <table className="w-full border-collapse text-left text-sm text-slate-600 min-w-[750px]">
                <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-4 whitespace-nowrap">Phòng</th>
                    <th className="px-6 py-4 whitespace-nowrap">Khách thuê</th>
                    <th className="px-6 py-4 whitespace-nowrap">Kỳ hóa đơn</th>
                    <th className="px-6 py-4 whitespace-nowrap">Tổng tiền hóa đơn</th>
                    <th className="px-6 py-4 whitespace-nowrap">Ngày thu</th>
                    <th className="px-6 py-4 whitespace-nowrap">Trạng thái</th>
                    <th className="px-6 py-4 text-right whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-slate-400">Đang tải hóa đơn...</td>
                    </tr>
                  ) : (selectedArchiveYear !== null ? filteredArchivedInvoices : filteredInvoices).length > 0 ? (
                    (selectedArchiveYear !== null ? filteredArchivedInvoices : filteredInvoices).map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-6 py-4 font-semibold text-slate-800 whitespace-nowrap">Phòng {inv.rooms?.name || inv.room_name || 'N/A'}</td>
                        <td className="px-6 py-4 font-medium text-slate-700 whitespace-nowrap">{inv.tenants?.full_name || inv.tenant_name || 'N/A'}</td>
                        <td className="px-6 py-4 font-mono text-slate-500 whitespace-nowrap">{inv.billing_month}</td>
                        <td className="px-6 py-4 font-mono font-bold text-[#1D3557] whitespace-nowrap">
                          {Number(inv.total_amount).toLocaleString('vi-VN')}đ
                        </td>
                        <td className="px-6 py-4 font-mono text-slate-500 whitespace-nowrap">{inv.payment_date || '—'}</td>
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
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                ) : (
                                  <Clock className="h-3.5 w-3.5" />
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
                            onClick={() => handleOpenDetail(inv)}
                            className="p-1.5 text-slate-400 hover:text-[#1D3557] rounded-lg hover:bg-slate-50 transition-colors"
                            title="Xem chi tiết"
                          >
                            <Eye className="h-4.5 w-4.5" />
                          </button>
                          <button
                            onClick={() => handleExportPDF(inv)}
                            className="p-1.5 text-slate-400 hover:text-emerald-600 rounded-lg hover:bg-slate-50 transition-colors"
                            title="Xuất hóa đơn PDF"
                          >
                            <Download className="h-4.5 w-4.5" />
                          </button>
                          {(activeInvoiceTab === 'hot' && selectedArchiveYear === null) && (
                            <button
                              onClick={() => handleDeleteInvoice(inv.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-50 transition-colors"
                              title="Xóa hóa đơn"
                            >
                              <Trash2 className="h-4.5 w-4.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-slate-400">Không tìm thấy hóa đơn nào phù hợp.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* Cold Tier Archive list view */
        <div className="space-y-6">
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-slate-700">
            <div className="space-y-1">
              <h3 className="font-bold text-slate-800 text-base">Kho đóng băng dữ liệu năm cũ</h3>
              <p className="text-slate-500 text-xs">Các hóa đơn cũ (từ 3 năm trước trở về trước) sẽ được nén thành 1 tệp lưu trữ riêng để giải phóng 90% dung lượng hệ thống.</p>
            </div>
            <button
              onClick={runArchiving}
              disabled={archivingInProgress}
              className="flex items-center gap-2 px-5 py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 disabled:bg-slate-300 text-white rounded-xl text-xs font-semibold shadow-sm transition-all whitespace-nowrap"
            >
              {archivingInProgress ? 'Đang cất kho...' : 'Nén & Cất kho hóa đơn ≥ 3 năm'}
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden text-slate-700">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm text-slate-600">
                <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-4">Tên tệp</th>
                    <th className="px-6 py-4">Năm lưu trữ</th>
                    <th className="px-6 py-4">Kích thước</th>
                    <th className="px-6 py-4">Ngày tạo</th>
                    <th className="px-6 py-4 text-right">Hành động</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingArchives ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-slate-400">Đang quét kho tệp lưu trữ...</td>
                    </tr>
                  ) : archivesList.length > 0 ? (
                    archivesList.map((arc) => (
                      <tr key={arc.filename} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-6 py-4 font-semibold text-[#1D3557]">{arc.filename}</td>
                        <td className="px-6 py-4 font-bold text-slate-800">Năm {arc.year}</td>
                        <td className="px-6 py-4 font-mono text-slate-500">{(arc.size_bytes / 1024).toFixed(2)} KB</td>
                        <td className="px-6 py-4 font-mono text-slate-500">
                          {new Date(arc.created_at).toLocaleDateString('vi-VN')} {new Date(arc.created_at).toLocaleTimeString('vi-VN')}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button
                            onClick={() => viewArchiveData(arc.filename, arc.year)}
                            className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold hover:bg-slate-50 text-slate-700 transition-colors"
                          >
                            Giải nén & Xem
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-slate-400 italic">Chưa có tệp lưu trữ nén nào trong kho lưu trữ lạnh.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Detail Modal */}
      {isDetailOpen && selectedInvoice && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-backdrop-in">
          <div className="bg-white rounded-3xl w-full max-w-2xl shadow-[0_25px_60px_rgba(0,0,0,0.15)] border border-slate-100 overflow-hidden animate-content-in flex flex-col max-h-[90vh]">
            
            {/* Modal Header */}
            <div className="bg-[#1D3557] px-6 py-4 flex items-center justify-between text-white flex-shrink-0">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-[#4EA8DE]" />
                <h3 className="font-bold text-lg">Hóa đơn phòng {selectedInvoice.rooms?.name} — Kỳ {selectedInvoice.billing_month}</h3>
              </div>
              <button onClick={() => setIsDetailOpen(false)} className="p-1 text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition-colors">
                <X className="h-5 w-5" />
              </button>
            </div>

            {modalMessage && (
              <div className="px-6 pt-4">
                <div
                  className={`p-3 rounded-xl text-center text-xs font-bold border transition-all ${
                    modalMessage.type === 'success'
                      ? 'bg-emerald-50 border-emerald-100 text-emerald-800'
                      : 'bg-rose-50 border-rose-100 text-rose-800'
                  }`}
                >
                  {modalMessage.text}
                </div>
              </div>
            )}

            {/* Modal Content - Scrollable */}
            <div className="p-6 space-y-6 overflow-y-auto flex-1">
              
              {/* Receipt Layout Card */}
              <div className="border border-slate-200/80 rounded-2xl p-5 bg-slate-50/50 space-y-4 shadow-[0_4px_12px_rgba(0,0,0,0.01)]">
                
                {/* Invoice Top Details */}
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-[10px] text-slate-400 uppercase font-semibold">Khách thuê</p>
                    <p className="font-bold text-slate-800">{selectedInvoice.tenants?.full_name || selectedInvoice.tenant_name || 'N/A'}</p>
                    <p className="text-xs text-slate-500 font-medium">SĐT: {selectedInvoice.tenants?.phone || selectedInvoice.tenant_phone || '—'}</p>
                    <p className="text-xs text-slate-500 font-medium">CCCD: {selectedInvoice.tenants?.id_card || selectedInvoice.tenant_citizen_id || '—'}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-slate-400 uppercase font-semibold">Trạng thái hiện tại</p>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold mt-1 ${
                        selectedInvoice.status === 'paid'
                          ? 'bg-emerald-50 text-emerald-600'
                          : selectedInvoice.status === 'partially_paid'
                          ? 'bg-amber-50 text-amber-600'
                          : 'bg-rose-50 text-rose-600'
                      }`}
                    >
                      {selectedInvoice.status === 'paid' 
                        ? 'Đã thu đủ' 
                        : selectedInvoice.status === 'partially_paid' 
                        ? 'Nợ một phần' 
                        : 'Chưa thanh toán'}
                    </span>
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
              {(activeInvoiceTab === 'hot' && selectedArchiveYear === null) ? (
                <div className="border border-slate-200 rounded-2xl p-5 space-y-4">
                  <h4 className="text-xs font-bold text-[#1D3557] uppercase tracking-wider flex items-center gap-1.5">
                    <DollarSign className="h-4 w-4 text-[#4EA8DE]" />
                    Ghi nhận thu tiền
                  </h4>

                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-semibold text-slate-500">Số tiền khách đã trả *</label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="number"
                          value={amountPaidInput}
                          onChange={(e) => setAmountPaidInput(e.target.value)}
                          placeholder="Nhập số tiền đã nhận..."
                          className="flex-1 px-3.5 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-slate-50/10 text-slate-800 font-semibold font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setAmountPaidInput(String(selectedInvoice.total_amount))}
                          className="w-full sm:w-auto px-3.5 py-2 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-xl border border-emerald-100 hover:bg-emerald-100/80 transition-all shrink-0 text-center"
                        >
                          Trả đủ 100%
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 pt-1.5 border-t border-slate-100">
                      <span className="font-semibold text-slate-500 uppercase text-[10px] md:text-xs">Hình thức thanh toán:</span>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('transfer')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border text-center ${
                            paymentMethod === 'transfer'
                              ? 'bg-[#1D3557] text-white border-[#1D3557] shadow-sm'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          Chuyển khoản
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('cash')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border text-center ${
                            paymentMethod === 'cash'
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
                      onClick={() => handleSavePayment(selectedInvoice.id)}
                      disabled={updatingStatus}
                      className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all mt-2"
                    >
                      {updatingStatus ? 'Đang lưu...' : 'Lưu thông tin thanh toán'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="border border-slate-200 border-dashed rounded-2xl p-5 text-center text-slate-500 bg-slate-50/50">
                  🔒 Hóa đơn lịch sử đã khóa chỉnh sửa.
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 px-6 py-4 flex items-center justify-between border-t border-slate-100 flex-shrink-0">
              {(activeInvoiceTab === 'hot' && selectedArchiveYear === null) ? (
                <button
                  onClick={() => handleDeleteInvoice(selectedInvoice.id)}
                  className="flex items-center gap-1.5 px-3 py-2 border border-rose-200 text-rose-600 rounded-xl text-xs font-bold hover:bg-rose-50 transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                  Xóa hóa đơn này
                </button>
              ) : (
                <div />
              )}
              <button
                onClick={() => setIsDetailOpen(false)}
                className="px-5 py-2 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-sm font-semibold transition-all"
              >
                Đóng lại
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-[#1C1B1F]/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-[28px] max-w-md w-full p-6 border border-slate-100 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              {confirmModal.type === 'success' ? (
                <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-2xl">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
              ) : confirmModal.type === 'error' ? (
                <div className="p-2.5 bg-rose-50 text-rose-600 rounded-2xl">
                  <X className="h-6 w-6" />
                </div>
              ) : (
                <div className="p-2.5 bg-amber-50 text-amber-600 rounded-2xl">
                  <Clock className="h-6 w-6 text-amber-500" />
                </div>
              )}
              <h3 className="font-extrabold text-lg text-[#1C1B1F]">{confirmModal.title}</h3>
            </div>
            <p className="text-sm text-[#49454F] font-medium leading-relaxed whitespace-pre-line">{confirmModal.message}</p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              {confirmModal.showCancel !== false && (
                <button
                  type="button"
                  onClick={() => setConfirmModal({ ...confirmModal, isOpen: false })}
                  className="px-5 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl text-xs font-semibold"
                >
                  Hủy bỏ
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setConfirmModal({ ...confirmModal, isOpen: false })
                  confirmModal.onConfirm()
                }}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold shadow-sm ${
                  confirmModal.type === 'success'
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : confirmModal.type === 'error' || confirmModal.type === 'danger'
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-[#1D3557] hover:bg-[#1D3557]/90 text-white'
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
