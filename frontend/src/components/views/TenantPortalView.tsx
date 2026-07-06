import React, { useState, useEffect, useRef } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { User, Zap, FileText, Send, LogOut, CheckCircle, RefreshCw, Sparkles, QrCode, Info, Menu, Bell, Eye, Download } from 'lucide-react'

interface TenantPortalViewProps {
  tenantId: string
  tenantName: string
  onSignOut: () => void
}

export const TenantPortalView: React.FC<TenantPortalViewProps> = ({ tenantId, tenantName, onSignOut }) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'roommates' | 'utilities' | 'invoices' | 'chat' | 'notifications'>('profile')
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [tenantData, setTenantData] = useState<any>(null)
  const [roomData, setRoomData] = useState<any>(null)
  const [roommates, setRoommates] = useState<any[]>([])
  const [invoices, setInvoices] = useState<any[]>([])
  const [messages, setMessages] = useState<any[]>([])
  const [newMessage, setNewMessage] = useState('')
  const [loading, setLoading] = useState(true)
  
  // Edit Request State
  const [showEditRequest, setShowEditRequest] = useState(false)
  const [editRequestContent, setEditRequestContent] = useState('')
  const [requestSuccess, setRequestSuccess] = useState('')

  // Pay QR Modal State
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null)
  const [detailInvoice, setDetailInvoice] = useState<any>(null)

  // Notifications State
  const [systemNotifications, setSystemNotifications] = useState<any[]>([])
  const [lastReadNotifications, setLastReadNotifications] = useState<number>(() => {
    return Number(localStorage.getItem(`last_read_notifications_${tenantId}`) || 0)
  })

  const chatEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    async function loadTenantDetails() {
      try {
        setLoading(true)
        // 1. Get Tenant details
        const { data: tenant } = await supabase.from('tenants').select('*').eq('id', tenantId).single()
        if (tenant) {
          setTenantData(tenant)
        }

        // 2. Get active contract to resolve room
        const { data: contract } = await supabase
          .from('contracts')
          .select('*, rooms(*)')
          .eq('tenant_id', tenantId)
          .eq('status', 'active')
          .maybeSingle()
        
        if (contract && contract.rooms) {
          setRoomData(contract.rooms)
          
          // 3. Load roommates (other active contracts in same room)
          const { data: roommatesContracts } = await supabase
            .from('contracts')
            .select('*, tenants(*)')
            .eq('room_id', contract.room_id)
            .eq('status', 'active')
          
          if (roommatesContracts) {
            const list = roommatesContracts
              .map((c: any) => c.tenants)
              .filter((t: any) => t && t.id !== tenantId)
            setRoommates(list)
          }

          // 4. Load invoices
          const { data: invData } = await supabase
            .from('invoices')
            .select('*')
            .eq('room_id', contract.room_id)
            .order('billing_month', { ascending: false })
          setInvoices(invData || [])
        }
      } catch (err) {
        console.error('Error loading tenant portal details:', err)
      } finally {
        setLoading(false)
      }
    }
    loadTenantDetails()
  }, [tenantId])

  // Load system notifications
  useEffect(() => {
    async function loadNotifications() {
      try {
        const { data } = await supabase
          .from('notifications')
          .select('*')
          .order('timestamp', { ascending: false })
        if (data) {
          setSystemNotifications(data)
        }
      } catch (err) {
        console.error('Error loading notifications:', err)
      }
    }
    loadNotifications()
    const interval = setInterval(loadNotifications, 6000)
    return () => clearInterval(interval)
  }, [])

  // Filter notifications relevant to this specific tenant
  const tenantNotifications = systemNotifications.filter(notif => {
    if (!tenantData || !roomData) return false
    
    // Check invoice matching
    if (notif.invoice_id) {
      const matchInvoice = invoices.some(inv => inv.id === notif.invoice_id)
      if (matchInvoice) return true
    }

    const titleLower = (notif.title || '').toLowerCase()
    const msgLower = (notif.message || '').toLowerCase()
    const nameLower = (tenantData.full_name || '').toLowerCase()
    const roomLower = (roomData.name || '').toLowerCase()

    // Match by name or room name keywords
    return titleLower.includes(nameLower) || 
           msgLower.includes(nameLower) || 
           titleLower.includes(roomLower) || 
           msgLower.includes(roomLower)
  })

  // Save read notifications timestamp on selecting 'notifications' tab
  useEffect(() => {
    if (activeTab === 'notifications') {
      const now = Date.now()
      localStorage.setItem(`last_read_notifications_${tenantId}`, String(now))
      setLastReadNotifications(now)
    }
  }, [activeTab, tenantId])

  // Count of unread notifications for badge
  const unreadCount = tenantNotifications.filter(notif => {
    const notifTime = new Date(notif.timestamp).getTime()
    return notifTime > lastReadNotifications
  }).length

  // Load and poll chat messages
  useEffect(() => {
    async function loadMessages() {
      try {
        const { data } = await supabase
          .from('messages')
          .select('*')
          .eq('tenant_id', tenantId)
          .order('created_at', { ascending: true })
        if (data) {
          setMessages(data)
        }
      } catch (err) {
        console.error('Error loading messages:', err)
      }
    }
    
    loadMessages()
    const interval = setInterval(loadMessages, 4000)
    return () => clearInterval(interval)
  }, [tenantId])

  // Scroll chat to bottom
  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages])

  const handleSendMessage = async (e?: React.FormEvent, customContent?: string) => {
    if (e) e.preventDefault()
    const contentToSend = customContent || newMessage
    if (!contentToSend.trim()) return

    try {
      const payload = {
        tenant_id: tenantId,
        sender: 'tenant',
        content: contentToSend
      }
      const { data, error } = await supabase.from('messages').insert(payload).select().single()
      if (error) throw error
      if (data) {
        setMessages(prev => [...prev, data])
      }
      if (!customContent) {
        setNewMessage('')
      }
    } catch (err) {
      console.error('Error sending message:', err)
    }
  }

  const handlePrintPDF = (inv: any) => {
    // 1. Remove old print area if exists
    const oldArea = document.getElementById('invoice-print-area')
    if (oldArea) oldArea.remove()

    // 2. Create the print container
    const printArea = document.createElement('div')
    printArea.id = 'invoice-print-area'
    
    // Style print area to only show during printing
    const style = document.createElement('style')
    style.innerHTML = `
      @media screen {
        #invoice-print-area { display: none !important; }
      }
      @media print {
        body > *:not(#invoice-print-area) { display: none !important; }
        #invoice-print-area { display: block !important; width: 100%; }
        
        /* Premium Invoice Styles */
        #invoice-print-area { font-family: 'Helvetica Neue', Arial, sans-serif; padding: 20px; color: #333; line-height: 1.5; }
        .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #1D3557; padding-bottom: 20px; }
        .header h1 { margin: 0; color: #1D3557; font-size: 24px; text-transform: uppercase; }
        .header p { margin: 5px 0 0 0; color: #666; font-size: 14px; }
        .info-grid { display: grid; grid-template-cols: 1fr 1fr; gap: 15px; margin-bottom: 30px; font-size: 13px; }
        .info-item span { font-weight: bold; color: #555; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 30px; font-size: 13px; }
        th, td { padding: 12px 15px; text-align: left; border-bottom: 1px solid #ddd; }
        th { background-color: #f8f9ff; color: #1D3557; font-weight: bold; }
        .total-section { text-align: right; font-size: 14px; margin-top: 20px; }
        .total-row { display: flex; justify-content: flex-end; gap: 20px; margin-bottom: 8px; }
        .total-row.grand { font-size: 18px; font-weight: bold; color: #1D3557; border-top: 1.5px solid #1D3557; padding-top: 10px; margin-top: 10px; }
        .footer { text-align: center; margin-top: 50px; font-size: 11px; color: #888; border-top: 1px solid #eee; padding-top: 20px; }
      }
    `
    document.head.appendChild(style)

    const totalService = (inv.total_amount || 0) - (inv.base_rent || 0) - (inv.old_debt || 0)

    printArea.innerHTML = `
      <div class="header">
        <h1>HÓA ĐƠN TIỀN PHÒNG & DỊCH VỤ</h1>
        <p>Kỳ hóa đơn: Tháng ${inv.billing_month}</p>
      </div>
      <div class="info-grid">
        <div class="info-item"><span>Nhà trọ:</span> Hương Xuân</div>
        <div class="info-item"><span>Phòng trọ:</span> ${roomData?.name || 'N/A'}</div>
        <div class="info-item"><span>Khách thuê đại diện:</span> ${tenantData?.full_name || 'N/A'}</div>
        <div class="info-item"><span>Ngày tạo hóa đơn:</span> ${inv.created_at ? new Date(inv.created_at).toLocaleDateString('vi-VN') : 'N/A'}</div>
      </div>
      <table>
        <thead>
          <tr>
            <th>Hạng mục</th>
            <th>Chỉ số cũ</th>
            <th>Chỉ số mới</th>
            <th>Tiêu thụ</th>
            <th>Đơn giá</th>
            <th>Thành tiền</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Tiền thuê phòng cố định</td>
            <td>-</td>
            <td>-</td>
            <td>-</td>
            <td>-</td>
            <td>${Number(inv.base_rent || 0).toLocaleString('vi-VN')} đ</td>
          </tr>
          <tr>
            <td>Tiền điện</td>
            <td>${inv.electricity_old || 0} kWh</td>
            <td>${inv.electricity_new || 0} kWh</td>
            <td>${(inv.electricity_new || 0) - (inv.electricity_old || 0)} kWh</td>
            <td>${Number(inv.electricity_price || 0).toLocaleString('vi-VN')} đ</td>
            <td>${Number(inv.electricity_total || 0).toLocaleString('vi-VN')} đ</td>
          </tr>
          <tr>
            <td>Tiền nước</td>
            <td>${inv.water_old || 0} m³</td>
            <td>${inv.water_new || 0} m³</td>
            <td>${(inv.water_new || 0) - (inv.water_old || 0)} m³</td>
            <td>${Number(inv.water_price || 0).toLocaleString('vi-VN')} đ</td>
            <td>${Number(inv.water_total || 0).toLocaleString('vi-VN')} đ</td>
          </tr>
          <tr>
            <td>Dịch vụ khác (Rác, internet, dọn dẹp...)</td>
            <td>-</td>
            <td>-</td>
            <td>-</td>
            <td>-</td>
            <td>${Number(totalService).toLocaleString('vi-VN')} đ</td>
          </tr>
          ${inv.old_debt ? `
          <tr>
            <td>Nợ cũ cộng dồn (kỳ trước)</td>
            <td>-</td>
            <td>-</td>
            <td>-</td>
            <td>-</td>
            <td>${Number(inv.old_debt || 0).toLocaleString('vi-VN')} đ</td>
          </tr>
          ` : ''}
        </tbody>
      </table>

      <div class="total-section">
        <div class="total-row">
          <span>Cộng tiền phòng & dịch vụ:</span>
          <strong>${Number(inv.total_amount || 0).toLocaleString('vi-VN')} đ</strong>
        </div>
        <div class="total-row">
          <span>Đã trả thực tế:</span>
          <strong>${Number(inv.amount_paid || 0).toLocaleString('vi-VN')} đ</strong>
        </div>
        <div class="total-row grand">
          <span>Còn lại phải thu:</span>
          <span>${Number((inv.total_amount || 0) - (inv.amount_paid || 0)).toLocaleString('vi-VN')} đ</span>
        </div>
      </div>

      <div class="footer">
        <p>Cảm ơn quý khách đã thuê phòng tại nhà trọ Hương Xuân.</p>
        <p>Hóa đơn được xuất tự động từ hệ thống quản lý nhà trọ.</p>
      </div>
    `
    document.body.appendChild(printArea)
    
    // Trigger print
    setTimeout(() => {
      window.print()
      // Cleanup after print dialog closes
      setTimeout(() => {
        printArea.remove()
        style.remove()
      }, 500)
    }, 100)
  }

  const handleSendEditRequest = async () => {
    if (!editRequestContent.trim()) return
    const msgText = `[Yêu cầu sửa thông tin]: ${editRequestContent}`
    await handleSendMessage(undefined, msgText)
    setEditRequestContent('')
    setShowEditRequest(false)
    setRequestSuccess('Yêu cầu chỉnh sửa của bạn đã được gửi thành công đến chủ trọ!')
    setTimeout(() => setRequestSuccess(''), 5000)
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#F8F9FF] text-[#1C1B1F] font-sans antialiased">
      {/* Sidebar (Material 3 style) */}
      <aside className={`bg-[#F3F4FD] flex flex-col border-r border-[#E1E2EC] py-6 transition-all duration-300 ${
        isCollapsed ? 'w-20 px-2' : 'w-72 px-4'
      } shrink-0`}>
        {/* Brand Header & Toggle */}
        <div className={`flex items-center mb-6 shrink-0 ${
          isCollapsed ? 'justify-center' : 'justify-between px-3'
        }`}>
          {!isCollapsed && (
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 bg-[#1D3557] rounded-[12px] flex items-center justify-center font-black text-white text-base shadow-sm shrink-0">
                KT
              </div>
              <div className="min-w-0">
                <h1 className="font-extrabold text-sm tracking-tight text-[#1D3557] truncate max-w-[130px]">{tenantName}</h1>
                <p className="text-[9px] text-[#4ea8de] font-bold uppercase tracking-wider">Khách thuê</p>
              </div>
            </div>
          )}
          {isCollapsed && (
            <div className="h-10 w-10 bg-[#1D3557] rounded-[12px] flex items-center justify-center font-black text-white text-base shadow-sm shrink-0">
              KT
            </div>
          )}
          <button 
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="p-2 text-[#49454F] hover:text-[#1C1B1F] rounded-full hover:bg-[#E1E2EC] transition-all ml-1 shrink-0"
            title={isCollapsed ? "Mở rộng" : "Thu gọn"}
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 space-y-1 px-1">
          {[
            { id: 'profile', label: 'Thông tin', icon: User },
            { id: 'notifications', label: 'Thông báo', icon: Bell },
            { id: 'utilities', label: 'Chỉ số điện nước', icon: Zap },
            { id: 'invoices', label: 'Hóa đơn & QR', icon: FileText },
            { id: 'chat', label: 'Nhắn tin chủ trọ', icon: Send }
          ].map((item) => {
            const Icon = item.icon
            const isActive = activeTab === item.id
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id as any)}
                className={`w-full flex items-center rounded-full text-sm font-semibold transition-all duration-200 relative group ${
                  isCollapsed ? 'justify-center py-3 px-0' : 'gap-3 px-4 py-3'
                } ${
                  isActive
                    ? 'bg-[#1D3557] text-white shadow-sm'
                    : 'text-[#49454F] hover:bg-[#E1E2EC]/50 hover:text-[#1C1B1F]'
                }`}
                title={isCollapsed ? item.label : undefined}
              >
                <div className={`p-1 rounded-full transition-colors relative ${isActive ? 'bg-white/10' : ''}`}>
                  <Icon className="h-5 w-5" />
                  {item.id === 'notifications' && unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 h-3.5 w-3.5 bg-rose-600 text-white rounded-full flex items-center justify-center text-[8px] font-black border border-white">
                      {unreadCount}
                    </span>
                  )}
                </div>
                {!isCollapsed && <span>{item.label}</span>}
              </button>
            )
          })}
        </nav>

        {/* Log Out Button at the Bottom */}
        <div className="pt-4 border-t border-[#E1E2EC] px-1 shrink-0">
          <button 
            onClick={onSignOut}
            className={`w-full flex items-center rounded-full text-sm font-semibold transition-all duration-200 ${
              isCollapsed ? 'justify-center py-3 px-0' : 'gap-3 px-4 py-3'
            } text-rose-600 hover:bg-rose-50`}
            title={isCollapsed ? "Đăng xuất" : undefined}
          >
            <div className="p-1">
              <LogOut className="h-5 w-5" />
            </div>
            {!isCollapsed && <span>Đăng xuất</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="h-16 border-b border-[#E1E2EC] bg-[#F8F9FF] px-8 flex items-center justify-between z-10 shrink-0">
          <div>
            <h2 className="text-base font-extrabold text-[#1D3557]">
              {activeTab === 'profile' && 'Thông tin cá nhân & phòng ở'}
              {activeTab === 'notifications' && 'Thông báo từ quản lý nhà trọ'}
              {activeTab === 'utilities' && 'Chỉ số điện nước hàng tháng'}
              {activeTab === 'invoices' && 'Hóa đơn thanh toán & Mã QR'}
              {activeTab === 'chat' && 'Nhắn tin với chủ trọ'}
            </h2>
          </div>
        </header>

        {/* Page Container */}
        <main className="flex-1 overflow-y-auto p-8 bg-[#F8F9FF]">
          <div className="max-w-[1000px] mx-auto">
            {loading ? (
              <div className="flex items-center justify-center py-20 text-slate-400 text-sm font-semibold gap-2 animate-pulse">
                <RefreshCw className="h-5 w-5 animate-spin" />
                Đang tải dữ liệu...
              </div>
            ) : (
              <>
                {requestSuccess && (
                  <div className="mb-4 p-4 bg-emerald-50 border border-emerald-100 text-emerald-800 text-xs font-bold rounded-2xl flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 text-emerald-500" />
                    {requestSuccess}
                  </div>
                )}

            {/* Notifications Tab */}
            {activeTab === 'notifications' && (
              <div className="bg-white rounded-3xl border border-slate-200/40 p-6 shadow-sm space-y-4">
                <div className="border-b border-slate-100 pb-4 flex justify-between items-center">
                  <div>
                    <h3 className="text-sm font-bold text-[#1D3557] uppercase tracking-wider flex items-center gap-2">
                      <Bell className="h-4.5 w-4.5 text-[#4EA8DE]" />
                      Thông báo từ quản lý nhà trọ
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-1">Các cập nhật về phòng, hóa đơn và nhắc nhở từ Ban quản lý.</p>
                  </div>
                </div>

                <div className="space-y-3.5">
                  {tenantNotifications.length === 0 ? (
                    <div className="py-16 text-center text-slate-400 text-xs italic">
                      Hiện tại không có thông báo nào dành riêng cho bạn.
                    </div>
                  ) : (
                    tenantNotifications.map((notif) => {
                      const isAlert = notif.type === 'invoice_due' || notif.type === 'invoice_overdue' || notif.type === 'overdue'
                      return (
                        <div 
                          key={notif.id} 
                          className={`p-4.5 rounded-2xl border transition-all flex gap-3.5 items-start ${
                            isAlert 
                              ? 'bg-rose-50/20 border-rose-100/50 hover:bg-rose-50/30' 
                              : 'bg-slate-50/30 border-slate-200/40 hover:bg-slate-50/60'
                          }`}
                        >
                          <div className={`p-2.5 rounded-xl shrink-0 ${
                            isAlert ? 'bg-rose-100/50 text-rose-600' : 'bg-blue-50/60 text-blue-600'
                          }`}>
                            <Bell className="h-4 w-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-baseline gap-2">
                              <h4 className="text-xs font-bold text-slate-800 truncate">{notif.title}</h4>
                              <span className="text-[9px] text-slate-400 font-mono shrink-0">
                                {new Date(notif.timestamp).toLocaleString('vi-VN')}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 font-medium leading-relaxed mt-1 whitespace-pre-wrap">{notif.message}</p>
                            
                            {notif.invoice_id && (
                              <button
                                onClick={() => {
                                  setActiveTab('invoices')
                                }}
                                className="mt-2 text-[10px] font-bold text-[#1D3557] hover:text-[#4EA8DE] transition-colors flex items-center gap-1"
                              >
                                Xem hóa đơn liên quan &rarr;
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            )}

            {/* Profile Tab */}
            {activeTab === 'profile' && tenantData && (
              <div className="bg-white rounded-3xl border border-slate-200/40 p-6 shadow-sm space-y-6">
                <div className="flex flex-col md:flex-row items-center md:items-start gap-6 pb-6 border-b border-slate-100">
                  <div className="h-28 w-28 rounded-2xl overflow-hidden border-2 border-slate-100 bg-slate-50 flex items-center justify-center shrink-0 shadow-inner">
                    {tenantData.avatar_url ? (
                      <img src={tenantData.avatar_url} alt={tenantData.full_name} className="w-full h-full object-cover" />
                    ) : (
                      <User className="h-16 w-16 text-slate-300" />
                    )}
                  </div>
                  <div className="text-center md:text-left space-y-2 flex-1">
                    <h2 className="text-xl font-extrabold text-[#1D3557]">{tenantData.full_name}</h2>
                    <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                      <span className="px-3 py-1 bg-[#1D3557]/5 text-[#1D3557] text-[10px] font-bold uppercase rounded-lg">
                        Phòng: {roomData ? roomData.name : 'Chưa nhận phòng'}
                      </span>
                      {roomData && (
                        <span className="px-3 py-1 bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase rounded-lg">
                          Giá thuê: {Number(roomData.rent_price).toLocaleString('vi-VN')} đ/tháng
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 font-medium">Khách thuê hoạt động từ: {tenantData.arrival_date ? new Date(tenantData.arrival_date).toLocaleDateString('vi-VN') : 'N/A'}</p>
                  </div>
                  <button
                    onClick={() => setShowEditRequest(true)}
                    className="px-4 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-100 text-rose-800 text-xs font-bold rounded-xl transition-all shadow-sm"
                  >
                    Yêu cầu sửa thông tin
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <h3 className="text-xs font-bold text-[#1D3557] uppercase tracking-wider">Hồ Sơ Cá Nhân</h3>
                    <div className="space-y-3.5 py-1">
                      <div className="flex justify-between text-xs border-b border-slate-100/50 pb-2">
                        <span className="text-slate-500 font-semibold">Số điện thoại:</span>
                        <span className="text-slate-800 font-bold">{tenantData.phone || 'Chưa cung cấp'}</span>
                      </div>
                      <div className="flex justify-between text-xs border-b border-slate-100/50 pb-2">
                        <span className="text-slate-500 font-semibold">Số CCCD:</span>
                        <span className="text-slate-800 font-mono font-bold">{tenantData.id_card || 'Chưa cung cấp'}</span>
                      </div>
                      <div className="flex justify-between text-xs border-b border-slate-100/50 pb-2">
                        <span className="text-slate-500 font-semibold">Giới tính:</span>
                        <span className="text-slate-800 font-bold">{tenantData.gender || 'Nam'}</span>
                      </div>
                      <div className="flex justify-between text-xs pb-1">
                        <span className="text-slate-500 font-semibold">Năm sinh:</span>
                        <span className="text-slate-800 font-bold">{tenantData.birth_year || 'N/A'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h3 className="text-xs font-bold text-[#1D3557] uppercase tracking-wider">Thông Tin Đăng Ký Tạm Trú</h3>
                    <div className="space-y-3.5 py-1">
                      <div className="flex justify-between text-xs border-b border-slate-100/50 pb-2">
                        <span className="text-slate-500 font-semibold">Quê quán:</span>
                        <span className="text-slate-800 font-bold">{tenantData.hometown || 'Chưa cung cấp'}</span>
                      </div>
                      <div className="flex justify-between text-xs border-b border-slate-100/50 pb-2">
                        <span className="text-slate-500 font-semibold">Đăng ký HKTT:</span>
                        <span className="text-slate-800 font-bold text-right max-w-[200px] leading-relaxed">{tenantData.permanent_address || 'Chưa cung cấp'}</span>
                      </div>
                      <div className="flex justify-between text-xs border-b border-slate-100/50 pb-2">
                        <span className="text-slate-500 font-semibold">Nghề nghiệp:</span>
                        <span className="text-slate-800 font-bold">{tenantData.occupation || 'Tự do'}</span>
                      </div>
                      <div className="flex justify-between text-xs pb-1">
                        <span className="text-slate-500 font-semibold">Lý do tạm trú:</span>
                        <span className="text-slate-800 font-bold">{tenantData.reason || 'Thuê nhà để ở'}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {showEditRequest && (
                  <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl w-full max-w-md p-6 border border-slate-100 shadow-2xl space-y-4">
                      <h3 className="text-sm font-extrabold text-[#1D3557] uppercase tracking-wider flex items-center gap-2">
                        <Sparkles className="h-5 w-5 text-[#4EA8DE]" />
                        Gửi yêu cầu chỉnh sửa hồ sơ
                      </h3>
                      <p className="text-xs text-slate-500 font-medium leading-relaxed">
                        Hãy mô tả lại thông tin bị sai sót để chủ trọ (admin) cập nhật chính xác lại hồ sơ tạm trú cho bạn.
                      </p>
                      <textarea
                        required
                        rows={4}
                        value={editRequestContent}
                        onChange={(e) => setEditRequestContent(e.target.value)}
                        placeholder="Ví dụ: Họ tên bị viết sai chính tả, chính xác là Nguyễn Văn Anh / Hoặc Số CCCD bị nhập thiếu số..."
                        className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 leading-relaxed"
                      />
                      <div className="flex items-center justify-end gap-2.5 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowEditRequest(false)
                            setEditRequestContent('')
                          }}
                          className="px-4 py-2 border border-slate-250 rounded-xl text-slate-600 hover:bg-slate-50 text-xs font-semibold"
                        >
                          Hủy bỏ
                        </button>
                        <button
                          type="button"
                          onClick={handleSendEditRequest}
                          className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-sm"
                        >
                          Gửi yêu cầu
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Roommates Section in Profile */}
                <div className="border-t border-slate-100 pt-6 space-y-4">
                  <div>
                    <h3 className="text-xs font-bold text-[#1D3557] uppercase tracking-wider">Người ở cùng phòng</h3>
                    <p className="text-[11px] text-slate-500 font-semibold">Danh sách thành viên đăng ký ở cùng trong phòng trọ của bạn.</p>
                  </div>

                  {roommates.length === 0 ? (
                    <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 text-slate-400 text-xs italic text-center">
                      Bạn hiện đang ở một mình (không có người ở cùng phòng đăng ký).
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {roommates.map(rm => (
                        <div key={rm.id} className="flex items-center gap-4 p-4 border border-slate-200/40 rounded-2xl bg-slate-50/50">
                          <div className="h-12 w-12 rounded-xl bg-slate-100 flex items-center justify-center border border-slate-200 shrink-0">
                            {rm.avatar_url ? (
                              <img src={rm.avatar_url} alt={rm.full_name} className="w-full h-full object-cover rounded-xl" />
                            ) : (
                              <User className="h-6 w-6 text-slate-400" />
                            )}
                          </div>
                          <div className="flex-1 space-y-0.5 min-w-0">
                            <h3 className="text-xs font-bold text-[#1D3557] truncate">{rm.full_name}</h3>
                            <p className="text-[10px] text-slate-500 font-semibold">SĐT: {rm.phone || 'Chưa cập nhật'}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Utilities Tab */}
            {activeTab === 'utilities' && (
              <div className="bg-white rounded-3xl border border-slate-200/40 p-6 shadow-sm space-y-6">
                <div className="pb-3 border-b border-slate-100">
                  <h2 className="text-base font-extrabold text-[#1D3557]">Chỉ số điện nước tiêu thụ</h2>
                  <p className="text-xs text-slate-500 font-medium">Báo cáo lịch sử số điện (kWh) và số nước (m3) tiêu thụ hàng tháng.</p>
                </div>

                {invoices.length === 0 ? (
                  <div className="text-center py-10 text-slate-400 text-xs italic">
                    Chưa có chỉ số điện nước được cập nhật hoặc phòng chưa có hóa đơn thanh toán nào.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-bold text-slate-500 uppercase tracking-wider bg-slate-50/80">
                          <th className="py-3 px-4">Tháng</th>
                          <th className="py-3 px-4">Chỉ số Điện cũ</th>
                          <th className="py-3 px-4">Chỉ số Điện mới</th>
                          <th className="py-3 px-4">Sử dụng (kWh)</th>
                          <th className="py-3 px-4">Chỉ số Nước cũ</th>
                          <th className="py-3 px-4">Chỉ số Nước mới</th>
                          <th className="py-3 px-4">Sử dụng (m3)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                        {invoices.map(inv => {
                          const eUse = Number(inv.electricity_curr || 0) - Number(inv.electricity_prev || 0)
                          const wUse = Number(inv.water_curr || 0) - Number(inv.water_prev || 0)
                          return (
                            <tr key={inv.id} className="hover:bg-slate-50/50">
                              <td className="py-3.5 px-4 font-bold text-[#1D3557]">{inv.billing_month}</td>
                              <td className="py-3.5 px-4 font-mono font-bold text-slate-500">{inv.electricity_prev}</td>
                              <td className="py-3.5 px-4 font-mono font-bold text-slate-800">{inv.electricity_curr}</td>
                              <td className="py-3.5 px-4">
                                <span className="px-2.5 py-0.5 bg-amber-50 text-amber-700 font-bold rounded-lg font-mono">
                                  {eUse >= 0 ? eUse : 0} kWh
                                </span>
                              </td>
                              <td className="py-3.5 px-4 font-mono font-bold text-slate-500">{inv.water_prev}</td>
                              <td className="py-3.5 px-4 font-mono font-bold text-slate-800">{inv.water_curr}</td>
                              <td className="py-3.5 px-4">
                                <span className="px-2.5 py-0.5 bg-sky-50 text-sky-700 font-bold rounded-lg font-mono">
                                  {wUse >= 0 ? wUse : 0} m3
                                </span>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Invoices Tab */}
            {activeTab === 'invoices' && (
              <div className="bg-white rounded-3xl border border-slate-200/40 p-6 shadow-sm space-y-6">
                <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-extrabold text-[#1D3557]">Hóa đơn thanh toán</h2>
                    <p className="text-xs text-slate-500 font-medium">Kiểm tra trạng thái hóa đơn hàng tháng và quét mã VietQR chuyển khoản nhanh.</p>
                  </div>
                </div>

                {invoices.length === 0 ? (
                  <div className="text-center py-10 text-slate-400 text-xs italic">
                    Phòng chưa phát sinh hóa đơn tiền phòng nào.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {invoices.map(inv => {
                      const isPaid = inv.status === 'paid'
                      return (
                        <div key={inv.id} className="flex flex-col md:flex-row md:items-center justify-between p-4.5 border border-slate-200/40 rounded-2xl bg-white hover:shadow-sm transition-all gap-4">
                          <div className="space-y-1 flex-1">
                            <div className="flex items-center gap-2.5">
                              <span className="text-sm font-extrabold text-[#1D3557]">Hóa Đơn Tháng {inv.billing_month}</span>
                              <span className={`px-2.5 py-0.5 rounded-lg text-[9px] font-bold uppercase ${
                                isPaid ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                              }`}>
                                {isPaid ? 'Đã thanh toán' : 'Chờ thanh toán'}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 font-medium flex items-center gap-2">
                              <span>Tiền phòng: {Number(inv.base_rent || 0).toLocaleString('vi-VN')}đ</span>
                              <span className="text-slate-300">|</span>
                              <span>Dịch vụ: {Number((inv.total_amount || 0) - (inv.base_rent || 0)).toLocaleString('vi-VN')}đ</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-4 justify-between md:justify-end">
                            <div className="text-right">
                              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Tổng cộng</p>
                              <p className="text-sm font-extrabold text-[#1D3557] font-mono">
                                {Number(inv.total_amount).toLocaleString('vi-VN')}đ
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                onClick={() => setDetailInvoice(inv)}
                                className="flex items-center gap-1 px-3 py-2 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl text-xs font-bold transition-all"
                                title="Xem chi tiết"
                              >
                                <Eye className="h-4 w-4" />
                                Chi tiết
                              </button>
                              <button
                                onClick={() => handlePrintPDF(inv)}
                                className="flex items-center gap-1 px-3 py-2 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl text-xs font-bold transition-all"
                                title="Xuất PDF"
                              >
                                <Download className="h-4 w-4" />
                                Xuất PDF
                              </button>
                              {!isPaid && (
                                <button
                                  onClick={() => setSelectedInvoice(inv)}
                                  className="flex items-center gap-1.5 px-3.5 py-2 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-[#1D3557]/10"
                                >
                                  <QrCode className="h-4 w-4" />
                                  Thanh toán QR
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}

                {/* VietQR Payment Modal */}
                {selectedInvoice && (
                  <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl w-full max-w-sm border border-slate-100 shadow-2xl overflow-hidden flex flex-col">
                      <div className="bg-[#1D3557] text-white p-4.5 text-center shrink-0">
                        <h3 className="font-extrabold text-sm uppercase tracking-wider">Chuyển khoản VietQR</h3>
                        <p className="text-[10px] text-[#4EA8DE] font-bold uppercase">Hóa đơn tháng {selectedInvoice.billing_month}</p>
                      </div>

                      <div className="p-6 space-y-6 flex-1 flex flex-col items-center justify-center">
                        <div className="border border-slate-150 p-3 rounded-2xl bg-white shadow-inner flex items-center justify-center">
                          {/* Standard Dynamic VietQR builder link using VietinBank mock details for illustration */}
                          <img
                            src={`https://img.vietqr.io/image/vietinbank-113366668888-compact2.png?amount=${selectedInvoice.total_amount}&addInfo=Thanh+toan+phong+${roomData ? encodeURIComponent(roomData.name) : ''}+thang+${selectedInvoice.billing_month}`}
                            alt="VietQR Code"
                            className="h-48 w-48 object-contain"
                          />
                        </div>

                        <div className="w-full space-y-2 bg-slate-50 p-4 rounded-xl border border-slate-100 text-xs">
                          <div className="flex justify-between">
                            <span className="text-slate-500 font-semibold">Tài khoản nhận:</span>
                            <span className="text-slate-800 font-bold font-mono">113366668888</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500 font-semibold">Ngân hàng:</span>
                            <span className="text-slate-800 font-bold">VietinBank</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500 font-semibold">Số tiền:</span>
                            <span className="text-[#1D3557] font-extrabold font-mono">{Number(selectedInvoice.total_amount).toLocaleString('vi-VN')} đ</span>
                          </div>
                        </div>
                      </div>

                      <div className="p-4 border-t border-slate-100 flex items-center justify-center shrink-0">
                        <button
                          type="button"
                          onClick={() => setSelectedInvoice(null)}
                          className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all"
                        >
                          Đóng lại
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Invoice Detail Modal */}
                {detailInvoice && (
                  <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl w-full max-w-md border border-slate-100 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
                      <div className="bg-[#1D3557] text-white p-4.5 text-center shrink-0">
                        <h3 className="font-extrabold text-sm uppercase tracking-wider">Chi Tiết Hóa Đơn</h3>
                        <p className="text-[10px] text-[#4EA8DE] font-bold uppercase">Kỳ hóa đơn: Tháng {detailInvoice.billing_month}</p>
                      </div>

                      <div className="p-6 space-y-4 flex-1 overflow-y-auto text-xs">
                        <div className="grid grid-cols-2 gap-2 border-b border-slate-100 pb-3">
                          <div>
                            <span className="text-slate-400 font-bold uppercase tracking-wider text-[9px]">Phòng</span>
                            <p className="text-slate-800 font-bold">{roomData?.name || 'N/A'}</p>
                          </div>
                          <div>
                            <span className="text-slate-400 font-bold uppercase tracking-wider text-[9px]">Trạng thái</span>
                            <p className={`font-bold ${detailInvoice.status === 'paid' ? 'text-emerald-600' : 'text-amber-600'}`}>
                              {detailInvoice.status === 'paid' ? 'Đã thanh toán' : 'Chờ thanh toán'}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-2 border-b border-slate-100 pb-3">
                          <h4 className="font-bold text-slate-800 text-[10px] uppercase tracking-wider text-[#1D3557]">Chi tiết dịch vụ</h4>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Tiền thuê phòng cố định:</span>
                            <span className="text-slate-800 font-bold font-mono">{Number(detailInvoice.base_rent || 0).toLocaleString('vi-VN')} đ</span>
                          </div>

                          {(() => {
                            const elecQty = Math.max(0, Number(detailInvoice.electricity_curr || 0) - Number(detailInvoice.electricity_prev || 0))
                            const elecTotal = elecQty * Number(detailInvoice.electricity_price || 0)
                            const waterQty = Math.max(0, Number(detailInvoice.water_curr || 0) - Number(detailInvoice.water_prev || 0))
                            const waterTotal = waterQty * Number(detailInvoice.water_price || 0)
                            const otherServices = Number(detailInvoice.internet_price || 0) + Number(detailInvoice.cleaning_price || 0)

                            return (
                              <>
                                <div className="bg-slate-50 p-2.5 rounded-xl space-y-1.5">
                                  <div className="flex justify-between font-semibold text-slate-700">
                                    <span>Tiền Điện:</span>
                                    <span className="font-mono">{Number(elecTotal).toLocaleString('vi-VN')} đ</span>
                                  </div>
                                  <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] text-slate-500 pl-2">
                                    <div>Chỉ số cũ: <span className="font-bold">{detailInvoice.electricity_prev || 0}</span></div>
                                    <div>Chỉ số mới: <span className="font-bold">{detailInvoice.electricity_curr || 0}</span></div>
                                    <div className="col-span-2">Tiêu thụ: <span className="font-bold">{elecQty} kWh</span> &times; <span className="font-bold">{Number(detailInvoice.electricity_price || 0).toLocaleString('vi-VN')} đ</span></div>
                                  </div>
                                </div>

                                <div className="bg-slate-50 p-2.5 rounded-xl space-y-1.5">
                                  <div className="flex justify-between font-semibold text-slate-700">
                                    <span>Tiền Nước:</span>
                                    <span className="font-mono">{Number(waterTotal).toLocaleString('vi-VN')} đ</span>
                                  </div>
                                  <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] text-slate-500 pl-2">
                                    <div>Chỉ số cũ: <span className="font-bold">{detailInvoice.water_prev || 0}</span></div>
                                    <div>Chỉ số mới: <span className="font-bold">{detailInvoice.water_curr || 0}</span></div>
                                    <div className="col-span-2">Tiêu thụ: <span className="font-bold">{waterQty} m³</span> &times; <span className="font-bold">{Number(detailInvoice.water_price || 0).toLocaleString('vi-VN')} đ</span></div>
                                  </div>
                                </div>

                                <div className="flex justify-between">
                                  <span className="text-slate-500">Phí dịch vụ khác (Mạng, rác...):</span>
                                  <span className="text-slate-800 font-bold font-mono">
                                    {Number(otherServices).toLocaleString('vi-VN')} đ
                                  </span>
                                </div>

                                {detailInvoice.old_debt ? (
                                  <div className="flex justify-between text-rose-600 font-semibold">
                                    <span>Nợ cũ cộng dồn:</span>
                                    <span className="font-mono">+{Number(detailInvoice.old_debt || 0).toLocaleString('vi-VN')} đ</span>
                                  </div>
                                ) : null}
                              </>
                            )
                          })()}
                        </div>

                        {(() => {
                          const actualPaid = detailInvoice.status === 'paid' ? (Number(detailInvoice.amount_paid || 0) || Number(detailInvoice.total_amount || 0)) : Number(detailInvoice.amount_paid || 0)
                          const remainingVal = Math.max(0, Number(detailInvoice.total_amount || 0) - actualPaid)
                          return (
                            <div className="space-y-1 bg-slate-50 p-3 rounded-xl border border-slate-100 font-mono text-right text-xs">
                              <div className="flex justify-between text-slate-500">
                                <span>Tổng hóa đơn:</span>
                                <span className="font-bold">{Number(detailInvoice.total_amount || 0).toLocaleString('vi-VN')} đ</span>
                              </div>
                              <div className="flex justify-between text-slate-500">
                                <span>Đã trả:</span>
                                <span className="font-bold text-emerald-600">-{Number(actualPaid).toLocaleString('vi-VN')} đ</span>
                              </div>
                              <div className="flex justify-between text-[#1D3557] font-extrabold border-t border-slate-200/50 pt-1.5 mt-1">
                                <span>Còn lại:</span>
                                <span>{Number(remainingVal).toLocaleString('vi-VN')} đ</span>
                              </div>
                            </div>
                          )
                        })()}

                        {detailInvoice.payment_date && (
                          <div className="text-[10px] text-slate-400 text-right">
                            Ngày thanh toán: {new Date(detailInvoice.payment_date).toLocaleDateString('vi-VN')}
                          </div>
                        )}
                      </div>

                      <div className="p-4 border-t border-slate-100 flex gap-2 shrink-0 bg-white">
                        <button
                          type="button"
                          onClick={() => handlePrintPDF(detailInvoice)}
                          className="flex-1 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5"
                        >
                          <Download className="h-4 w-4" />
                          Xuất PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailInvoice(null)}
                          className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all"
                        >
                          Đóng lại
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Chat Tab */}
            {activeTab === 'chat' && (
              <div className="bg-white rounded-3xl border border-slate-200/40 p-0 shadow-sm flex flex-col h-[70vh] overflow-hidden">
                {/* Chat Header */}
                <div className="px-5 py-4.5 border-b border-slate-100 bg-slate-50 flex items-center gap-3 shrink-0">
                  <div className="h-9 w-9 bg-[#1D3557] text-[#4EA8DE] rounded-xl flex items-center justify-center font-bold text-sm">
                    AD
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-[#1D3557]">Hộp thoại với Chủ Trọ</h3>
                    <p className="text-[10px] text-emerald-600 font-bold uppercase">Trực tuyến / Phản hồi nhanh</p>
                  </div>
                </div>

                {/* Chat History Panel */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-slate-50/20">
                  {messages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-2 text-xs italic text-center px-6">
                      <Info className="h-5 w-5 text-slate-300" />
                      Hộp thư thoại trống. Hãy gửi tin nhắn đầu tiên để phản hồi các thắc mắc của bạn về hợp đồng hoặc thông tin phòng ở.
                    </div>
                  ) : (
                    messages.map(msg => {
                      const isMe = msg.sender === 'tenant'
                      const isRequest = msg.content.startsWith('[Yêu cầu sửa thông tin]:')
                      return (
                        <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                          <div className={`max-w-[75%] rounded-2xl p-3.5 text-xs shadow-sm leading-relaxed ${
                            isMe 
                              ? isRequest 
                                ? 'bg-rose-50 text-rose-800 border border-rose-100 rounded-tr-none'
                                : 'bg-[#1D3557] text-white rounded-tr-none'
                              : 'bg-white text-slate-800 border border-slate-100 rounded-tl-none'
                          }`}>
                            <p className="font-semibold whitespace-pre-wrap">{msg.content}</p>
                            <span className={`block text-[9px] mt-1.5 text-right font-medium ${isMe ? 'text-white/60' : 'text-slate-400'}`}>
                              {new Date(msg.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        </div>
                      )
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Message Inputs Footer */}
                <form onSubmit={handleSendMessage} className="p-4 border-t border-slate-100 flex items-center gap-3 shrink-0 bg-white">
                  <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="Nhập tin nhắn phản hồi của bạn..."
                    className="flex-1 px-4 py-3 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800"
                  />
                  <button
                    type="submit"
                    className="h-10 w-10 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl flex items-center justify-center transition-all shadow-md shadow-[#1D3557]/10 shrink-0"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>
            )}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
