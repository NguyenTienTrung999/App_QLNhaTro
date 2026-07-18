import React, { useEffect, useState } from 'react'
import { Search, Plus, Trash2, DollarSign, Layers, Wrench, RefreshCw, FileText, CheckCircle2, AlertTriangle, Download, X } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'

interface Expense {
  id: string
  type: 'one_off' | 'recurring'
  description: string
  amount: number
  room_id: string | null
  expense_date: string
  is_auto_recurring: boolean
  last_generated_month: string | null
  created_at?: string
  rooms?: {
    name: string
  } | null
}

interface Room {
  id: string
  name: string
}

export const ExpensesView: React.FC = () => {
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [rooms, setRooms] = useState<Room[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | 'one_off' | 'recurring'>('all')
  const [selectedRoomId, setSelectedRoomId] = useState<string>('all')

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isTaxModalOpen, setIsTaxModalOpen] = useState(false)
  const [taxYear, setTaxYear] = useState('2025')
  const [taxQuarter, setTaxQuarter] = useState('all')
  const [taxStartYear, setTaxStartYear] = useState('2025')
  const [taxStartMonthVal, setTaxStartMonthVal] = useState('01')
  const [taxEndYear, setTaxEndYear] = useState('2025')
  const [taxEndMonthVal, setTaxEndMonthVal] = useState('12')
  const [isSimulatingTax, setIsSimulatingTax] = useState(false)
  const [simulatedFiles, setSimulatedFiles] = useState<{ excel: string; zip: string } | null>(null)
  const [taxMessage, setTaxMessage] = useState<{ type: 'success' | 'error' | 'warning' | 'info'; text: string } | null>(null)
  const [type, setType] = useState<'one_off' | 'recurring'>('one_off')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [roomId, setRoomId] = useState<string>('')
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().split('T')[0])
  const [isAutoRecurring, setIsAutoRecurring] = useState(false)
  
  const [submitting, setSubmitting] = useState(false)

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
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Range and financial stats state
  const [period, setPeriod] = useState<'month' | 'year' | 'custom'>('month')
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-01`
  })
  const [customEnd, setCustomEnd] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
  const [invoices, setInvoices] = useState<any[]>([])

  // Current Month helper
  const currentMonthStr = (() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })()

  // Load Rooms, Expenses and Invoices
  async function loadData() {
    setLoading(true)
    try {
      // 1. Fetch rooms
      const { data: roomData } = await supabase.from('rooms').select('id, name')
      if (roomData) setRooms(roomData)

      // 2. Auto-run recurring generation
      await autoGenerateRecurring()

      // 3. Fetch expenses
      const { data: expData } = await supabase
        .from('expenses')
        .select('*, rooms(name)')
        .order('expense_date', { ascending: false })
      if (expData) {
        setExpenses(expData as any[])
      }

      // 4. Fetch invoices for revenue calculations
      const { data: invData } = await supabase
        .from('invoices')
        .select('total_amount, amount_paid, billing_month, payment_date, status')
      if (invData) {
        setInvoices(invData)
      }
    } catch (err) {
      console.error('Error fetching expenses/invoices:', err)
    } finally {
      setLoading(false)
    }
  }

  // Auto create monthly recurring costs
  async function autoGenerateRecurring() {
    try {
      // Fetch all templates (recurring expenses marked with is_auto_recurring = true)
      const { data: templates } = await supabase
        .from('expenses')
        .select('*')
        .eq('type', 'recurring')
        .eq('is_auto_recurring', true)

      if (!templates || templates.length === 0) return

      for (const t of templates) {
        // Skip templates that are actual generated records themselves (to avoid recursion)
        // A template is a record that either has last_generated_month = null or is marked as template
        // To keep it simple, check if a generated record already exists for the current month
        // where description = t.description, amount = t.amount, and expense_date starts with current month.
        const startOfMonth = `${currentMonthStr}-01`
        const { data: existing } = await supabase
          .from('expenses')
          .select('id')
          .eq('type', 'recurring')
          .eq('description', t.description)
          .eq('last_generated_month', currentMonthStr)
          .limit(1)

        if (!existing || existing.length === 0) {
          // Check if this template record is just the template itself.
          // If the template record's last_generated_month is NOT this month, we generate a NEW record for this month
          // and mark its last_generated_month as this month.
          if (t.last_generated_month !== currentMonthStr) {
            // Insert generated record
            await supabase.from('expenses').insert({
              type: 'recurring',
              description: t.description,
              amount: t.amount,
              room_id: null,
              expense_date: startOfMonth,
              is_auto_recurring: false, // Generated record is not a template itself
              last_generated_month: currentMonthStr
            })

            // Update template record so we know it generated this month
            await supabase
              .from('expenses')
              .update({ last_generated_month: currentMonthStr })
              .eq('id', t.id)
          }
        }
      }
    } catch (e) {
      console.error('Error in autoGenerateRecurring:', e)
    }
  }

  useEffect(() => {
    loadData()
    window.addEventListener('refresh-active-view', loadData)
    return () => window.removeEventListener('refresh-active-view', loadData)
  }, [])

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!description.trim() || !amount) return
    setSubmitting(true)
    setMessage(null)

    try {
      const payload = {
        type,
        description,
        amount: Number(amount),
        room_id: type === 'one_off' && roomId ? roomId : null,
        expense_date: expenseDate,
        is_auto_recurring: type === 'recurring' ? isAutoRecurring : false,
        last_generated_month: type === 'recurring' && isAutoRecurring ? currentMonthStr : null
      }

      const { error } = await supabase.from('expenses').insert(payload)
      if (error) throw error

      setMessage({ type: 'success', text: 'Ghi nhận chi phí thành công!' })
      setDescription('')
      setAmount('')
      setRoomId('')
      setIsAutoRecurring(false)
      
      // Auto close and reload
      setTimeout(() => {
        setIsModalOpen(false)
        setMessage(null)
        loadData()
        window.dispatchEvent(new Event('refresh-active-view'))
      }, 1000)
    } catch (err: any) {
      setMessage({ type: 'error', text: `Lỗi: ${err.message}` })
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteExpense = async (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Xác nhận xóa',
      message: 'Bạn có chắc chắn muốn xóa khoản chi này không?',
      showCancel: true,
      type: 'danger',
      onConfirm: async () => {
        try {
          const { error } = await supabase.from('expenses').delete().eq('id', id)
          if (error) throw error
          loadData()
          window.dispatchEvent(new Event('refresh-active-view'))
        } catch (err: any) {
          setConfirmModal({
            isOpen: true,
            title: 'Lỗi khi xóa',
            message: `Lỗi khi xóa: ${err.message}`,
            showCancel: false,
            type: 'error',
            onConfirm: () => {}
          })
        }
      }
    })
  }

  function getTaxDateRange() {
    let start = ''
    let end = ''
    if (taxQuarter === 'all') {
      start = `${taxYear}-01`
      end = `${taxYear}-12`
    } else if (taxQuarter === 'q1') {
      start = `${taxYear}-01`
      end = `${taxYear}-03`
    } else if (taxQuarter === 'q2') {
      start = `${taxYear}-04`
      end = `${taxYear}-06`
    } else if (taxQuarter === 'q3') {
      start = `${taxYear}-07`
      end = `${taxYear}-09`
    } else if (taxQuarter === 'q4') {
      start = `${taxYear}-10`
      end = `${taxYear}-12`
    } else {
      start = `${taxStartYear}-${taxStartMonthVal}`
      end = `${taxEndYear}-${taxEndMonthVal}`
    }
    return { start, end }
  }

  async function downloadTaxExcel() {
    const py = (window as any).pywebview
    if (py && py.api && py.api.export_tax_excel) {
      try {
        const { start, end } = getTaxDateRange()
        // Lấy dữ liệu từ Supabase nếu đang dùng Supabase mode
        const { data: invoices } = await supabase
          .from('invoices')
          .select('*, rooms(name), tenants(full_name, phone, id_card)')
          .eq('status', 'paid')
          .gte('billing_month', start)
          .lte('billing_month', end)
        const { data: expenses } = await supabase
          .from('expenses')
          .select('*, rooms(name)')
          .gte('expense_date', `${start}-01`)
          .lte('expense_date', `${end}-31`)
        const invoicesData = (invoices || []).map((r: any) => ({
          ...r,
          room_name: r.rooms?.name || '',
          tenant_name: r.tenants?.full_name || '',
          tenant_phone: r.tenants?.phone || '',
          tenant_id_card: r.tenants?.id_card || ''
        }))
        const expensesData = (expenses || []).map((e: any) => ({
          ...e,
          room_name: e.rooms?.name || ''
        }))
        const res = await py.api.export_tax_excel(start, end, invoicesData, expensesData)
        if (res.error) {
          setTaxMessage({ type: 'error', text: `Lỗi xuất Excel: ${res.error}` })
        } else if (res.status === 'success') {
          setTaxMessage({ type: 'success', text: `Đã xuất báo cáo Excel thành công tại: ${res.path}` })
        }
      } catch (e: any) {
        setTaxMessage({ type: 'error', text: `Lỗi kết nối: ${e.message}` })
      }
    } else {
      setTaxMessage({ type: 'error', text: "Tính năng xuất sao kê Excel chỉ hoạt động trên môi trường Desktop app." })
    }
  }

  async function downloadTaxZip() {
    const py = (window as any).pywebview
    if (py && py.api && py.api.export_tax_zip) {
      try {
        const { start, end } = getTaxDateRange()
        const { data: invoices } = await supabase
          .from('invoices')
          .select('*, rooms(name), tenants(full_name, phone, id_card)')
          .eq('status', 'paid')
          .gte('billing_month', start)
          .lte('billing_month', end)
        const invoicesData = (invoices || []).map((r: any) => ({
          ...r,
          room_name: r.rooms?.name || '',
          tenant_name: r.tenants?.full_name || '',
          tenant_phone: r.tenants?.phone || '',
          tenant_id_card: r.tenants?.id_card || ''
        }))
        const res = await py.api.export_tax_zip(start, end, invoicesData)
        if (res.error) {
          setTaxMessage({ type: 'error', text: `Lỗi đóng gói ZIP: ${res.error}` })
        } else if (res.status === 'success') {
          setTaxMessage({ type: 'success', text: `Đã đóng gói và tải xuống file ZIP thành công tại: ${res.path}` })
        }
      } catch (e: any) {
        setTaxMessage({ type: 'error', text: `Lỗi kết nối: ${e.message}` })
      }
    } else {
      setTaxMessage({ type: 'error', text: "Tính năng đóng gói chứng từ ZIP chỉ hoạt động trên môi trường Desktop app." })
    }
  }

  // Filter & Search Logic
  const filteredExpenses = expenses.filter(exp => {
    const matchesSearch = exp.description.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesType = typeFilter === 'all' ? true : exp.type === typeFilter
    const matchesRoom = selectedRoomId === 'all'
      ? true
      : selectedRoomId === 'system'
        ? exp.room_id === null
        : exp.room_id === selectedRoomId
    return matchesSearch && matchesType && matchesRoom
  })

  // Filtered financials for the selected period (Revenue, Outflow, Net Profit)
  const getFilteredFinancials = () => {
    const now = new Date()
    const currentYear = now.getFullYear()
    const currentMonthNum = now.getMonth() + 1
    const currentMonthStr = `${currentYear}-${String(currentMonthNum).padStart(2, '0')}`

    let filteredInvs: any[] = []
    let filteredExps: any[] = []

    if (period === 'month') {
      filteredInvs = invoices.filter(inv => inv.payment_date && inv.payment_date.startsWith(currentMonthStr))
      filteredExps = expenses.filter(exp => exp.expense_date.startsWith(currentMonthStr))
    } else if (period === 'year') {
      const yearStr = String(currentYear)
      filteredInvs = invoices.filter(inv => inv.payment_date && inv.payment_date.startsWith(yearStr))
      filteredExps = expenses.filter(exp => exp.expense_date.startsWith(yearStr))
    } else {
      filteredInvs = invoices.filter(inv => {
        const pMonth = inv.payment_date ? inv.payment_date.substring(0, 7) : ''
        return pMonth >= customStart && pMonth <= customEnd
      })
      filteredExps = expenses.filter(exp => {
        const expMonth = exp.expense_date.substring(0, 7) // YYYY-MM
        return expMonth >= customStart && expMonth <= customEnd
      })
    }

    let revenue = 0
    let revenueOnTime = 0
    let revenueDebt = 0

    filteredInvs.forEach(inv => {
      const paid = inv.status === 'paid' ? (Number(inv.amount_paid || 0) || Number(inv.total_amount || 0)) : Number(inv.amount_paid || 0)
      const bm = inv.billing_month || ''
      const payMonth = inv.payment_date ? inv.payment_date.substring(0, 7) : ''
      
      revenue += paid
      if (bm === payMonth) {
        revenueOnTime += paid
      } else if (bm < payMonth) {
        revenueDebt += paid
      }
    })

    const outflow = filteredExps.reduce((sum, exp) => sum + Number(exp.amount || 0), 0)
    const profit = revenue - outflow

    return { revenue, revenueOnTime, revenueDebt, outflow, profit }
  }

  const { revenue, revenueOnTime, revenueDebt, outflow, profit } = getFilteredFinancials()

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#E1E2EC] pb-4 md:pb-6">
        <div>
          <h2 className="text-xl md:text-3xl font-extrabold text-[#1D3557] tracking-tight">Quản lý chi phí chi ra</h2>
          <p className="text-xs md:text-sm text-slate-500 mt-0.5">Theo dõi các khoản chi bảo trì phòng trọ và phí vận hành hệ thống định kỳ.</p>
        </div>
        <div className="grid grid-cols-2 md:flex items-center gap-2 w-full md:w-auto">
          <button
            onClick={() => {
              setSimulatedFiles(null)
              setTaxMessage(null)
              setIsTaxModalOpen(true)
            }}
            className="flex items-center justify-center gap-1.5 px-3 py-2 md:px-5 md:py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-xs md:text-sm font-bold transition-all shadow-sm w-full md:w-auto"
          >
            <FileText className="h-4 w-4 text-[#4EA8DE] shrink-0" />
            <span>Sao kê thuế</span>
          </button>
          <button
            onClick={() => {
              setMessage(null)
              setIsModalOpen(true)
            }}
            className="flex items-center justify-center gap-1.5 px-3 py-2 md:px-5 md:py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs md:text-sm font-bold transition-all shadow-sm w-full md:w-auto"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>Ghi nhận chi</span>
          </button>
        </div>
      </div>

      {/* Financial stats filters */}
      <div className="bg-white p-4 md:p-5 rounded-[24px] border border-slate-200/40 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-xs font-bold text-[#1D3557] uppercase tracking-wider">Báo cáo doanh thu & chi phí</h3>
            <p className="text-[11px] text-slate-400 mt-0.5">Đối chiếu doanh thu thực thu, tổng chi và lợi nhuận ròng theo chu kỳ chọn.</p>
          </div>
          
          <div className="flex bg-[#F3F4FD] p-1 rounded-full text-[10px] md:text-[11px] font-bold w-full sm:w-auto shrink-0 border border-slate-100 justify-between sm:justify-start">
            {(['month', 'year', 'custom'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 md:px-4 py-1.5 rounded-full text-center transition-all flex-1 sm:flex-initial ${
                  period === p
                    ? 'bg-[#1D3557] text-white shadow-xs'
                    : 'text-[#49454F] hover:text-[#1C1B1F]'
                }`}
              >
                {p === 'month' ? 'Tháng này' : p === 'year' ? 'Năm nay' : 'Tùy chọn'}
              </button>
            ))}
          </div>
        </div>

        {period === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100 animate-fadeIn">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500">Từ:</span>
              <select
                value={customStart.split('-')[1]}
                onChange={(e) => {
                  const year = customStart.split('-')[0]
                  setCustomStart(`${year}-${e.target.value}`)
                }}
                className="px-3 py-1 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 focus:outline-none font-mono"
              >
                {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map(m => (
                  <option key={m} value={m}>Tháng {parseInt(m)}</option>
                ))}
              </select>
              <select
                value={customStart.split('-')[0]}
                onChange={(e) => {
                  const month = customStart.split('-')[1]
                  setCustomStart(`${e.target.value}-${month}`)
                }}
                className="px-3 py-1 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 focus:outline-none font-mono"
              >
                {Array.from({ length: 11 }, (_, i) => String(2020 + i)).map(y => (
                  <option key={y} value={y}>Năm {y}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500">Đến:</span>
              <select
                value={customEnd.split('-')[1]}
                onChange={(e) => {
                  const year = customEnd.split('-')[0]
                  setCustomEnd(`${year}-${e.target.value}`)
                }}
                className="px-3 py-1 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 focus:outline-none font-mono"
              >
                {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map(m => (
                  <option key={m} value={m}>Tháng {parseInt(m)}</option>
                ))}
              </select>
              <select
                value={customEnd.split('-')[0]}
                onChange={(e) => {
                  const month = customEnd.split('-')[1]
                  setCustomEnd(`${e.target.value}-${month}`)
                }}
                className="px-3 py-1 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 focus:outline-none font-mono"
              >
                {Array.from({ length: 11 }, (_, i) => String(2020 + i)).map(y => (
                  <option key={y} value={y}>Năm {y}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          {/* Revenue */}
          <div className="bg-emerald-50/20 border border-emerald-100 p-5 rounded-2xl flex items-center gap-4">
            <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
              <DollarSign className="h-5 w-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Doanh thu thực thu</p>
              <p className="text-lg font-black text-emerald-700 font-mono mt-0.5">+{revenue.toLocaleString('vi-VN')} đ</p>
              <div className="text-[9px] text-slate-500 font-semibold space-y-0.5 mt-1 border-t border-emerald-100/50 pt-1">
                <div className="flex justify-between"><span>Thu đúng kỳ:</span> <span>{revenueOnTime.toLocaleString('vi-VN')} đ</span></div>
                <div className="flex justify-between"><span>Thu nợ cũ:</span> <span>{revenueDebt.toLocaleString('vi-VN')} đ</span></div>
              </div>
            </div>
          </div>

          {/* Outflow */}
          <div className="bg-rose-50/20 border border-rose-100 p-5 rounded-2xl flex items-center gap-4">
            <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Tổng chi phí chi ra</p>
              <p className="text-lg font-black text-rose-700 font-mono mt-0.5">-{outflow.toLocaleString('vi-VN')} đ</p>
            </div>
          </div>

          {/* Profit */}
          <div className={`p-5 rounded-2xl border flex items-center gap-4 ${
            profit >= 0 
              ? 'bg-blue-50/10 border-blue-100' 
              : 'bg-rose-100/10 border-rose-200'
          }`}>
            <div className={`p-3 rounded-xl ${
              profit >= 0 ? 'bg-blue-50 text-blue-600' : 'bg-rose-100 text-rose-600'
            }`}>
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Lợi nhuận ròng thực tế</p>
              <p className={`text-lg font-black font-mono mt-0.5 ${profit >= 0 ? 'text-[#1D3557]' : 'text-rose-700'}`}>
                {profit.toLocaleString('vi-VN')} đ
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and search bar */}
      <div className="bg-white p-4 rounded-3xl border border-slate-200/40 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between shadow-sm">
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo mô tả chi phí..."
            className="w-full pl-9 pr-4 py-2 border border-slate-100 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 w-full sm:w-auto">
          <div className="flex items-center gap-1.5 bg-slate-50/50 border border-slate-100 rounded-xl px-2.5 py-1.5 justify-between">
            <span className="text-[10px] text-slate-400 font-bold uppercase shrink-0">Loại:</span>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as any)}
              className="bg-transparent text-xs font-semibold focus:outline-none text-[#1D3557] w-full text-right"
            >
              <option value="all">Tất cả</option>
              <option value="one_off">Phát sinh</option>
              <option value="recurring">Định kỳ</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50/50 border border-slate-100 rounded-xl px-2.5 py-1.5 justify-between">
            <span className="text-[10px] text-slate-400 font-bold uppercase shrink-0">Phòng:</span>
            <select
              value={selectedRoomId}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              className="bg-transparent text-xs font-semibold focus:outline-none text-[#1D3557] w-full text-right max-w-[90px] truncate"
            >
              <option value="all">Tất cả</option>
              <option value="system">Chung</option>
              {rooms.map(r => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Expenses List */}
      <div className="bg-white rounded-3xl border border-slate-200/40 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-20 text-center text-slate-400 text-xs font-semibold animate-pulse flex items-center justify-center gap-2">
            <RefreshCw className="h-5 w-5 animate-spin" />
            Đang tải dữ liệu chi phí...
          </div>
        ) : filteredExpenses.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs italic">
            Không có khoản chi phí nào phù hợp với bộ lọc tìm kiếm.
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
                <tr className="border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50/50">
                  <th className="py-3.5 px-6 whitespace-nowrap">Ngày chi</th>
                  <th className="py-3.5 px-6 whitespace-nowrap">Khoản chi</th>
                  <th className="py-3.5 px-6 whitespace-nowrap">Phòng liên kết</th>
                  <th className="py-3.5 px-6 whitespace-nowrap">Loại chi phí</th>
                  <th className="py-3.5 px-6 whitespace-nowrap">Số tiền</th>
                  <th className="py-3.5 px-6 text-center whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 text-xs text-slate-700">
                {filteredExpenses.map(exp => (
                  <tr key={exp.id} className="hover:bg-slate-50/40 transition-colors">
                    <td className="py-3.5 px-6 font-semibold font-mono text-slate-500 whitespace-nowrap">
                      {new Date(exp.expense_date).toLocaleDateString('vi-VN')}
                    </td>
                    <td className="py-3.5 px-6 font-bold text-slate-800 whitespace-nowrap">
                      {exp.description}
                      {exp.is_auto_recurring && (
                        <span className="ml-2 px-2 py-0.5 bg-emerald-50 text-emerald-600 rounded text-[9px] font-bold">
                          Định kỳ tự động
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-6 whitespace-nowrap">
                      {exp.rooms ? (
                        <span className="px-2.5 py-0.5 bg-slate-100 text-slate-700 font-bold rounded-lg text-[10px]">
                          {exp.rooms.name}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">Vận hành chung</span>
                      )}
                    </td>
                    <td className="py-3.5 px-6 font-semibold whitespace-nowrap">
                      {exp.type === 'one_off' ? (
                        <span className="text-amber-600">Phát sinh một lần</span>
                      ) : (
                        <span className="text-sky-600">Định kỳ cố định</span>
                      )}
                    </td>
                    <td className="py-3.5 px-6 font-extrabold font-mono text-rose-600 whitespace-nowrap">
                      -{Number(exp.amount).toLocaleString('vi-VN')} đ
                    </td>
                    <td className="py-3.5 px-6 text-center whitespace-nowrap">
                      <button
                        onClick={() => handleDeleteExpense(exp.id)}
                        className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-xl transition-all"
                        title="Xóa khoản chi"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Expense Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 border border-slate-100 shadow-2xl space-y-4">
            <h3 className="text-sm font-extrabold text-[#1D3557] uppercase tracking-wider flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-rose-500" />
              Ghi nhận chi phí mới
            </h3>

            {message && (
              <div
                className={`p-3 rounded-xl text-center text-xs font-semibold border ${
                  message.type === 'success' ? 'bg-emerald-50 border-emerald-100 text-emerald-800' : 'bg-rose-50 border-rose-100 text-rose-800'
                }`}
              >
                {message.text}
              </div>
            )}

            <form onSubmit={handleCreateExpense} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600">Phân loại chi phí *</label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setType('one_off')}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all border ${
                      type === 'one_off'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Phát sinh (1 lần)
                  </button>
                  <button
                    type="button"
                    onClick={() => setType('recurring')}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all border ${
                      type === 'recurring'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Định kỳ hàng tháng
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600">Nội dung / Mô tả khoản chi *</label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ví dụ: Gọi thợ sửa ống nước hỏng P201"
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-semibold"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600">Số tiền (VNĐ) *</label>
                <input
                  type="number"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Ví dụ: 150000"
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-semibold font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600">Ngày ghi nhận *</label>
                <input
                  type="date"
                  required
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-white text-slate-800 font-semibold"
                />
              </div>

              {type === 'one_off' ? (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Phòng liên kết chi phí (nếu có)</label>
                  <select
                    value={roomId}
                    onChange={(e) => setRoomId(e.target.value)}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-white text-slate-800 font-semibold"
                  >
                    <option value="">-- Chọn phòng xảy ra hỏng hóc --</option>
                    {rooms.map(r => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="flex items-center gap-2 py-2">
                  <input
                    type="checkbox"
                    id="auto_recurring"
                    checked={isAutoRecurring}
                    onChange={(e) => setIsAutoRecurring(e.target.checked)}
                    className="h-4 w-4 border-slate-300 rounded text-rose-600 focus:ring-rose-500"
                  />
                  <label htmlFor="auto_recurring" className="text-xs font-bold text-slate-600 select-none">
                    Tự động tạo mỗi tháng (Internet tổng, Tiền rác...)
                  </label>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 text-xs font-semibold"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-sm"
                >
                  Ghi nhận chi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Tax Statement Export Explanation & Simulator Modal */}
      {isTaxModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto animate-backdrop-in">
          <div className="bg-white rounded-3xl w-full max-w-2xl p-6 border border-slate-100 shadow-[0_25px_60px_rgba(0,0,0,0.15)] flex flex-col max-h-[90vh] overflow-hidden my-8 text-slate-700">
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-[#4EA8DE]" />
                <h3 className="font-extrabold text-base text-[#1D3557] uppercase tracking-wider">Xuất sao kê dữ liệu thuế</h3>
              </div>
              <button onClick={() => setIsTaxModalOpen(false)} className="p-1 hover:bg-slate-50 text-slate-400 hover:text-slate-600 rounded-lg transition-colors">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Custom Notification Banners */}
            {taxMessage && (
              <div className="pt-4 shrink-0">
                <div
                  className={`p-3.5 rounded-2xl text-center text-xs font-bold border flex items-center justify-center gap-2 transition-all ${
                    taxMessage.type === 'success'
                      ? 'bg-emerald-50 border-emerald-100 text-emerald-800'
                      : taxMessage.type === 'warning'
                      ? 'bg-amber-50 border-amber-100 text-amber-800'
                      : 'bg-rose-50 border-rose-100 text-rose-800'
                  }`}
                >
                  {taxMessage.type === 'success' && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
                  {taxMessage.type === 'warning' && <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />}
                  {taxMessage.type === 'error' && <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />}
                  <span>{taxMessage.text}</span>
                </div>
              </div>
            )}

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-1 py-4 space-y-6 text-slate-600">
              
              {/* Form & Simulator parameters */}
              <div className="bg-slate-50 border border-slate-200/60 rounded-2xl p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {taxQuarter !== 'custom' && (
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Chọn năm báo cáo</label>
                      <select
                        value={taxYear}
                        onChange={(e) => setTaxYear(e.target.value)}
                        className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-white text-slate-800 font-semibold font-mono"
                      >
                        {Array.from({ length: new Date().getFullYear() + 10 - 2020 + 1 }, (_, i) => String(2020 + i)).reverse().map(y => (
                          <option key={y} value={y}>Năm {y}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className={`space-y-1.5 ${taxQuarter === 'custom' ? 'col-span-2' : ''}`}>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Chọn khoảng thời gian</label>
                    <select
                      value={taxQuarter}
                      onChange={(e) => setTaxQuarter(e.target.value)}
                      className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-white text-slate-800 font-semibold"
                    >
                      <option value="all">Cả năm ({taxYear})</option>
                      <option value="q1">Quý 1 (01/01 - 31/03)</option>
                      <option value="q2">Quý 2 (01/04 - 30/06)</option>
                      <option value="q3">Quý 3 (01/07 - 30/09)</option>
                      <option value="q4">Quý 4 (01/10 - 31/12)</option>
                      <option value="custom">Tùy chọn 1 khoảng thời gian bất kỳ</option>
                    </select>
                  </div>
                </div>

                {/* Custom Month Picker */}
                {taxQuarter === 'custom' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 animate-content-in">
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Từ tháng</label>
                      <div className="flex gap-2">
                        <select
                          value={taxStartMonthVal}
                          onChange={(e) => setTaxStartMonthVal(e.target.value)}
                          className="flex-1 px-3.5 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-white text-slate-800 font-semibold"
                        >
                          {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map(m => (
                            <option key={m} value={m}>Tháng {parseInt(m)}</option>
                          ))}
                        </select>
                        <select
                          value={taxStartYear}
                          onChange={(e) => setTaxStartYear(e.target.value)}
                          className="flex-1 px-3.5 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-white text-slate-800 font-semibold font-mono"
                        >
                          {Array.from({ length: new Date().getFullYear() + 10 - 2020 + 1 }, (_, i) => String(2020 + i)).reverse().map(y => (
                            <option key={y} value={y}>Năm {y}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Đến tháng</label>
                      <div className="flex gap-2">
                        <select
                          value={taxEndMonthVal}
                          onChange={(e) => setTaxEndMonthVal(e.target.value)}
                          className="flex-1 px-3.5 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-white text-slate-800 font-semibold"
                        >
                          {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map(m => (
                            <option key={m} value={m}>Tháng {parseInt(m)}</option>
                          ))}
                        </select>
                        <select
                          value={taxEndYear}
                          onChange={(e) => setTaxEndYear(e.target.value)}
                          className="flex-1 px-3.5 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-white text-slate-800 font-semibold font-mono"
                        >
                          {Array.from({ length: new Date().getFullYear() + 10 - 2020 + 1 }, (_, i) => String(2020 + i)).reverse().map(y => (
                            <option key={y} value={y}>Năm {y}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={async () => {
                      setIsSimulatingTax(true)
                      setSimulatedFiles(null)
                      setTaxMessage(null)
                      
                      // 1. Determine months for query
                      let months: string[] = []
                      const { start, end } = getTaxDateRange()
                      
                      const getMonthRange = (s: string, e: string) => {
                        const res: string[] = []
                        let current = new Date(s + '-01')
                        const last = new Date(e + '-01')
                        while (current <= last) {
                          res.push(current.toISOString().substring(0, 7))
                          current.setMonth(current.getMonth() + 1)
                        }
                        return res
                      }
                      
                      months = getMonthRange(start, end)

                      try {
                        // 2. Query to check if paid invoices exist in database
                        const { data } = await supabase
                          .from('invoices')
                          .select('id')
                          .eq('status', 'paid')
                          .in('billing_month', months)
                          .limit(1)

                        // Also check if any archives exist in python storage
                        let hasArchiveData = false
                        const py = (window as any).pywebview
                        if (py && py.api && py.api.list_cold_archives) {
                          const archListRes = await py.api.list_cold_archives()
                          if (archListRes && archListRes.status === 'success' && Array.isArray(archListRes.archives)) {
                            // Archive matches if the year falls within start and end range
                            const startYear = parseInt(start.substring(0, 4))
                            const endYear = parseInt(end.substring(0, 4))
                            hasArchiveData = archListRes.archives.some((a: any) => {
                              const y = parseInt(a.year)
                              return y >= startYear && y <= endYear
                            })
                          }
                        }

                        const hasInvoices = (data && data.length > 0) || hasArchiveData

                        // Simulated delay for UX scanning animation
                        await new Promise(r => setTimeout(r, 1200))

                        if (!hasInvoices) {
                          setTaxMessage({
                            type: 'warning',
                            text: `Không tìm thấy hóa đơn "Đã thanh toán" nào trong kỳ báo cáo đã chọn (Từ ${start} đến ${end}).`
                          })
                        } else {
                          setSimulatedFiles({
                            excel: `BaoCaoThue_Tu_${start}_Den_${end}.xlsx`,
                            zip: `ChungTuGoc_Thue_Tu_${start}_Den_${end}.zip`
                          })
                          setTaxMessage({
                            type: 'success',
                            text: `Tìm thấy dữ liệu phù hợp! Dữ liệu đã sẵn sàng để xuất file.`
                          })
                        }
                      } catch (err: any) {
                        setTaxMessage({
                          type: 'error',
                          text: `Lỗi khi kiểm tra dữ liệu: ${err.message}`
                        })
                      } finally {
                        setIsSimulatingTax(false)
                      }
                    }}
                    disabled={isSimulatingTax}
                    className="flex items-center gap-1.5 px-5 py-2 bg-[#1D3557] hover:bg-[#1D3557]/90 disabled:bg-slate-300 text-white rounded-xl text-xs font-bold transition-all shadow-sm"
                  >
                    {isSimulatingTax ? (
                      <>
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        Đang quét dữ liệu & nén...
                      </>
                    ) : (
                      <>
                        <RefreshCw className="h-3.5 w-3.5" />
                        Kích hoạt quét dữ liệu
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Simulation Result Output */}
              {simulatedFiles && (
                <div className="bg-emerald-50/50 border border-emerald-200 rounded-2xl p-5 space-y-4 animate-content-in">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs uppercase tracking-wider">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Kết quả sao kê sẵn sàng
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Hệ thống đã chuẩn bị xong dữ liệu. Vui lòng nhấn vào liên kết bên dưới để chọn nơi lưu trữ chứng từ trên máy tính:
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3 w-full min-w-0">
                    <button
                      onClick={downloadTaxExcel}
                      className="flex-1 min-w-0 flex items-center justify-between p-3.5 bg-white border border-emerald-200 rounded-xl hover:bg-emerald-50 text-xs text-[#1D3557] font-bold shadow-sm transition-all"
                    >
                      <div className="flex items-center gap-2 min-w-0 truncate">
                        <FileText className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span className="truncate">{simulatedFiles.excel}</span>
                      </div>
                      <Download className="h-4 w-4 text-emerald-600 shrink-0" />
                    </button>

                    <button
                      onClick={downloadTaxZip}
                      className="flex-1 min-w-0 flex items-center justify-between p-3.5 bg-white border border-emerald-200 rounded-xl hover:bg-emerald-50 text-xs text-[#1D3557] font-bold shadow-sm transition-all"
                    >
                      <div className="flex items-center gap-2 min-w-0 truncate">
                        <Layers className="h-4 w-4 text-purple-600 shrink-0" />
                        <span className="truncate">{simulatedFiles.zip}</span>
                      </div>
                      <Download className="h-4 w-4 text-purple-600 shrink-0" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="pt-4 border-t border-slate-100 flex justify-end shrink-0">
              <button
                onClick={() => setIsTaxModalOpen(false)}
                className="px-5 py-2 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-xs font-bold shadow-sm transition-all"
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
                  <AlertTriangle className="h-6 w-6 text-amber-500" />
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
