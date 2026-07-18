import { useState, useEffect } from 'react'
import { supabase } from './lib/supabaseClient'
import { AppLayout } from './components/layout/AppLayout'
import { DashboardView } from './components/views/DashboardView'
import { ZonesView } from './components/views/ZonesView'
import { RoomsView } from './components/views/RoomsView'
import { TenantsView } from './components/views/TenantsView'
import { ContractsView } from './components/views/ContractsView'
import { ServicesView } from './components/views/ServicesView'
import { DebtsManagementView } from './components/views/DebtsManagementView'
import { TenantLoginView } from './components/views/TenantLoginView'
import { NotificationsView } from './components/views/NotificationsView'
import { TenantPortalView } from './components/views/TenantPortalView'
import { AdminAccountsView } from './components/views/AdminAccountsView'
import { ExpensesView } from './components/views/ExpensesView'
import { SettingsView } from './components/views/SettingsView'
import { Check, AlertCircle } from 'lucide-react'
import { initSupabaseClient, setDynamicClient } from './lib/supabaseClient'
import { restoreDynamicClient, getDynamicClient } from './lib/supabaseMultiTenant'

interface AppNotification {
  id: string
  type: 'invoice_due' | 'invoice_overdue' | 'payment' | 'mutation'
  title: string
  message: string
  timestamp: Date | string
  invoiceId?: string
  mutationInfo?: {
    table: string
    action: 'insert' | 'update' | 'delete'
    recordId?: string
    oldData: any
    newData: any
  }
}

function App() {
  const [session, setSession] = useState<any | null>(null)
  const [activeTab, setActiveTab] = useState('dashboard')
  const [billingTenantId, setBillingTenantId] = useState<string | null>(null)
  const [highlightInvoiceId, setHighlightInvoiceId] = useState<string | null>(null)

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean
    title: string
    message: string
    showCancel: boolean
    type: 'success' | 'error' | 'warning' | 'danger'
    onConfirm: () => void
  }>({
    isOpen: false,
    title: '',
    message: '',
    showCancel: false,
    type: 'success',
    onConfirm: () => {}
  })

  // Notification states and loading flag
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [isLoaded, setIsLoaded] = useState(false)

  // Load notifications from file via Python Api on mount and check invoices
  useEffect(() => {
    async function checkInvoices(loadedNotifs: AppNotification[]) {
      try {
        const { data } = await supabase
          .from('invoices')
          .select('*, rooms(name), tenants(full_name)')
          .neq('status', 'paid')
        
        if (data) {
          const newNotifs: AppNotification[] = []
          const today = new Date()
          today.setHours(0, 0, 0, 0)
          
          data.forEach((inv: any) => {
            if (!inv.created_at) return
            const createdDate = new Date(inv.created_at)
            createdDate.setHours(0, 0, 0, 0)
            
            const diffTime = today.getTime() - createdDate.getTime()
            const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24))
            
            const roomName = inv.rooms?.name || 'N/A'
            const tenantName = inv.tenants?.full_name || 'N/A'
            
            if (diffDays >= 5) {
              newNotifs.push({
                id: `overdue-${inv.id}`,
                type: 'invoice_overdue',
                title: 'Hóa đơn quá hạn thanh toán!',
                message: `Phòng ${roomName} - ${tenantName} đã quá hạn đóng tiền 5 ngày.`,
                timestamp: new Date(inv.created_at).toISOString(),
                invoiceId: inv.id
              })
            } else if (diffDays >= 3) {
              newNotifs.push({
                id: `due-${inv.id}`,
                type: 'invoice_due',
                title: 'Hóa đơn sắp hết hạn đóng tiền!',
                message: `Phòng ${roomName} - ${tenantName} chỉ còn 2 ngày để thanh toán.`,
                timestamp: new Date(inv.created_at).toISOString(),
                invoiceId: inv.id
              })
            }
          })
          
          const merged = [...newNotifs, ...loadedNotifs]
          const unique = merged.filter((v, i, a) => a.findIndex(t => t.id === v.id) === i)
          setNotifications(unique)
        } else {
          setNotifications(loadedNotifs)
        }
      } catch (err) {
        console.error('Error checking invoices for notifications:', err)
        setNotifications(loadedNotifs)
      }
    }

    const loadFromPy = async () => {
      // Poll for pywebview.api to be fully injected (up to 5 seconds)
      let checkCount = 0
      while (checkCount < 50) {
        const pw = (window as any).pywebview
        if (pw && pw.api && pw.api.load_notifications) {
          break
        }
        await new Promise(resolve => setTimeout(resolve, 100))
        checkCount++
      }

      let loaded: AppNotification[] = []
      const pywebview = (window as any).pywebview
      if (pywebview && pywebview.api && pywebview.api.load_notifications) {
        try {
          const res = await pywebview.api.load_notifications()
          if (res && res.error) {
            console.error('Python loaded notifications error:', res.error)
          }
          if (res && res.data) {
            loaded = res.data
          }
        } catch (e) {
          console.error('Error loading persistent notifications:', e)
        }
      } else {
        console.warn('Pywebview API load_notifications not ready. Skipping load to prevent overwrite.')
        return
      }

      await checkInvoices(loaded)
      setIsLoaded(true)
    }

    if ((window as any).pywebview) {
      loadFromPy()
    } else {
      window.addEventListener('pywebviewready', loadFromPy)
      return () => window.removeEventListener('pywebviewready', loadFromPy)
    }
  }, [])

  // Sync notifications to file via Python Api when state changes (only after loaded)
  useEffect(() => {
    if (!isLoaded) return

    const saveToPy = async () => {
      const pywebview = (window as any).pywebview
      if (pywebview && pywebview.api && pywebview.api.save_notifications) {
        try {
          const res = await pywebview.api.save_notifications(notifications)
          if (res && res.error) {
            console.error('Python DB save error:', res.error)
          }
        } catch (e) {
          console.error('Error saving persistent notifications:', e)
        }
      }
    }
    
    if ((window as any).pywebview) {
      saveToPy()
    }
  }, [notifications, isLoaded])

  // Listen for custom notifications from views
  useEffect(() => {
    const handleNotificationEvent = (e: Event) => {
      const customEvent = e as CustomEvent<any>
      const detail = customEvent.detail
      
      const newNotif: AppNotification = {
        id: Math.random().toString(36).substring(7),
        type: detail.type || 'mutation',
        title: detail.title || 'Thông báo hệ thống',
        message: detail.message,
        timestamp: new Date().toISOString(),
        invoiceId: detail.invoiceId,
        mutationInfo: detail.mutationInfo
      }
      
      setNotifications(prev => [newNotif, ...prev])
    }
    
    window.addEventListener('app-notification', handleNotificationEvent)
    return () => window.removeEventListener('app-notification', handleNotificationEvent)
  }, [])

  // Undo mutation operation helper
  const handleUndo = async (notif: AppNotification) => {
    if (!notif.mutationInfo) return
    const { table, action, recordId, oldData } = notif.mutationInfo
    
    // Resolve target ID from either recordId or fallback properties
    const targetId = recordId || oldData?.id || notif.mutationInfo.newData?.id
    if (!targetId) {
      throw new Error('Không xác định được ID của đối tượng để hoàn tác.')
    }

    try {
      if (action === 'insert') {
        const { error } = await supabase.from(table).delete().eq('id', targetId)
        if (error) throw error
      } else if (action === 'delete') {
        const { error } = await supabase.from(table).insert(oldData)
        if (error) throw error
      } else if (action === 'update') {
        const { error } = await supabase.from(table).update(oldData).eq('id', targetId)
        if (error) throw error
      }
      
      // Dispatch reload event
      window.dispatchEvent(new Event('refresh-active-view'))
      
      // Remove notification
      setNotifications(prev => prev.filter(n => n.id !== notif.id))
      
      setConfirmModal({
        isOpen: true,
        title: 'Hoàn tác thành công',
        message: 'Hành động của bạn đã được hoàn tác về trạng thái trước đó một cách an toàn.',
        showCancel: false,
        type: 'success',
        onConfirm: () => {}
      })
    } catch (err: any) {
      setConfirmModal({
        isOpen: true,
        title: 'Lỗi khi hoàn tác',
        message: `Không thể hoàn tác hành động này.\nChi tiết: ${err.message}`,
        showCancel: false,
        type: 'error',
        onConfirm: () => {}
      })
    }
  }

  useEffect(() => {
    async function init() {
      await initSupabaseClient()
      const restored = await restoreDynamicClient()
      if (restored) {
        const dc = getDynamicClient()
        if (dc) {
          setDynamicClient(dc)

          // Gán JWT lên dynamic client để auth.uid() hoạt động với RLS
          const sessionData = localStorage.getItem('ql_nhatro_session')
          if (sessionData) {
            try {
              const parsed = JSON.parse(sessionData)
              if (parsed.access_token && parsed.refresh_token) {
                await dc.auth.setSession({
                  access_token: parsed.access_token,
                  refresh_token: parsed.refresh_token,
                })
              }
            } catch {}
          }
        }
      }

      // Ưu tiên session từ multi-tenant login
      const saved = localStorage.getItem('ql_nhatro_session')
      if (saved) {
        try {
          const parsed = JSON.parse(saved)
          if (parsed?.access_token) {
            setSession(parsed)
            return
          }
        } catch {}
      }

      const { data: { session } } = await supabase.auth.getSession()
      setSession(session)
    }
    init()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event: any, _session: any) => {
      // Khi realSupabase fire event, ưu tiên session trong ql_nhatro_session
      const saved = localStorage.getItem('ql_nhatro_session')
      if (saved) {
        try {
          const parsed = JSON.parse(saved)
          if (parsed?.access_token) {
            setSession(parsed)
            return
          }
        } catch {}
      }
      setSession(_session)
    })

    return () => subscription.unsubscribe()
  }, [])

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardView onNavigate={setActiveTab} />
      case 'zones':
        return <ZonesView />
      case 'rooms':
        return <RoomsView />
      case 'tenants':
        return (
          <TenantsView 
            onSelectBilling={(tenantId) => {
              setBillingTenantId(tenantId)
              setActiveTab('debts')
            }} 
          />
        )
      case 'contracts':
        return <ContractsView />
      case 'services':
        return <ServicesView />
      case 'debts':
        return (
          <DebtsManagementView 
            preselectedTenantId={billingTenantId} 
            onClearPreselected={() => setBillingTenantId(null)}
            preselectedInvoiceId={highlightInvoiceId}
            onClearInvoice={() => setHighlightInvoiceId(null)}
          />
        )
      case 'expenses':
        return <ExpensesView />
      case 'accounts':
        return <AdminAccountsView />
      case 'settings':
        return <SettingsView />
      case 'notifications':
        return (
          <NotificationsView 
            notifications={notifications}
            setNotifications={setNotifications}
            onUndo={handleUndo}
            onNavigate={setActiveTab}
            onViewInvoice={(invoiceId) => {
              setHighlightInvoiceId(invoiceId)
              setActiveTab('debts')
            }}
          />
        )
      default:
        return <DashboardView onNavigate={setActiveTab} />
    }
  }

  if (!session) {
    return <TenantLoginView onLoginSuccess={() => {
    const saved = localStorage.getItem('ql_nhatro_session')
    if (saved) {
      try { setSession(JSON.parse(saved)) } catch {}
    }
  }} />
  }

  // If logged in as tenant, render the Tenant Portal
  if (session.user?.user_metadata?.role === 'tenant') {
    return (
      <TenantPortalView 
        tenantId={session.user.user_metadata?.targetId || session.user.id} 
        tenantName={session.user.user_metadata?.full_name || 'Khách thuê'} 
        onSignOut={async () => {
          await supabase.auth.signOut()
          window.location.reload()
        }}
      />
    )
  }

  return (
    <>
      <AppLayout 
        activeTab={activeTab} 
        setActiveTab={setActiveTab}
        notifications={notifications}
        setNotifications={setNotifications}
        handleUndo={handleUndo}
        onViewInvoice={(invoiceId: string) => {
          setHighlightInvoiceId(invoiceId)
          setActiveTab('debts')
        }}
      >
        {renderContent()}
      </AppLayout>

      {/* Premium Custom Alert Modal */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-[#1C1B1F]/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
          <div className="bg-white rounded-[28px] w-full max-w-sm shadow-2xl border border-[#E1E2EC] p-6 space-y-4 text-center">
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
              <h3 className="font-extrabold text-lg text-[#1C1B1F]">{confirmModal.title}</h3>
              <p className="text-sm text-[#49454F] font-medium leading-relaxed whitespace-pre-line">{confirmModal.message}</p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                className={`px-8 py-2.5 text-white rounded-full text-sm font-bold transition-all shadow-md ${
                  confirmModal.type === 'success'
                    ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/10'
                    : 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/10'
                }`}
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default App

