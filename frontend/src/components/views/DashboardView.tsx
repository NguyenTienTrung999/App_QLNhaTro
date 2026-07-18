import React, { useEffect, useState, useCallback } from 'react'
import { Home, Users, TrendingUp, Building, UserPlus } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { ZoneFormModal } from '../modals/ZoneFormModal'
import { RoomFormModal } from '../modals/RoomFormModal'
import { TenantFormModal } from '../modals/TenantFormModal'

interface DashboardViewProps {
  onNavigate?: (tab: string) => void
}

export const DashboardView: React.FC<DashboardViewProps> = () => {
  const [stats, setStats] = useState({
    totalZones: 0,
    totalRooms: 0,
    occupiedRooms: 0,
    vacantRooms: 0,
    maintenanceRooms: 0,
    totalTenants: 0,
    maleTenants: 0,
    femaleTenants: 0,
    monthRevenue: 0,
    monthCollectedOnTime: 0,
    monthCollectedDebt: 0,
    monthOutflow: 0,
    monthDebt: 0,
    yearRevenue: 0,
  })
  
  const [revenuePeriod, setRevenuePeriod] = useState<'month' | 'year' | 'custom'>('month')
  const [customStart, setCustomStart] = useState('2026-01')
  const [customEnd, setCustomEnd] = useState('2026-06')
  const [financePeriod, setFinancePeriod] = useState<'month' | 'year' | 'custom'>('month')
  const [financeStart, setFinanceStart] = useState('2026-01')
  const [financeEnd, setFinanceEnd] = useState('2026-06')
  const [allInvoices, setAllInvoices] = useState<any[]>([])
  const [activities, setActivities] = useState<any[]>([])
  
  const [recentPayments, setRecentPayments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [hoveredPoint, setHoveredPoint] = useState<{ x: number; y: number; val: number; label: string } | null>(null)
  const [allExpenses, setAllExpenses] = useState<any[]>([])
  const [appName, setAppName] = useState('Hương Xuân')

  // Modal State
  const [activeModal, setActiveModal] = useState<'room' | 'zone' | 'tenant' | null>(null)

  useEffect(() => {
    function updateAppName() {
      const saved = localStorage.getItem('app_system_settings')
      const savedOwner = localStorage.getItem('app_system_settings_owner')
      const session = JSON.parse(localStorage.getItem('ql_nhatro_session') || '{}')
      if (saved && savedOwner === session.user?.id) {
        try {
          const s = JSON.parse(saved)
          if (s.appName) { setAppName(s.appName); return }
        } catch (e) {}
      }
      setAppName('Hương Xuân')
    }
    updateAppName()
    window.addEventListener('system-settings-changed', updateAppName)
    return () => window.removeEventListener('system-settings-changed', updateAppName)
  }, [])

  // Helper to list all months between start and end (YYYY-MM)
  function getMonthsInRange(start: string, end: string) {
    const months: any[] = []
    let [startY, startM] = start.split('-').map(Number)
    const [endY, endM] = end.split('-').map(Number)
    
    while (startY < endY || (startY === endY && startM <= endM)) {
      months.push(`${startY}-${String(startM).padStart(2, '0')}`)
      startM++
      if (startM > 12) {
        startM = 1
        startY++
      }
    }
    return months
  }

  const loadDashboardData = useCallback(async () => {
    try {
      // Fetch stats
      const { count: zonesCount } = await supabase.from('zones').select('*', { count: 'exact', head: true })
      
      const { count: roomsCount } = await supabase.from('rooms').select('*', { count: 'exact', head: true })
      const { count: vacantCount } = await supabase.from('rooms').select('*', { count: 'exact', head: true }).eq('status', 'available')
      const { count: occupiedCount } = await supabase.from('rooms').select('*', { count: 'exact', head: true }).eq('status', 'occupied')
      const { count: maintenanceCount } = await supabase.from('rooms').select('*', { count: 'exact', head: true }).eq('status', 'maintenance')
      
      const { count: tenantsCount } = await supabase.from('tenants').select('*', { count: 'exact', head: true })
      const { count: maleCount } = await supabase.from('tenants').select('*', { count: 'exact', head: true }).eq('gender', 'Nam')
      const { count: femaleCount } = await supabase.from('tenants').select('*', { count: 'exact', head: true }).eq('gender', 'Nữ')

      const { data: invoicesData } = await supabase.from('invoices').select('total_amount, amount_paid, billing_month, payment_date, created_at, status')
      const { data: expensesData } = await supabase.from('expenses').select('amount, expense_date')
      if (expensesData) setAllExpenses(expensesData)

      let monthRev = 0
      let monthCollectedOnTime = 0
      let monthCollectedDebt = 0
      let monthDebt = 0
      let yearRev = 0

      const now = new Date()
      const currentYear = now.getFullYear()
      const currentMonthNum = now.getMonth() + 1
      const currentMonthStr = `${currentYear}-${String(currentMonthNum).padStart(2, '0')}`

      if (invoicesData && invoicesData.length > 0) {
        setAllInvoices(invoicesData)
        invoicesData.forEach(inv => {
          const paid = inv.status === 'paid' ? (Number(inv.amount_paid || 0) || Number(inv.total_amount || 0)) : Number(inv.amount_paid || 0)
          const total = Number(inv.total_amount || 0)
          const bm = inv.billing_month || ''
          const payDate = inv.payment_date || ''
          
          // Cash Basis Revenue for current month: filter by payment_date instead of billing_month
          if (payDate.startsWith(currentMonthStr)) {
            monthRev += paid
            if (bm === currentMonthStr) {
              monthCollectedOnTime += paid
            } else if (bm < currentMonthStr) {
              monthCollectedDebt += paid
            }
          }
          
          // Outstanding debt on current month's bills
          if (bm === currentMonthStr) {
            monthDebt += Math.max(0, total - paid)
          }

          // Cash Basis Revenue for current year
          if (payDate.startsWith(String(currentYear))) {
            yearRev += paid
          }
        })
      }

      let monthOutflow = 0
      if (expensesData) {
        expensesData.forEach(exp => {
          const amt = Number(exp.amount || 0)
          const dateStr = exp.expense_date || ''
          if (dateStr.startsWith(currentMonthStr)) {
            monthOutflow += amt
          }
        })
      }

      // Fetch recent payments
      const { data: payments } = await supabase
        .from('invoices')
        .select('*, tenants(full_name), rooms(name)')
        .order('created_at', { ascending: false })
        .limit(5)

      // Fetch recent invoices and contracts for activity feed
      const { data: recentInvs } = await supabase
        .from('invoices')
        .select('*, tenants(full_name), rooms(name)')
        .order('created_at', { ascending: false })
        .limit(10)

      const { data: recentContracts } = await supabase
        .from('contracts')
        .select('*, tenants(full_name), rooms(name)')
        .order('created_at', { ascending: false })
        .limit(10)

      const items: any[] = []
      if (recentInvs) {
        recentInvs.forEach((inv: any) => {
          if (inv.status === 'paid') {
            items.push({
              text: `Khách thuê ${inv.tenants?.full_name || 'Khách'} đóng tiền phòng ${inv.rooms?.name || 'P.N/A'}`,
              time: formatRelativeTime(inv.payment_date || inv.created_at),
              date: new Date(inv.payment_date || inv.created_at)
            })
          } else {
            items.push({
              text: `Lập hóa đơn Tháng ${inv.billing_month} cho phòng ${inv.rooms?.name || 'P.N/A'}`,
              time: formatRelativeTime(inv.created_at),
              date: new Date(inv.created_at)
            })
          }
        })
      }
      if (recentContracts) {
        recentContracts.forEach((con: any) => {
          items.push({
            text: `Ký hợp đồng thuê mới phòng ${con.rooms?.name || 'P.N/A'} - Khách: ${con.tenants?.full_name || 'Khách'}`,
            time: formatRelativeTime(con.created_at),
            date: new Date(con.created_at)
          })
        })
      }

      // Sort by date descending and take top 5
      items.sort((a, b) => b.date.getTime() - a.date.getTime())
      setActivities(items.slice(0, 5))

      setStats({
        totalZones: zonesCount || 0,
        totalRooms: roomsCount || 0,
        occupiedRooms: occupiedCount || 0,
        vacantRooms: vacantCount || 0,
        maintenanceRooms: maintenanceCount || 0,
        totalTenants: tenantsCount || 0,
        maleTenants: maleCount || 0,
        femaleTenants: femaleCount || 0,
        monthRevenue: monthRev,
        monthCollectedOnTime: monthCollectedOnTime,
        monthCollectedDebt: monthCollectedDebt,
        monthOutflow: monthOutflow,
        monthDebt: monthDebt,
        yearRevenue: yearRev,
      })

      if (payments) {
        setRecentPayments(payments)
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDashboardData()
    window.addEventListener('refresh-active-view', loadDashboardData)
    return () => window.removeEventListener('refresh-active-view', loadDashboardData)
  }, [loadDashboardData])

  const getCustomRevenue = () => {
    return allInvoices
      .filter(inv => {
        const bm = inv.billing_month || ''
        return bm >= customStart && bm <= customEnd
      })
      .reduce((sum, inv) => sum + Number(inv.total_amount || 0), 0)
  }

  const getSelectedStats = () => {
    let filteredExps: any[] = []
    const now = new Date()
    const currentYear = now.getFullYear()
    const currentMonthNum = now.getMonth() + 1
    const currentMonthStr = `${currentYear}-${String(currentMonthNum).padStart(2, '0')}`

    if (financePeriod === 'month') {
      filteredExps = allExpenses.filter(exp => (exp.expense_date || '').startsWith(currentMonthStr))
    } else if (financePeriod === 'year') {
      filteredExps = allExpenses.filter(exp => (exp.expense_date || '').startsWith(String(currentYear)))
    } else {
      filteredExps = allExpenses.filter(exp => {
        const expMonth = (exp.expense_date || '').substring(0, 7)
        return expMonth >= financeStart && expMonth <= financeEnd
      })
    }

    let revenue = 0
    let collectedOnTime = 0
    let collectedDebt = 0
    let debt = 0
    let outflow = 0

    allInvoices.forEach(inv => {
      const paid = inv.status === 'paid' ? (Number(inv.amount_paid || 0) || Number(inv.total_amount || 0)) : Number(inv.amount_paid || 0)
      const total = Number(inv.total_amount || 0)
      const bm = inv.billing_month || ''
      const payDate = inv.payment_date || ''

      if (financePeriod === 'month') {
        if (payDate.startsWith(currentMonthStr)) {
          revenue += paid
          if (bm === currentMonthStr) {
            collectedOnTime += paid
          } else if (bm < currentMonthStr) {
            collectedDebt += paid
          }
        }
        if (bm === currentMonthStr) {
          debt += Math.max(0, total - paid)
        }
      } else if (financePeriod === 'year') {
        if (payDate.startsWith(String(currentYear))) {
          revenue += paid
          if (bm.startsWith(String(currentYear))) {
            collectedOnTime += paid
          } else {
            collectedDebt += paid
          }
        }
        if (bm.startsWith(String(currentYear))) {
          debt += Math.max(0, total - paid)
        }
      } else {
        const payMonth = payDate.substring(0, 7)
        if (payMonth && payMonth >= financeStart && payMonth <= financeEnd) {
          revenue += paid
          if (bm >= financeStart && bm <= financeEnd) {
            collectedOnTime += paid
          } else {
            collectedDebt += paid
          }
        }
        if (bm >= financeStart && bm <= financeEnd) {
          debt += Math.max(0, total - paid)
        }
      }
    })

    outflow = filteredExps.reduce((sum, exp) => sum + Number(exp.amount || 0), 0)
    const profit = revenue - outflow

    return { revenue, collectedOnTime, collectedDebt, debt, outflow, profit }
  }

  const getSelectedPeriodLabel = () => {
    if (financePeriod === 'month') {
      const now = new Date()
      return `tháng này (${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')})`
    }
    if (financePeriod === 'year') return `năm nay (${new Date().getFullYear()})`
    return `khoảng thời gian (${financeStart} đến ${financeEnd})`
  }

  const getActiveRevenue = () => {
    if (revenuePeriod === 'month') return stats.monthRevenue.toLocaleString('vi-VN') + 'đ'
    if (revenuePeriod === 'year') return stats.yearRevenue.toLocaleString('vi-VN') + 'đ'
    return getCustomRevenue().toLocaleString('vi-VN') + 'đ'
  }

  const getActiveRevenueLabel = () => {
    if (revenuePeriod === 'month') return 'Doanh thu tháng này'
    if (revenuePeriod === 'year') return 'Doanh thu năm nay'
    return `Doanh thu (${customStart} đến ${customEnd})`
  }

  // Calculate Chart data points and paths dynamically from database
  const getChartData = () => {
    const labels: string[] = []
    const values: number[] = []
    
    if (revenuePeriod === 'month') {
      const now = new Date()
      const currentYear = now.getFullYear()
      const currentMonthNum = now.getMonth() + 1
      const currentMonthStr = `${currentYear}-${String(currentMonthNum).padStart(2, '0')}`

      // Group payments of current month by days
      const dayRanges = [
        { label: 'Ngày 5', maxDay: 5 },
        { label: 'Ngày 10', maxDay: 10 },
        { label: 'Ngày 15', maxDay: 15 },
        { label: 'Ngày 20', maxDay: 20 },
        { label: 'Ngày 25', maxDay: 25 },
        { label: 'Ngày 30+', maxDay: 31 }
      ]

      dayRanges.forEach((range, idx) => {
        labels.push(range.label)
        const sum = allInvoices
          .filter(inv => {
            const bm = inv.billing_month || ''
            if (bm !== currentMonthStr) return false
            const dateStr = inv.payment_date || inv.created_at || ''
            if (!dateStr) return false
            const dateObj = new Date(dateStr)
            if (isNaN(dateObj.getTime())) return false
            const day = dateObj.getDate()
            const minDay = idx === 0 ? 1 : dayRanges[idx - 1].maxDay + 1
            return day >= minDay && day <= range.maxDay
          })
          .reduce((acc, curr) => acc + Number(curr.total_amount || 0), 0)
        values.push(sum)
      })
    } else if (revenuePeriod === 'year') {
      const now = new Date()
      const currentYear = now.getFullYear()

      // Group payments by 12 months in current year
      for (let m = 1; m <= 12; m++) {
        labels.push(`Thg ${m}`)
        const mStr = `${currentYear}-${String(m).padStart(2, '0')}`
        const sum = allInvoices
          .filter(inv => inv.billing_month === mStr)
          .reduce((acc, curr) => acc + Number(curr.total_amount || 0), 0)
        values.push(sum)
      }
    } else {
      const months = getMonthsInRange(customStart, customEnd)
      const displayMonths = months.slice(-12) // Limit to 12 months for chart display
      displayMonths.forEach(mStr => {
        const [y, m] = mStr.split('-')
        labels.push(`${m}/${y.slice(2)}`)
        const sum = allInvoices
          .filter(inv => inv.billing_month === mStr)
          .reduce((acc, curr) => acc + Number(curr.total_amount || 0), 0)
        values.push(sum)
      })
    }

    const maxVal = Math.max(...values, 1000)
    const points = values.map((val, idx) => {
      const totalPoints = values.length
      const startX = 50
      const endX = 480
      const x = totalPoints > 1 ? startX + ((endX - startX) / (totalPoints - 1)) * idx : 265
      const y = 150 - (val / maxVal) * 115
      return { cx: x, cy: y, val }
    })

    // Helper to generate smooth cubic Bezier path
    const getBezierPath = (pts: { cx: number; cy: number }[]) => {
      if (pts.length === 0) return ''
      if (pts.length === 1) return `M ${pts[0].cx} ${pts[0].cy}`
      let d = `M ${pts[0].cx} ${pts[0].cy}`
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i]
        const p1 = pts[i + 1]
        const cp1x = p0.cx + (p1.cx - p0.cx) / 2
        const cp1y = p0.cy
        const cp2x = p0.cx + (p1.cx - p0.cx) / 2
        const cp2y = p1.cy
        d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p1.cx} ${p1.cy}`
      }
      return d
    }

    const path = getBezierPath(points)
    const gradPath = points.length > 0 
      ? `${path} L ${points[points.length - 1].cx} 150 L ${points[0].cx} 150 Z`
      : ''

    const unit = maxVal >= 1000000000 ? 'Tỷ VND' : 'Triệu VND'
    const yLabels = maxVal >= 1000000000 
      ? [`${(maxVal / 1000000000).toFixed(1)}B`, `${(maxVal / 2000000000).toFixed(1)}B`, '0']
      : [`${(maxVal / 1000000).toFixed(0)}M`, `${(maxVal / 2000000).toFixed(0)}M`, '0']

    return { labels, points, path, gradPath, unit, yLabels }
  }

  const chartConfig = getChartData()

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px] text-slate-400 font-semibold text-sm">
        Đang tải bảng điều khiển...
      </div>
    )
  }


  return (
    <div className="space-y-4 md:space-y-8 animate-fadeIn">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-[#E1E2EC] pb-4 md:pb-6">
        <div>
          <h2 className="text-xl md:text-3xl font-extrabold text-[#1D3557] tracking-tight font-sans">Bảng điều khiển</h2>
          <p className="text-[#49454F] text-xs md:text-sm mt-0.5">Tổng quan hoạt động kinh doanh nhà trọ {appName}</p>
        </div>
        <div className="grid grid-cols-3 md:flex items-center gap-2 w-full md:w-auto">
          {/* Action 1: Thêm phòng (Màu xanh dương nhạt secondary) */}
          <button 
            onClick={() => setActiveModal('room')}
            className="flex items-center justify-center gap-1.5 px-3 py-2 md:px-5 md:py-2.5 bg-[#4EA8DE] hover:bg-[#4EA8DE]/90 text-white rounded-xl text-xs md:text-sm font-bold shadow-xs transition-all w-full md:w-auto"
          >
            <Home className="h-4 w-4 shrink-0" />
            <span className="md:hidden">Phòng</span>
            <span className="hidden md:inline">Thêm phòng</span>
          </button>
          
          {/* Action 2: Thêm khu vực (Màu xanh dương đậm primary) */}
          <button 
            onClick={() => setActiveModal('zone')}
            className="flex items-center justify-center gap-1.5 px-3 py-2 md:px-5 md:py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-xs md:text-sm font-bold shadow-xs transition-all w-full md:w-auto"
          >
            <Building className="h-4 w-4 shrink-0" />
            <span className="md:hidden">Khu vực</span>
            <span className="hidden md:inline">Thêm khu vực</span>
          </button>

          {/* Action 3: Thêm khách thuê (Màu xanh lá emerald) */}
          <button 
            onClick={() => setActiveModal('tenant')}
            className="flex items-center justify-center gap-1.5 px-3 py-2 md:px-5 md:py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs md:text-sm font-bold shadow-xs transition-all w-full md:w-auto"
          >
            <UserPlus className="h-4 w-4 shrink-0" />
            <span className="md:hidden">Khách</span>
            <span className="hidden md:inline">Thêm khách thuê</span>
          </button>
        </div>
      </div>

      {/* Metrics Grid - M3 Elevated Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Metric 1: Thông tin khu */}
        <div className="bg-white p-6 rounded-[28px] border border-[#E1E2EC] shadow-[0_4px_12px_rgba(0,0,0,0.02)] flex flex-col justify-between min-h-[160px] animate-content-in">
          <div className="flex items-start justify-between w-full">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Thông tin khu</p>
              <h4 className="text-sm font-bold text-[#49454F]">Tổng số khu vực</h4>
              <h3 className="text-4xl font-extrabold text-[#1C1B1F] mt-2">{stats.totalZones}</h3>
            </div>
            <div className="p-3 bg-blue-50 text-blue-600 rounded-[16px] border border-blue-100 shadow-sm shrink-0">
              <Building className="h-6 w-6" />
            </div>
          </div>
          <div className="text-xs text-slate-500 mt-4 pt-2 border-t border-slate-50 flex justify-between">
            <span>Khu đang hoạt động</span>
            <span className="font-bold text-emerald-600">{stats.totalZones} khu</span>
          </div>
        </div>

        {/* Metric 2: Thông tin phòng */}
        <div className="bg-white p-6 rounded-[28px] border border-[#E1E2EC] shadow-[0_4px_12px_rgba(0,0,0,0.02)] flex flex-col justify-between min-h-[160px] animate-content-in">
          <div className="flex items-start justify-between w-full">
            <div className="space-y-1 w-full">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Thông tin phòng</p>
              <div className="flex items-baseline justify-between">
                <h4 className="text-sm font-bold text-[#49454F]">Tổng số phòng</h4>
                <span className="text-2xl font-black text-[#1C1B1F]">{stats.totalRooms}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-4 pt-2 border-t border-slate-50 text-center">
                <div className="bg-emerald-50 rounded-xl p-2 border border-emerald-100">
                  <span className="block text-[10px] text-emerald-700 font-medium">Đang thuê</span>
                  <span className="text-base font-extrabold text-emerald-800">{stats.occupiedRooms}</span>
                </div>
                <div className="bg-blue-50 rounded-xl p-2 border border-blue-100">
                  <span className="block text-[10px] text-blue-700 font-medium">Phòng trống</span>
                  <span className="text-base font-extrabold text-blue-800">{stats.vacantRooms}</span>
                </div>
                <div className="bg-amber-50 rounded-xl p-2 border border-amber-100">
                  <span className="block text-[10px] text-amber-700 font-medium">Đang sửa</span>
                  <span className="text-base font-extrabold text-amber-800">{stats.maintenanceRooms}</span>
                </div>
              </div>
            </div>
            <div className="p-3 bg-[#F3F4FD] text-[#1D3557] rounded-[16px] border border-[#E1E2EC]/50 shadow-sm ml-4 shrink-0">
              <Home className="h-6 w-6" />
            </div>
          </div>
        </div>

        {/* Metric 3: Thông tin người ở */}
        <div className="bg-white p-6 rounded-[28px] border border-[#E1E2EC] shadow-[0_4px_12px_rgba(0,0,0,0.02)] flex flex-col justify-between min-h-[160px] animate-content-in">
          <div className="flex items-start justify-between w-full">
            <div className="space-y-1 w-full">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Thông tin người ở</p>
              <div className="flex items-baseline justify-between">
                <h4 className="text-sm font-bold text-[#49454F]">Tổng số người</h4>
                <span className="text-2xl font-black text-[#1C1B1F]">{stats.totalTenants}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-4 pt-2 border-t border-slate-50 text-center">
                <div className="bg-sky-50 rounded-xl p-2 border border-sky-100">
                  <span className="block text-[10px] text-sky-700 font-medium">Khách Nam</span>
                  <span className="text-base font-extrabold text-sky-800">{stats.maleTenants}</span>
                </div>
                <div className="bg-rose-50 rounded-xl p-2 border border-rose-100">
                  <span className="block text-[10px] text-rose-700 font-medium">Khách Nữ</span>
                  <span className="text-base font-extrabold text-rose-800">{stats.femaleTenants}</span>
                </div>
              </div>
            </div>
            <div className="p-3 bg-purple-50 text-purple-600 rounded-[16px] border border-purple-100 shadow-sm ml-4 shrink-0">
              <Users className="h-6 w-6" />
            </div>
          </div>
        </div>
      </div>

      {/* Financial Health Summary */}
      {(() => {
        const activeStats = getSelectedStats()
        return (
          <div className="bg-white p-6 rounded-[28px] border border-[#E1E2EC] shadow-[0_4px_12px_rgba(0,0,0,0.02)] space-y-4 animate-content-in">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h3 className="font-bold text-base text-[#1C1B1F] flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-[#1D3557]" />
                  Tình hình tài chính {getSelectedPeriodLabel()}
                </h3>
                <p className="text-xs text-slate-500 font-medium">Đối chiếu thu nhập thực tế, các chi phí vận hành và nợ đọng công nợ còn lại.</p>
              </div>

              <div className="flex flex-col items-start sm:items-end gap-2 shrink-0">
                {/* Period selectors */}
                <div className="flex bg-[#F3F4FD] p-1 rounded-full text-xs font-bold w-full sm:w-auto shrink-0 border border-[#E1E2EC]/40">
                  {(['month', 'year', 'custom'] as const).map((p) => (
                    <button
                      key={p}
                      onClick={() => setFinancePeriod(p)}
                      className={`px-4 py-1.5 rounded-full text-center transition-all ${
                        financePeriod === p
                          ? 'bg-[#1D3557] text-white shadow-sm'
                          : 'text-[#49454F] hover:text-[#1C1B1F]'
                      }`}
                    >
                      {p === 'month' ? 'Tháng này' : p === 'year' ? 'Năm nay' : 'Tùy chọn'}
                    </button>
                  ))}
                </div>
                
                {/* Custom date range picker */}
                {financePeriod === 'custom' && (
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 bg-slate-50 border border-slate-200 rounded-2xl p-2.5 sm:p-2 text-[11px] font-bold text-slate-600 animate-content-in">
                    <div className="flex items-center gap-1.5">
                      <span>Từ:</span>
                      <select
                        value={financeStart.split('-')[1]}
                        onChange={(e) => {
                          const [y] = financeStart.split('-')
                          setFinanceStart(`${y}-${e.target.value}`)
                        }}
                        className="bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-[#1D3557] py-0.5 px-2 focus:ring-0 focus:border-slate-300 outline-none"
                      >
                        {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map(m => (
                          <option key={m} value={m}>Tháng {parseInt(m)}</option>
                        ))}
                      </select>
                      <select
                        value={financeStart.split('-')[0]}
                        onChange={(e) => {
                          const [_, m] = financeStart.split('-')
                          setFinanceStart(`${e.target.value}-${m}`)
                        }}
                        className="bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-[#1D3557] py-0.5 px-2 focus:ring-0 focus:border-slate-300 outline-none"
                      >
                        {Array.from({ length: 17 }, (_, i) => String(2020 + i)).map(y => (
                          <option key={y} value={y}>Năm {y}</option>
                        ))}
                      </select>
                    </div>

                    <span className="hidden sm:inline text-slate-300">|</span>

                    <div className="flex items-center gap-1.5">
                      <span>Đến:</span>
                      <select
                        value={financeEnd.split('-')[1]}
                        onChange={(e) => {
                          const [y] = financeEnd.split('-')
                          setFinanceEnd(`${y}-${e.target.value}`)
                        }}
                        className="bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-[#1D3557] py-0.5 px-2 focus:ring-0 focus:border-slate-300 outline-none"
                      >
                        {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map(m => (
                          <option key={m} value={m}>Tháng {parseInt(m)}</option>
                        ))}
                      </select>
                      <select
                        value={financeEnd.split('-')[0]}
                        onChange={(e) => {
                          const [_, m] = financeEnd.split('-')
                          setFinanceEnd(`${e.target.value}-${m}`)
                        }}
                        className="bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-[#1D3557] py-0.5 px-2 focus:ring-0 focus:border-slate-300 outline-none"
                      >
                        {Array.from({ length: 17 }, (_, i) => String(2020 + i)).map(y => (
                          <option key={y} value={y}>Năm {y}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-4 bg-emerald-50/50 border border-emerald-100 rounded-2xl space-y-1">
                <span className="text-[10px] text-emerald-800 font-bold uppercase tracking-wider">Doanh thu thực thu (THU VÀO)</span>
                <p className="text-base md:text-lg font-black text-emerald-700 font-mono">+{activeStats.revenue.toLocaleString('vi-VN')} đ</p>
                <div className="text-[9px] text-slate-500 font-semibold space-y-0.5 mt-1 border-t border-emerald-100/50 pt-1">
                  <div className="flex justify-between"><span>Đúng kỳ:</span> <span>{activeStats.collectedOnTime.toLocaleString('vi-VN')} đ</span></div>
                  <div className="flex justify-between"><span>Thu nợ cũ:</span> <span>{activeStats.collectedDebt.toLocaleString('vi-VN')} đ</span></div>
                </div>
              </div>

              <div className="p-4 bg-rose-50/50 border border-rose-100 rounded-2xl space-y-1">
                <span className="text-[10px] text-rose-800 font-bold uppercase tracking-wider">Tổng chi phí (CHI RA)</span>
                <p className="text-base md:text-lg font-black text-rose-700 font-mono">-{activeStats.outflow.toLocaleString('vi-VN')} đ</p>
                <p className="text-[9px] text-slate-400 font-medium">Chi bảo trì phòng và vận hành cố định</p>
              </div>

              <div className="p-4 bg-amber-50/50 border border-amber-100 rounded-2xl space-y-1">
                <span className="text-[10px] text-amber-800 font-bold uppercase tracking-wider">Công nợ đọng chưa thu</span>
                <p className="text-base md:text-lg font-black text-amber-700 font-mono">{activeStats.debt.toLocaleString('vi-VN')} đ</p>
                <p className="text-[9px] text-slate-400 font-medium">Tiền phòng còn thiếu của các hóa đơn</p>
              </div>

              <div className="p-4 bg-[#1D3557]/5 border border-[#1D3557]/10 rounded-2xl space-y-1">
                <span className="text-[10px] text-[#1D3557] font-bold uppercase tracking-wider">Lợi nhuận thực tế thu được</span>
                <p className={`text-base md:text-lg font-black font-mono ${activeStats.profit >= 0 ? 'text-[#1D3557]' : 'text-rose-600'}`}>
                  {activeStats.profit.toLocaleString('vi-VN')} đ
                </p>
                <p className="text-[9px] text-slate-400 font-medium">Doanh thu thu vào trừ chi phí thực chi</p>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Main Charts & Activity Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Revenue Chart with selector buttons inside top right */}
        <div className="bg-white p-6 rounded-[28px] border border-[#E1E2EC] shadow-[0_4px_12px_rgba(0,0,0,0.02)] lg:col-span-2 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h4 className="font-bold text-lg text-[#1C1B1F] flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-[#1D3557]" />
                Xu hướng doanh thu
              </h4>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-[#1D3557] font-mono">{getActiveRevenue()}</span>
                <span className="text-xs text-[#49454F] font-bold">{getActiveRevenueLabel()}</span>
              </div>
            </div>
            
            {/* Period toggles - M3 Pill shape tab bar */}
            <div className="grid grid-cols-3 md:flex bg-[#F3F4FD] p-1 rounded-full text-xs font-bold w-full md:w-auto shrink-0 border border-[#E1E2EC]/40">
              {(['month', 'year', 'custom'] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => setRevenuePeriod(p)}
                  className={`px-2 md:px-4 py-1.5 rounded-full text-center transition-all ${
                    revenuePeriod === p
                      ? 'bg-[#1D3557] text-white shadow-sm'
                      : 'text-[#49454F] hover:text-[#1C1B1F]'
                  }`}
                >
                  {p === 'month' ? 'Tháng' : p === 'year' ? 'Năm' : 'Tùy chọn'}
                </button>
              ))}
            </div>
          </div>

          {/* Custom period inputs displayed inline when Custom is active */}
          {revenuePeriod === 'custom' && (
            <div className="flex flex-wrap items-center gap-3 p-3 bg-[#F3F4FD] rounded-[16px] border border-[#E1E2EC]/60 animate-fadeIn">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-[#49454F]">Từ:</span>
                <select
                  value={customStart.split('-')[1]}
                  onChange={(e) => {
                    const year = customStart.split('-')[0]
                    setCustomStart(`${year}-${e.target.value}`)
                  }}
                  className="px-3 py-1.5 text-xs border border-[#79747E] rounded-full bg-white font-semibold text-slate-700 focus:outline-none"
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
                  className="px-3 py-1.5 text-xs border border-[#79747E] rounded-full bg-white font-semibold text-slate-700 focus:outline-none"
                >
                  {Array.from({ length: 11 }, (_, i) => String(2020 + i)).map(y => (
                    <option key={y} value={y}>Năm {y}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-[#49454F]">Đến:</span>
                <select
                  value={customEnd.split('-')[1]}
                  onChange={(e) => {
                    const year = customEnd.split('-')[0]
                    setCustomEnd(`${year}-${e.target.value}`)
                  }}
                  className="px-3 py-1.5 text-xs border border-[#79747E] rounded-full bg-white font-semibold text-slate-700 focus:outline-none"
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
                  className="px-3 py-1.5 text-xs border border-[#79747E] rounded-full bg-white font-semibold text-slate-700 focus:outline-none"
                >
                  {Array.from({ length: 11 }, (_, i) => String(2020 + i)).map(y => (
                    <option key={y} value={y}>Năm {y}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
          
          {/* Custom SVG Line Chart */}
          <div className="h-52 md:h-72 w-full flex flex-col items-center justify-center bg-[#F8F9FF] rounded-[20px] p-2.5 border border-[#E1E2EC]/55">
            <div className="flex-1 w-full relative">
               <svg viewBox="0 0 500 190" className="w-full h-full" preserveAspectRatio="none">
                 {/* Grid Lines */}
                 <line x1="50" y1="35" x2="480" y2="35" stroke="#E1E2EC" strokeWidth="0.8" strokeDasharray="3 3" />
                 <line x1="50" y1="92.5" x2="480" y2="92.5" stroke="#E1E2EC" strokeWidth="0.8" strokeDasharray="3 3" />
                 <line x1="50" y1="150" x2="480" y2="150" stroke="#79747E" strokeWidth="1.2" />
                 
                 {/* Chart Line Path */}
                 {chartConfig.path && (
                   <path
                     d={chartConfig.path}
                     fill="none"
                     stroke="#1D3557"
                     strokeWidth="1.8"
                     strokeLinecap="round"
                     strokeLinejoin="round"
                     className="transition-all duration-500"
                   />
                 )}
                 
                 {/* Gradient Area under line */}
                 {chartConfig.gradPath && (
                   <path
                     d={chartConfig.gradPath}
                     fill="url(#chartGrad)"
                     opacity="0.12"
                     className="transition-all duration-500"
                   />
                 )}

                 {/* Data points */}
                 {chartConfig.points.map((pt, idx) => (
                   <g key={idx} className="cursor-pointer">
                     {/* Visual circle */}
                     <circle 
                       cx={pt.cx} 
                       cy={pt.cy} 
                       r="3.5" 
                       fill="#4EA8DE" 
                       stroke="#ffffff" 
                       strokeWidth="1" 
                       className="transition-all duration-300"
                     />
                     {/* Hover target zone */}
                     <circle 
                       cx={pt.cx} 
                       cy={pt.cy} 
                       r="12" 
                       fill="transparent" 
                       onMouseEnter={() => setHoveredPoint({ x: pt.cx, y: pt.cy, val: pt.val, label: chartConfig.labels[idx] })}
                       onMouseLeave={() => setHoveredPoint(null)}
                     />
                   </g>
                 ))}

                 {/* X Axis labels */}
                 {chartConfig.labels.map((lbl, idx) => {
                   const totalPoints = chartConfig.points.length
                   const startX = 50
                   const endX = 480
                   const x = totalPoints > 1 ? startX + ((endX - startX) / (totalPoints - 1)) * idx : 265
                   return (
                     <text 
                       key={idx} 
                       x={x} 
                       y="172" 
                       fontSize="9" 
                       fill="#49454F" 
                       textAnchor="middle" 
                       className="font-bold font-sans"
                     >
                       {lbl}
                     </text>
                   )
                 })}

                 {/* Y Axis labels */}
                 {chartConfig.yLabels.map((lbl, idx) => {
                   const labelY = idx === 0 ? 38 : idx === 1 ? 96 : 153
                   return (
                     <text 
                       key={idx} 
                       x="40" 
                       y={labelY} 
                       fontSize="9" 
                       fill="#49454F" 
                       textAnchor="end" 
                       fontFamily="sans-serif"
                       className="font-semibold"
                     >
                       {lbl}
                     </text>
                   )
                 })}

                 <defs>
                   <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
                     <stop offset="0%" stopColor="#1D3557" />
                     <stop offset="100%" stopColor="#ffffff" />
                   </linearGradient>
                 </defs>
               </svg>

                 {/* Hover Tooltip */}
                 {hoveredPoint && (
                   <div
                     className="absolute z-10 bg-slate-900 text-white text-[10px] font-bold py-1.5 px-2.5 rounded-xl shadow-lg -translate-x-1/2 -translate-y-full pointer-events-none transition-all duration-150 flex flex-col items-center gap-0.5 border border-slate-800"
                     style={{
                       left: `${(hoveredPoint.x / 500) * 100}%`,
                       top: `${(hoveredPoint.y / 190) * 100 - 6}%`
                     }}
                   >
                     <span className="text-[8px] text-slate-400 font-semibold">{hoveredPoint.label}</span>
                     <span className="text-[#4EA8DE] font-mono whitespace-nowrap">{hoveredPoint.val.toLocaleString('vi-VN')} đ</span>
                     <div className="absolute bottom-[-4px] left-1/2 -translate-x-1/2 w-2 h-2 bg-slate-900 rotate-45 border-r border-b border-slate-800" />
                   </div>
                 )}
            </div>
            
            {/* Unit Label moved to the bottom of the chart card */}
            <div className="w-full text-right pt-2 border-t border-[#E1E2EC] mt-1">
              <span className="text-[10px] text-[#49454F] font-bold uppercase tracking-wider">Đơn vị: {chartConfig.unit}</span>
            </div>
          </div>
        </div>

        {/* Recent Activity Card - M3 Elevated */}
        <div className="bg-white p-6 rounded-[28px] border border-[#E1E2EC] shadow-[0_4px_12px_rgba(0,0,0,0.02)] space-y-6">
          <h4 className="font-bold text-lg text-[#1C1B1F]">Hoạt động gần đây</h4>
          <div className="space-y-4">
            {activities.map((act, idx) => (
              <div key={idx} className="flex gap-3 items-start text-sm">
                <div className="mt-1.5 h-2.5 w-2.5 rounded-full bg-[#1D3557] flex-shrink-0" />
                <div className="space-y-0.5">
                  <p className="text-[#1C1B1F] leading-snug font-medium">{act.text}</p>
                  <span className="text-xs text-[#49454F] font-semibold">{act.time}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Payment Table - M3 Outline Card */}
      <div className="bg-white rounded-[28px] border border-[#E1E2EC] shadow-[0_4px_12px_rgba(0,0,0,0.02)] overflow-hidden">
        <div className="p-6 border-b border-[#E1E2EC] flex items-center justify-between">
          <h4 className="font-bold text-lg text-[#1C1B1F]">Tình trạng thanh toán tháng này</h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm text-[#49454F] min-w-[600px]">
            <thead className="bg-[#F3F4FD] text-[#1C1B1F] font-bold border-b border-[#E1E2EC]">
              <tr>
                <th className="px-6 py-4 whitespace-nowrap">Phòng</th>
                <th className="px-6 py-4 whitespace-nowrap">Khách thuê</th>
                <th className="px-6 py-4 whitespace-nowrap">Số tiền</th>
                <th className="px-6 py-4 whitespace-nowrap">Kỳ hóa đơn</th>
                <th className="px-6 py-4 whitespace-nowrap">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E1E2EC]">
              {recentPayments.length > 0 ? (
                recentPayments.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#F3F4FD]/40 transition-colors">
                    <td className="px-6 py-4 font-bold text-[#1C1B1F] whitespace-nowrap">{inv.rooms?.name || 'P.N/A'}</td>
                    <td className="px-6 py-4 font-medium whitespace-nowrap">{inv.tenants?.full_name || 'Khách vãng lai'}</td>
                    <td className="px-6 py-4 font-mono font-bold text-[#1D3557] whitespace-nowrap">{Number(inv.total_amount).toLocaleString('vi-VN')}đ</td>
                    <td className="px-6 py-4 font-mono font-semibold whitespace-nowrap">{inv.billing_month}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`inline-flex px-3 py-1 rounded-full text-xs font-bold ${
                          inv.status === 'paid'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {inv.status === 'paid' ? 'Đã thu' : 'Chờ thu'}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-xs italic text-slate-400">
                    Chưa có hóa đơn thanh toán nào trong kỳ này.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* M3 Modal Popups */}
      <ZoneFormModal
        isOpen={activeModal === 'zone'}
        onClose={() => setActiveModal(null)}
        onSuccess={loadDashboardData}
      />

      <RoomFormModal
        isOpen={activeModal === 'room'}
        onClose={() => setActiveModal(null)}
        onSuccess={loadDashboardData}
      />

      <TenantFormModal
        isOpen={activeModal === 'tenant'}
        onClose={() => setActiveModal(null)}
        onSuccess={loadDashboardData}
      />
    </div>
  )
}

function formatRelativeTime(dateStr: string): string {
  if (!dateStr) return 'Vừa xong';
  try {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    
    if (diffMins < 1) return 'Vừa xong';
    if (diffMins < 60) return `${diffMins} phút trước`;
    
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} giờ trước`;
    
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return 'Hôm qua';
    if (diffDays < 7) return `${diffDays} ngày trước`;
    
    return date.toLocaleDateString('vi-VN');
  } catch {
    return 'Mới đây';
  }
}
