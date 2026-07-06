import React, { useEffect, useState } from 'react'
import { LayoutDashboard, Home, Users, Settings, Search, Bell, User, LayoutGrid, FileText, LogOut, FileCheck, Wrench, Menu, Clock, AlertCircle, CheckCircle2, MessageCircle, TrendingDown } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'

interface AppLayoutProps {
  children: React.ReactNode
  activeTab: string
  setActiveTab: (tab: string) => void
  notifications: any[]
  setNotifications: React.Dispatch<React.SetStateAction<any[]>>
  handleUndo: (notif: any) => Promise<void>
}

export const AppLayout: React.FC<AppLayoutProps> = ({ 
  children, 
  activeTab, 
  setActiveTab,
  notifications,
  setNotifications,
  handleUndo
}) => {
  const [userEmail, setUserEmail] = useState<string>('Quản trị viên')
  const [userRole, setUserRole] = useState<string>('admin')
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [isNotifDropdownOpen, setIsNotifDropdownOpen] = useState(false)

  useEffect(() => {
    async function getUser() {
      const { data: { user } } = await supabase.auth.getUser()
      if (user?.email) {
        setUserEmail(user.email)
      }
      if (user?.user_metadata) {
        setUserRole(user.user_metadata.role || 'admin')
      }
    }
    getUser()
  }, [])

  const handleLogout = async () => {
    await supabase.auth.signOut()
    window.location.reload()
  }

  const menuItems = [
    { id: 'dashboard', label: 'Bảng điều khiển', icon: LayoutDashboard },
    { id: 'zones', label: 'Khu vực', icon: LayoutGrid },
    { id: 'rooms', label: 'Phòng trọ', icon: Home },
    { id: 'tenants', label: 'Khách thuê', icon: Users },
    { id: 'contracts', label: 'Hợp đồng', icon: FileCheck },
    { id: 'services', label: 'Dịch vụ', icon: Wrench },
    { id: 'debts', label: 'Quản lý công nợ', icon: FileText },
    { id: 'expenses', label: 'Quản lý chi phí', icon: TrendingDown },
    { id: 'messages', label: 'Tin nhắn', icon: MessageCircle },
    ...(userRole === 'admin' ? [{ id: 'accounts', label: 'Tài khoản', icon: Settings }] : [])
  ]

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#F8F9FF] text-[#1C1B1F] font-sans antialiased">
      {/* Material 3 Collapsible Sidebar */}
      <aside className={`bg-[#F3F4FD] flex flex-col border-r border-[#E1E2EC] py-6 transition-all duration-300 ${
        isCollapsed ? 'w-20 px-2' : 'w-80 px-4'
      }`}>
        {/* Brand Header & Toggle */}
        <div className={`flex items-center mb-6 ${
          isCollapsed ? 'justify-center' : 'justify-between px-3'
        }`}>
          {!isCollapsed && (
            <div className="flex items-center gap-3">
              <img 
                src="/logo_nhatro.jpeg" 
                alt="Logo Hương Xuân" 
                className="h-10 w-10 rounded-[12px] object-cover bg-white shadow-sm"
              />
              <div>
                <h1 className="font-extrabold text-base tracking-tight text-[#1D3557]">Hương Xuân</h1>
                <p className="text-[10px] text-[#49454F] font-semibold">Quản lý trọ</p>
              </div>
            </div>
          )}
          <button 
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="p-2 text-[#49454F] hover:text-[#1C1B1F] rounded-full hover:bg-[#E1E2EC] transition-all"
            title={isCollapsed ? "Mở rộng" : "Thu gọn"}
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Items (M3 Drawer/Rail destination style) */}
        <nav className="flex-1 space-y-1 px-1">
          {menuItems.map((item) => {
            const Icon = item.icon
            const isActive = activeTab === item.id
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center rounded-full text-sm font-semibold transition-all duration-200 relative group ${
                  isCollapsed ? 'justify-center py-3 px-0' : 'gap-3 px-4 py-3'
                } ${
                  isActive
                    ? 'bg-[#1D3557] text-white shadow-sm'
                    : 'text-[#49454F] hover:bg-[#E1E2EC]/50 hover:text-[#1C1B1F]'
                }`}
                title={isCollapsed ? item.label : undefined}
              >
                <div className={`p-1 rounded-full transition-colors ${isActive ? 'bg-white/10' : ''}`}>
                  <Icon className="h-5 w-5" />
                </div>
                {!isCollapsed && <span>{item.label}</span>}
              </button>
            )
          })}
        </nav>

        {/* System Settings Footer */}
        <div className="pt-4 border-t border-[#E1E2EC] px-1">
          <button 
            onClick={() => setActiveTab('settings')}
            className={`w-full flex items-center rounded-full text-sm font-medium transition-all ${
              isCollapsed ? 'justify-center py-3 px-0' : 'gap-3 px-4 py-3'
            } ${
              activeTab === 'settings'
                ? 'bg-[#1D3557] text-white shadow-sm'
                : 'text-[#49454F] hover:bg-[#E1E2EC]/50 hover:text-[#1C1B1F]'
            }`}
            title={isCollapsed ? "Cài đặt hệ thống" : undefined}
          >
            <div className="p-1">
              <Settings className={`h-5 w-5 ${activeTab === 'settings' ? 'text-white' : 'text-[#49454F]'}`} />
            </div>
            {!isCollapsed && <span>Cài đặt hệ thống</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="h-16 border-b border-[#E1E2EC] bg-[#F8F9FF] px-8 flex items-center justify-between z-10">
          {/* Outlined Search Bar (M3 style) */}
          <div className="relative w-96">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[#49454F]" />
            <input
              type="text"
              placeholder="Tìm kiếm phòng, khách thuê, hóa đơn..."
              className="w-full pl-12 pr-4 py-2 bg-white border border-[#79747E] rounded-full text-sm focus:outline-none focus:border-[#1D3557] focus:ring-1 focus:ring-[#1D3557] transition-all text-[#1C1B1F] placeholder-[#49454F]/70 shadow-sm"
            />
          </div>

          {/* User & Notifications */}
          <div className="flex items-center gap-4">
            <div className="relative">
              <button 
                onClick={() => setIsNotifDropdownOpen(!isNotifDropdownOpen)}
                className="p-2.5 text-[#49454F] hover:text-[#1C1B1F] rounded-full hover:bg-[#E1E2EC]/50 transition-all relative"
              >
                <Bell className="h-5 w-5" />
                {notifications.length > 0 && (
                  <span className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse" />
                )}
              </button>

              {isNotifDropdownOpen && (
                <div className="absolute right-0 mt-2 w-96 bg-white rounded-2xl border border-slate-200 shadow-xl z-50 overflow-hidden text-slate-800">
                  <div className="px-4 py-3 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                    <span className="font-bold text-sm text-[#1D3557]">Thông báo ({notifications.length})</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setActiveTab('notifications')
                          setIsNotifDropdownOpen(false)
                        }}
                        className="text-xs text-[#4EA8DE] hover:underline font-semibold"
                      >
                        Xem chi tiết
                      </button>
                      {notifications.length > 0 && (
                        <>
                          <span className="text-slate-300">|</span>
                          <button 
                            onClick={() => setNotifications([])} 
                            className="text-xs text-rose-600 hover:underline font-semibold"
                          >
                            Xóa tất cả
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="max-h-[350px] overflow-y-auto divide-y divide-slate-100">
                    {notifications.length > 0 ? (
                      notifications.map(notif => (
                        <div key={notif.id} className="p-4 hover:bg-slate-50/50 transition-colors space-y-2">
                          <div className="flex justify-between items-start gap-2">
                            <span className={`text-xs font-bold flex items-center gap-1.5 ${
                              notif.type === 'invoice_overdue' 
                                ? 'text-rose-600' 
                                : notif.type === 'invoice_due' 
                                ? 'text-orange-500' 
                                : notif.type === 'payment'
                                ? 'text-emerald-600'
                                : 'text-indigo-600'
                            }`}>
                              {notif.type === 'invoice_overdue' && <AlertCircle className="h-3.5 w-3.5 text-rose-500 shrink-0" />}
                              {notif.type === 'invoice_due' && <Clock className="h-3.5 w-3.5 text-orange-500 shrink-0" />}
                              {notif.type === 'payment' && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />}
                              {notif.title}
                            </span>
                            <span className="text-[10px] text-slate-400 shrink-0 font-medium">
                              {new Date(notif.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 font-medium leading-relaxed">{notif.message}</p>
                          
                          <div className="flex gap-2 pt-1">
                            {notif.invoiceId && (
                              <button
                                onClick={() => {
                                  setActiveTab('invoices')
                                  setIsNotifDropdownOpen(false)
                                }}
                                className="px-3 py-1 bg-[#1D3557] text-white text-[10px] rounded-lg font-bold hover:bg-[#1D3557]/90 transition-colors"
                              >
                                Xem hóa đơn
                              </button>
                            )}
                            {notif.mutationInfo && (
                              <button
                                onClick={() => handleUndo(notif)}
                                className="px-3 py-1 border border-[#4EA8DE] text-[#4EA8DE] text-[10px] rounded-lg font-bold hover:bg-[#4EA8DE]/5 transition-colors"
                              >
                                Hoàn tác (Undo)
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="p-8 text-center text-slate-400 text-xs">
                        Không có thông báo mới nào.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className="h-8 w-px bg-[#E1E2EC]" />
            <div className="flex items-center gap-3 bg-[#F3F4FD] py-1.5 pl-3 pr-2.5 rounded-full border border-[#E1E2EC]/60 shadow-sm">
              <div className="h-8 w-8 rounded-full bg-[#1D3557]/10 flex items-center justify-center text-[#1D3557]">
                <User className="h-4 w-4" />
              </div>
              <div className="text-left">
                <p className="text-xs font-bold text-[#1C1B1F] max-w-[120px] truncate" title={userEmail}>
                  {userEmail}
                </p>
                <p className="text-[10px] text-[#49454F] font-semibold">
                  {userRole === 'admin' ? 'Quản trị viên' : userRole === 'staff' ? 'Nhân viên' : 'Khách thuê'}
                </p>
              </div>
              <button
                onClick={handleLogout}
                className="p-1.5 text-[#49454F] hover:text-rose-600 rounded-full hover:bg-rose-50 transition-colors"
                title="Đăng xuất"
              >
                <LogOut className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>
        </header>

        {/* Page Container */}
        <main className="flex-1 overflow-y-auto p-8 bg-[#F8F9FF]">
          <div className="max-w-[1440px] mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
