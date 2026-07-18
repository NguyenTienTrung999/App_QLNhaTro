import React, { useEffect, useState } from 'react'
import { LayoutDashboard, Home, Users, Settings, Search, Bell, User, LayoutGrid, FileText, LogOut, FileCheck, Wrench, Menu, Clock, AlertCircle, CheckCircle2, TrendingDown, X } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'

interface AppLayoutProps {
  children: React.ReactNode
  activeTab: string
  setActiveTab: (tab: string) => void
  notifications: any[]
  setNotifications: React.Dispatch<React.SetStateAction<any[]>>
  handleUndo: (notif: any) => Promise<void>
  onViewInvoice?: (invoiceId: string) => void
}

export const AppLayout: React.FC<AppLayoutProps> = ({ 
  children, 
  activeTab, 
  setActiveTab,
  notifications,
  setNotifications,
  onViewInvoice
}) => {
  const [userEmail, setUserEmail] = useState<string>('Quản trị viên')
  const [userRole, setUserRole] = useState<string>('admin')
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [isNotifDropdownOpen, setIsNotifDropdownOpen] = useState(false)
  const [appName, setAppName] = useState('Hương Xuân')
  const [appLogo, setAppLogo] = useState('/logo_nhatro.jpeg')
  
  // Mobile drawer open state
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

  useEffect(() => {
    const session = JSON.parse(localStorage.getItem('ql_nhatro_session') || '{}')
    const currentUserId = session.user?.id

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
    async function loadSettings() {
      const uid = currentUserId || 'default'

      // Try Python file API first (per-user, survives restarts)
      try {
        const py = (window as any).pywebview
        if (py && py.api && py.api.load_settings) {
          const pyRes = await py.api.load_settings(uid)
          if (pyRes && pyRes.data && pyRes.data.appName) {
            setAppName(pyRes.data.appName)
            if (pyRes.data.appLogo) setAppLogo(pyRes.data.appLogo)
            return
          }
        }
      } catch (e) {
        console.warn('Python load_settings failed:', e)
      }

      // Fallback to per-user localStorage keys (isolated per account)
      const directName = localStorage.getItem(`app_name_simple_${uid}`)
      const directLogo = localStorage.getItem(`app_logo_simple_${uid}`)
      if (directName) {
        setAppName(directName)
        if (directLogo) setAppLogo(directLogo)
        return
      }
      const saved = localStorage.getItem(`app_system_settings_${uid}`)
      if (saved) {
        try {
          const s = JSON.parse(saved)
          if (s.appName) setAppName(s.appName)
          if (s.appLogo) setAppLogo(s.appLogo)
          return
        } catch (e) {}
      }
      setAppName('Hương Xuân')
      setAppLogo('/logo_nhatro.jpeg')
    }
    loadSettings()
    window.addEventListener('system-settings-changed', () => {
      // Re-read from Python API on settings change
      loadSettings()
    })

    // Load settings from Supabase — only if NOT already saved locally (avoid overwrite)
    ;(async () => {
      const local = localStorage.getItem('app_system_settings')
      if (local) return // local is authoritative — skip Supabase sync
      const dbMode = localStorage.getItem('app_db_mode') || 'supabase'
      const supabaseUrl = localStorage.getItem('app_supabase_url')
      const supabaseAnonKey = localStorage.getItem('app_supabase_anon_key')
      if (dbMode === 'supabase' && supabaseUrl && supabaseAnonKey) {
        const ownerId = currentUserId
        if (ownerId) {
          try {
            const res = await fetch(`${supabaseUrl}/rest/v1/settings?select=data&owner_id=eq.${ownerId}`, {
              headers: { 'apikey': supabaseAnonKey, 'Authorization': `Bearer ${supabaseAnonKey}` }
            })
            if (res.ok) {
              const rows = await res.json()
              if (rows?.length > 0 && rows[0].data) {
                const s = rows[0].data
                localStorage.setItem('app_system_settings', JSON.stringify(s))
                localStorage.setItem('app_system_settings_owner', ownerId)
                if (s.appName) setAppName(s.appName)
                if (s.appLogo) setAppLogo(s.appLogo)
                window.dispatchEvent(new Event('system-settings-changed'))
              }
            }
          } catch (e) {
            console.error('Error loading settings from Supabase:', e)
          }
        }
      }
    })()

    return () => window.removeEventListener('system-settings-changed', loadSettings)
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
    ...(userRole === 'admin' ? [{ id: 'accounts', label: 'Tài khoản', icon: Settings }] : [])
  ]

  // Render navigation item component
  const renderNavButton = (item: any, isMobileDrawer = false) => {
    const Icon = item.icon
    const isActive = activeTab === item.id
    return (
      <button
        key={item.id}
        onClick={() => {
          setActiveTab(item.id)
          if (isMobileDrawer) {
            setIsMobileMenuOpen(false)
          }
        }}
        className={`w-full flex items-center rounded-full text-sm font-semibold transition-all duration-200 relative group ${
          isCollapsed && !isMobileDrawer ? 'justify-center py-3 px-0' : 'gap-3 px-4 py-3'
        } ${
          isActive
            ? 'bg-[#1D3557] text-white shadow-sm'
            : 'text-[#49454F] hover:bg-[#E1E2EC]/50 hover:text-[#1C1B1F]'
        }`}
        title={isCollapsed && !isMobileDrawer ? item.label : undefined}
      >
        <div className={`p-1 rounded-full transition-colors ${isActive ? 'bg-white/10' : ''}`}>
          <Icon className="h-5 w-5" />
        </div>
        {(!isCollapsed || isMobileDrawer) && <span>{item.label}</span>}
      </button>
    )
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#F8F9FF] text-[#1C1B1F] font-sans antialiased">
      
      {/* 1. Desktop Collapsible Sidebar (Hidden on Mobile) */}
      <aside className={`hidden md:flex bg-[#F3F4FD] flex-col border-r border-[#E1E2EC] py-6 transition-all duration-300 ${
        isCollapsed ? 'w-20 px-2' : 'w-80 px-4'
      } shrink-0`}>
        {/* Brand Header & Toggle */}
        <div className={`flex items-center mb-6 ${
          isCollapsed ? 'justify-center' : 'justify-between px-3'
        }`}>
          {!isCollapsed && (
            <div className="flex items-center gap-3">
              <img 
                src={appLogo} 
                alt={appName} 
                className="h-10 w-10 rounded-[12px] object-cover bg-white shadow-sm"
                onError={(e) => { (e.target as HTMLImageElement).src = '/logo_nhatro.jpeg' }}
              />
              <div>
                <h1 className="font-extrabold text-base tracking-tight text-[#1D3557]">{appName}</h1>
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

        {/* Navigation Items */}
        <nav className="flex-1 space-y-1 px-1">
          {menuItems.map((item) => renderNavButton(item))}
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

      {/* 2. Mobile Sidebar Slide-out Drawer Overlay */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 bg-[#1C1B1F]/60 backdrop-blur-xs z-50 md:hidden flex animate-backdrop-in">
          <div className="bg-[#F3F4FD] w-72 h-full p-4 flex flex-col justify-between shadow-2xl border-r border-[#E1E2EC] animate-content-in">
            <div>
              <div className="flex items-center justify-between pb-6 border-b border-[#E1E2EC] mb-4">
                <div className="flex items-center gap-3">
                  <img 
                    src={appLogo} 
                    alt={appName} 
                    className="h-9 w-9 rounded-[10px] object-cover bg-white shadow-sm"
                    onError={(e) => { (e.target as HTMLImageElement).src = '/logo_nhatro.jpeg' }}
                  />
                  <div>
                    <h1 className="font-extrabold text-sm text-[#1D3557]">{appName}</h1>
                    <p className="text-[9px] text-[#49454F] font-semibold">Quản lý trọ</p>
                  </div>
                </div>
                <button 
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="p-1.5 text-[#49454F] hover:text-[#1C1B1F] rounded-full hover:bg-[#E1E2EC]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <nav className="space-y-1">
                {menuItems.map((item) => renderNavButton(item, true))}
              </nav>
            </div>

            <div className="pt-4 border-t border-[#E1E2EC]">
              <button 
                onClick={() => {
                  setActiveTab('settings')
                  setIsMobileMenuOpen(false)
                }}
                className={`w-full flex items-center rounded-full text-sm font-medium gap-3 px-4 py-3 ${
                  activeTab === 'settings' ? 'bg-[#1D3557] text-white' : 'text-[#49454F]'
                }`}
              >
                <Settings className="h-5 w-5" />
                <span>Cài đặt hệ thống</span>
              </button>
            </div>
          </div>
          <div className="flex-1" onClick={() => setIsMobileMenuOpen(false)}></div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden relative">
        {/* Top Header */}
        <header className="h-16 border-b border-[#E1E2EC] bg-[#F8F9FF] px-4 md:px-8 flex items-center justify-between z-10 shrink-0">
          
          {/* Mobile hamburger menu toggle */}
          <button
            onClick={() => setIsMobileMenuOpen(true)}
            className="md:hidden p-2 text-[#49454F] hover:text-[#1C1B1F] hover:bg-[#E1E2EC]/55 rounded-full shrink-0"
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Outlined Search Bar (hidden on extremely small screens or resized on mobile) */}
          <div className="relative flex-1 max-w-xs md:max-w-md mx-2 md:mx-0">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 md:h-5 md:w-5 text-[#49454F]" />
            <input
              type="text"
              placeholder="Tìm kiếm phòng, khách thuê..."
              className="w-full pl-10 md:pl-12 pr-4 py-1.5 md:py-2 bg-white border border-[#79747E] rounded-full text-xs md:text-sm focus:outline-none focus:border-[#1D3557] focus:ring-1 focus:ring-[#1D3557] transition-all text-[#1C1B1F] placeholder-[#49454F]/70 shadow-sm"
            />
          </div>

          {/* User & Notifications */}
          <div className="flex items-center gap-2 md:gap-4 shrink-0">
            <div className="relative">
              <button 
                onClick={() => setIsNotifDropdownOpen(!isNotifDropdownOpen)}
                className="p-2 text-[#49454F] hover:text-[#1C1B1F] rounded-full hover:bg-[#E1E2EC]/50 transition-all relative"
              >
                <Bell className="h-4.5 w-4.5 md:h-5 md:w-5" />
                {notifications.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
                )}
              </button>

              {isNotifDropdownOpen && (
                <div className="absolute right-0 -mr-16 md:-mr-0 mt-2 w-72 md:w-96 bg-white rounded-2xl border border-slate-200 shadow-xl z-50 overflow-hidden text-slate-800">
                  <div className="px-4 py-3 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                    <span className="font-bold text-xs md:text-sm text-[#1D3557]">Thông báo ({notifications.length})</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          setActiveTab('notifications')
                          setIsNotifDropdownOpen(false)
                        }}
                        className="text-[10px] md:text-xs text-[#4EA8DE] hover:underline font-semibold"
                      >
                        Xem chi tiết
                      </button>
                      {notifications.length > 0 && (
                        <>
                          <span className="text-slate-350">|</span>
                          <button 
                            onClick={() => setNotifications([])} 
                            className="text-[10px] md:text-xs text-rose-600 hover:underline font-semibold"
                          >
                            Xóa tất cả
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="max-h-[300px] overflow-y-auto divide-y divide-slate-100">
                    {notifications.length > 0 ? (
                      notifications.map(notif => (
                        <div key={notif.id} className="p-3.5 hover:bg-slate-50/50 transition-colors space-y-1.5">
                          <div className="flex justify-between items-start gap-2">
                            <span className={`text-[11px] font-bold flex items-center gap-1 ${
                              notif.type === 'invoice_overdue' 
                                ? 'text-rose-600' 
                                : notif.type === 'invoice_due' 
                                ? 'text-orange-500' 
                                : notif.type === 'payment'
                                ? 'text-emerald-600'
                                : 'text-indigo-600'
                            }`}>
                              {notif.type === 'invoice_overdue' && <AlertCircle className="h-3 w-3 text-rose-500 shrink-0" />}
                              {notif.type === 'invoice_due' && <Clock className="h-3 w-3 text-orange-500 shrink-0" />}
                              {notif.type === 'payment' && <CheckCircle2 className="h-3 w-3 text-emerald-500 shrink-0" />}
                              {notif.title}
                            </span>
                            <span className="text-[9px] text-slate-400 shrink-0 font-medium">
                              {new Date(notif.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 font-medium leading-relaxed">{notif.message}</p>
                          
                          <div className="flex gap-2 pt-1">
                            {notif.invoiceId && (
                              <button
                                onClick={() => {
                                  onViewInvoice?.(notif.invoiceId)
                                  setIsNotifDropdownOpen(false)
                                }}
                                className="px-2.5 py-0.5 bg-[#1D3557] text-white text-[9px] rounded-md font-bold hover:bg-[#1D3557]/90"
                              >
                                Xem hóa đơn
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="p-6 text-center text-slate-455 text-[11px]">
                        Không có thông báo mới nào.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
            
            <div className="h-6 w-px bg-[#E1E2EC]" />

            {/* Profile pill widget */}
            <div className="flex items-center gap-2 bg-[#F3F4FD] py-1 pl-2 pr-2 rounded-full border border-[#E1E2EC]/60 shadow-xs">
              <div className="h-6 w-6 rounded-full bg-[#1D3557]/10 flex items-center justify-center text-[#1D3557] text-xs shrink-0">
                <User className="h-3.5 w-3.5" />
              </div>
              <p className="hidden sm:inline text-xs font-bold text-[#1C1B1F] max-w-[80px] truncate" title={userEmail}>
                {userEmail}
              </p>
              <button
                onClick={handleLogout}
                className="p-1 text-[#49454F] hover:text-rose-600 rounded-full"
                title="Đăng xuất"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </header>

        {/* Page Container */}
        <main className="flex-1 overflow-y-auto p-4 md:p-8 bg-[#F8F9FF] pb-24 md:pb-8">
          <div className="max-w-[1440px] mx-auto">
            {children}
          </div>
        </main>

        {/* 3. Mobile Footer Bottom Navigation Bar (Visible only on mobile screen widths) */}
        <nav className="fixed bottom-0 left-0 right-0 h-16 bg-[#F3F4FD] border-t border-[#E1E2EC] flex items-center justify-around z-40 md:hidden shadow-lg pb-safe">
          {[
            { id: 'dashboard', label: 'Bảng board', icon: LayoutDashboard },
            { id: 'zones', label: 'Khu vực', icon: LayoutGrid },
            { id: 'rooms', label: 'Phòng', icon: Home },
            { id: 'tenants', label: 'Khách thuê', icon: Users },
            { id: 'debts', label: 'Công nợ', icon: FileText }
          ].map((item) => {
            const Icon = item.icon
            const isActive = activeTab === item.id
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center flex-1 h-full py-2 transition-all ${
                  isActive ? 'text-[#1D3557]' : 'text-[#49454F]'
                }`}
              >
                <div className={`p-1 px-3 rounded-full ${isActive ? 'bg-[#1D3557]/10' : ''}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <span className="text-[10px] font-bold mt-1 scale-95">{item.label}</span>
              </button>
            )
          })}
        </nav>

      </div>
    </div>
  )
}

