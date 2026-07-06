import React, { useEffect, useState } from 'react'
import { Search, Eye, Download, FileText, CheckCircle2, Clock, X, Trash2, Calendar, CreditCard, DollarSign } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'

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
  }
}

export const InvoicesView: React.FC = () => {
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedStatus, setSelectedStatus] = useState('all')

  // Selected invoice for detail modal
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null)
  const [isDetailOpen, setIsDetailOpen] = useState(false)
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [modalMessage, setModalMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  
  // Payment quick state inside modal
  const [paymentMethod, setPaymentMethod] = useState<'transfer' | 'cash'>('transfer')
  const [amountPaidInput, setAmountPaidInput] = useState('')

  async function loadInvoices() {
    setLoading(true)
    try {
      const { data } = await supabase
        .from('invoices')
        .select('*, rooms(name), tenants(full_name, phone)')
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
    window.addEventListener('refresh-active-view', loadInvoices)
    return () => window.removeEventListener('refresh-active-view', loadInvoices)
  }, [])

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

      // Refresh both active list and modal view
      await loadInvoices()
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
    if (!confirm('Bạn có chắc chắn muốn xóa hóa đơn này không?')) return

    try {
      const { error } = await supabase.from('invoices').delete().eq('id', invoiceId)
      if (error) throw error
      setIsDetailOpen(false)
      setSelectedInvoice(null)
      loadInvoices()
    } catch (err: any) {
      alert(`Lỗi xóa hóa đơn: ${err.message}`)
    }
  }

  const handleExportPDF = async (inv: Invoice) => {
    const api = (window as any).pywebview?.api
    if (!api) {
      alert('Tính năng xuất PDF chỉ hoạt động khi chạy ứng dụng desktop.')
      return
    }
    try {
      const result = await api.export_invoice_pdf(inv)
      if (result?.status === 'cancelled') return
      if (result?.error) {
        alert(`Lỗi xuất PDF: ${result.error}`)
      }
    } catch (err: any) {
      alert(`Lỗi: ${err.message}`)
    }
  }

  const [selectedSort, setSelectedSort] = useState<string>('newest')

  const currentMonthStr = (() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })()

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
      const computedStatus = getInvoiceStatus(inv)
      const matchesSearch = (inv.rooms?.name || '').toLowerCase().includes(searchTerm.toLowerCase()) || 
                            (inv.tenants?.full_name || '').toLowerCase().includes(searchTerm.toLowerCase())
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

  // Calculations for billing in modal
  const getQty = (curr: number, prev: number) => Math.max(0, curr - prev)

  return (
    <div className="space-y-8">
      {/* View Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-extrabold text-[#1D3557] tracking-tight">Danh sách Hóa đơn</h2>
          <p className="text-slate-500 mt-1">Quản lý hóa đơn thu tiền phòng, điện nước, lịch sử đóng tiền của khách thuê</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex items-center gap-4 bg-white p-4 rounded-xl border border-slate-200/80 shadow-[0_5px_15px_rgba(0,0,0,0.01)]">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Tìm theo số phòng, tên khách thuê..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-slate-200/80 rounded-lg text-sm focus:outline-none focus:border-[#4EA8DE] focus:ring-1 focus:ring-[#4EA8DE] transition-all bg-slate-50/30 text-slate-800"
          />
        </div>

        {/* Time / Sort Filter */}
        <select
          value={selectedSort}
          onChange={(e) => setSelectedSort(e.target.value)}
          className="px-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 font-medium text-slate-700"
        >
          <option value="newest">Mới nhất</option>
          <option value="oldest">Cũ nhất</option>
          <option value="this_month">Tháng này ({currentMonthStr})</option>
        </select>

        {/* Status Filter */}
        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          className="px-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 font-medium text-slate-700"
        >
          <option value="all">Tất cả Trạng thái</option>
          <option value="paid">Đã thanh toán</option>
          <option value="partially_paid">Nợ một phần</option>
          <option value="unpaid">Chưa thanh toán</option>
          <option value="almost_expired">Sắp hết hạn</option>
          <option value="overdue">Quá hạn</option>
        </select>
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_10px_30px_rgba(0,0,0,0.02)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
              <tr>
                <th className="px-6 py-4">Phòng</th>
                <th className="px-6 py-4">Khách thuê</th>
                <th className="px-6 py-4">Kỳ hóa đơn</th>
                <th className="px-6 py-4">Tổng tiền hóa đơn</th>
                <th className="px-6 py-4">Ngày thu</th>
                <th className="px-6 py-4">Trạng thái</th>
                <th className="px-6 py-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-slate-400">Đang tải hóa đơn...</td>
                </tr>
              ) : filteredInvoices.length > 0 ? (
                filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4 font-semibold text-slate-800">Phòng {inv.rooms?.name || 'N/A'}</td>
                    <td className="px-6 py-4 font-medium text-slate-700">{inv.tenants?.full_name || 'N/A'}</td>
                    <td className="px-6 py-4 font-mono text-slate-500">{inv.billing_month}</td>
                    <td className="px-6 py-4 font-mono font-bold text-[#1D3557]">
                      {Number(inv.total_amount).toLocaleString('vi-VN')}đ
                    </td>
                    <td className="px-6 py-4 font-mono text-slate-500">{inv.payment_date || '—'}</td>
                    <td className="px-6 py-4">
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
                    <td className="px-6 py-4 text-right space-x-2">
                      <button
                        onClick={() => handleOpenDetail(inv)}
                        className="p-1.5 text-slate-400 hover:text-[#1D3557] rounded-lg hover:bg-slate-50 transition-colors"
                        title="Xem chi tiết / Thu tiền"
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
                      <button
                        onClick={() => handleDeleteInvoice(inv.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-50 transition-colors"
                        title="Xóa hóa đơn"
                      >
                        <Trash2 className="h-4.5 w-4.5" />
                      </button>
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
                    <p className="font-bold text-slate-800">{selectedInvoice.tenants?.full_name || 'N/A'}</p>
                    <p className="text-xs text-slate-500 font-medium">SĐT: {selectedInvoice.tenants?.phone || 'N/A'}</p>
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
                        value={amountPaidInput}
                        onChange={(e) => setAmountPaidInput(e.target.value)}
                        placeholder="Nhập số tiền đã nhận..."
                        className="flex-1 px-3.5 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-slate-50/10 text-slate-800 font-semibold font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setAmountPaidInput(String(selectedInvoice.total_amount))}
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
                        onClick={() => setPaymentMethod('transfer')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border ${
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
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border ${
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
                onClick={() => setIsDetailOpen(false)}
                className="px-5 py-2 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-sm font-semibold transition-all"
              >
                Đóng lại
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
