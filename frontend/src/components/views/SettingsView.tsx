import React, { useState, useEffect } from 'react'
import { Save, RefreshCw, Download, CreditCard, DollarSign, MessageSquare, AlertTriangle, Database, User, Lock, Key, Cloud, Home, Upload } from 'lucide-react'
import { supabase, setConfigItem } from '../../lib/supabaseClient'
import { proxyQuery } from '../../lib/proxyClient'
import { createClient } from '@supabase/supabase-js'
import { Filesystem, Directory } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { Capacitor } from '@capacitor/core'

export interface SystemSettingsData {
  appName: string
  appLogo: string
  ownerName: string
  bankAccountNumber: string
  bankName: string
  qrImageUrl: string
  defaultElectricityPrice: number
  defaultWaterPrice: number
  defaultInternetPrice: number
  defaultCleaningPrice: number
  defaultBillingDay: number
  invoiceSmsTemplate: string
  reminderSmsTemplate: string
  paymentDueDays: number
  maxAllowedDebt: number
}

const DEFAULT_SETTINGS: SystemSettingsData = {
  appName: 'Hương Xuân',
  appLogo: '/logo_nhatro.jpeg',
  ownerName: 'NGUYEN TIEN TRUNG',
  bankAccountNumber: '4606062005',
  bankName: 'Techcombank',
  qrImageUrl: 'https://img.vietqr.io/image/VCB-1234567890-compact2.png',
  defaultElectricityPrice: 3500,
  defaultWaterPrice: 15000,
  defaultInternetPrice: 100000,
  defaultCleaningPrice: 30000,
  defaultBillingDay: 5,
  invoiceSmsTemplate: 'Chào [TenKhach], nhà trọ [TenNhaTro] thông báo tiền phòng [Phong] tháng [Thang] là [TongTien]đ. Chi tiết hóa đơn: [LinkHoaDon]. Vui lòng thanh toán trước ngày [NgayHan]. Xin cảm ơn!',
  reminderSmsTemplate: 'Nhắc nhở đóng tiền: Phòng [Phong] hiện vẫn còn dư nợ [ConNo]đ của kỳ tháng [Thang]. Vui lòng thanh toán sớm để tránh phát sinh phí trễ hạn. Xin cảm ơn!',
  paymentDueDays: 5,
  maxAllowedDebt: 5000000
}

type TabType = 'branding' | 'payment' | 'pricing' | 'sms' | 'policy' | 'account' | 'database_config' | 'data'

export const SettingsView: React.FC = () => {
  const [settings, setSettings] = useState<SystemSettingsData>(DEFAULT_SETTINGS)
  const [loading, setLoading] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [activeTab, setActiveTab] = useState<TabType>('branding')
  const resetTimerRef = React.useRef<ReturnType<typeof setInterval> | null>(null)

  // Password change states
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordLoading, setPasswordLoading] = useState(false)
  const [passwordMessage, setPasswordMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // DB mode config
  const [dbMode, setDbMode] = useState<'mysql' | 'supabase'>('mysql')
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle')
  const [connectionMessage, setConnectionMessage] = useState('')
  const [resetConfirmActive, setResetConfirmActive] = useState(false)
  const [resetCountdown, setResetCountdown] = useState(5)

  useEffect(() => {
    async function loadAll() {
      const savedDbMode = localStorage.getItem('app_db_mode') as 'mysql' | 'supabase'
      const savedUrl = localStorage.getItem('app_supabase_url')
      const savedKey = localStorage.getItem('app_supabase_anon_key')
      const session = JSON.parse(localStorage.getItem('ql_nhatro_session') || '{}')
      const currentUserId = session.user?.id
      const uid = currentUserId || 'default'

      // 1. Load from Python file API (per-user, survives restarts)
      let loaded = false
      try {
        const py = (window as any).pywebview
        if (py && py.api && py.api.load_settings) {
          const pyRes = await py.api.load_settings(uid)
          if (pyRes && pyRes.data) {
            const fromFile = { ...DEFAULT_SETTINGS, ...pyRes.data }
            setSettings(fromFile)
            // Write to per-user localStorage as well
            localStorage.setItem(`app_system_settings_${uid}`, JSON.stringify(fromFile))
            localStorage.setItem(`app_name_simple_${uid}`, fromFile.appName)
            if (fromFile.appLogo) localStorage.setItem(`app_logo_simple_${uid}`, fromFile.appLogo)
            loaded = true
          }
        }
      } catch (e) {
        console.warn('Python load_settings failed:', e)
      }

      // 2. Fallback to per-user localStorage (only if Python file didn't have data)
      if (!loaded) {
        const saved = localStorage.getItem(`app_system_settings_${uid}`)
        if (saved) {
          try {
            setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(saved) })
          } catch (e) { console.error(e) }
        }
      }

      // Load DB Sync configurations
      if (savedDbMode) setDbMode(savedDbMode)

      // 3. Supabase cloud sync (per-owner_id)
      if (savedDbMode === 'supabase' && savedUrl && savedKey && currentUserId) {
        try {
          const res = await fetch(`${savedUrl}/rest/v1/settings?select=data&owner_id=eq.${currentUserId}`, {
            headers: {
              'apikey': savedKey,
              'Authorization': `Bearer ${savedKey}`
            }
          })
          if (res.ok) {
            const rows = await res.json()
            if (rows && rows.length > 0 && rows[0].data) {
              const localRaw = localStorage.getItem(`app_system_settings_${uid}`)
              const localSettings = localRaw ? JSON.parse(localRaw) : {}
              const merged = { ...DEFAULT_SETTINGS, ...rows[0].data, ...localSettings }
              setSettings(merged)
              localStorage.setItem(`app_system_settings_${uid}`, JSON.stringify(merged))
              localStorage.setItem('app_system_settings_owner', currentUserId)
              localStorage.setItem(`app_name_simple_${uid}`, merged.appName)
              if (merged.appLogo) localStorage.setItem(`app_logo_simple_${uid}`, merged.appLogo)
              window.dispatchEvent(new Event('system-settings-changed'))
            }
          }
        } catch (e) {
          console.error('Error loading settings from Supabase:', e)
        }
      }
    }
    loadAll()
  }, [])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setSaveSuccess(false)
    
    try {
      const session = JSON.parse(localStorage.getItem('ql_nhatro_session') || '{}')
      const uid = session.user?.id || 'default'

      // Save to Python file (per-user, survives restarts)
      try {
        const py = (window as any).pywebview
        if (py && py.api && py.api.save_settings) {
          await py.api.save_settings(settings, uid)
        }
      } catch (e) {
        console.warn('Python save_settings failed (non-critical):', e)
      }

      // Save to per-user localStorage keys so accounts don't collide
      localStorage.setItem(`app_system_settings_${uid}`, JSON.stringify(settings))
      localStorage.setItem(`app_name_simple_${uid}`, settings.appName)
      if (settings.appLogo) localStorage.setItem(`app_logo_simple_${uid}`, settings.appLogo)
      // Also keep shared keys for backward compatibility
      localStorage.setItem('app_system_settings', JSON.stringify(settings))
      localStorage.setItem('app_name_simple', settings.appName)
      if (settings.appLogo) localStorage.setItem('app_logo_simple', settings.appLogo)
      localStorage.setItem('app_system_settings_owner', session.user?.id || '')
      window.dispatchEvent(new Event('system-settings-changed'))

      // Save to Supabase (per-landlord, sync across devices) using user's real JWT for RLS
      const dbMode = localStorage.getItem('app_db_mode') || 'supabase'
      const supabaseUrl = localStorage.getItem('app_supabase_url') || ''
      const supabaseAnonKey = localStorage.getItem('app_supabase_anon_key') || ''
      if (dbMode === 'supabase' && supabaseUrl && supabaseAnonKey) {
        const session = JSON.parse(localStorage.getItem('ql_nhatro_session') || '{}')
        const ownerId = session.user?.id
        const accessToken = session.access_token
        if (ownerId && accessToken) {
          // Try with user's JWT first (supports RLS), fallback to service key
          try {
            const headers: Record<string, string> = {
              'apikey': supabaseAnonKey,
              'Content-Type': 'application/json',
              'Prefer': 'resolution=merge-duplicates, return=representation'
            }
            // If user has a real JWT, use it; otherwise use anon key
            headers['Authorization'] = accessToken.startsWith('mocked-')
              ? `Bearer ${supabaseAnonKey}`
              : `Bearer ${accessToken}`
            const res = await fetch(`${supabaseUrl}/rest/v1/settings`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ owner_id: ownerId, data: settings })
            })
            if (!res.ok && accessToken.startsWith('mocked-')) {
              // Try with service role key as fallback
              const serviceKey = localStorage.getItem('app_supabase_service_key')
              if (serviceKey) {
                await fetch(`${supabaseUrl}/rest/v1/settings`, {
                  method: 'POST',
                  headers: {
                    'apikey': serviceKey,
                    'Authorization': `Bearer ${serviceKey}`,
                    'Content-Type': 'application/json',
                    'Prefer': 'resolution=merge-duplicates, return=representation'
                  },
                  body: JSON.stringify({ owner_id: ownerId, data: settings })
                })
              }
            }
          } catch (e) {
            console.warn('Settings cloud sync failed (saved locally):', e)
          }
        }
      }

      setSaveSuccess(true)
      setTimeout(() => setSaveSuccess(false), 3000)
    } catch (err) {
      alert('Không thể lưu cài đặt.')
    } finally {
      setLoading(false)
    }
  }

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault()
    setPasswordMessage(null)

    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'Mật khẩu mới và xác nhận mật khẩu không khớp!' })
      return
    }

    if (newPassword.length < 6) {
      setPasswordMessage({ type: 'error', text: 'Mật khẩu mới phải có ít nhất 6 ký tự!' })
      return
    }

    setPasswordLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) throw error

      setPasswordMessage({ type: 'success', text: 'Thay đổi mật khẩu thành công!' })
      setNewPassword('')
      setConfirmPassword('')
    } catch (err: any) {
      setPasswordMessage({ type: 'error', text: `Lỗi: ${err.message}` })
    } finally {
      setPasswordLoading(false)
    }
  }

  const handleSaveSupabaseConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    setConnectionStatus('testing')
    setConnectionMessage('Đang lưu cấu hình...')

    try {
      // Save db mode to localStorage + Capacitor native storage
      await setConfigItem('app_db_mode', dbMode)
      setConnectionStatus('success')
      setConnectionMessage(
        dbMode === 'supabase'
          ? 'Đã chuyển sang chế độ Supabase Cloud. Dữ liệu sẽ được đồng bộ từ server trung tâm.'
          : 'Đã chuyển sang chế độ MySQL Cục bộ thành công!'
      )
      
      // Dispatch event to reload views
      window.dispatchEvent(new Event('refresh-active-view'))
      setTimeout(() => {
        window.location.reload()
      }, 1500)

    } catch (err: any) {
      setConnectionStatus('error')
      setConnectionMessage(`Lỗi: ${err.message || 'Không thể lưu cấu hình.'}`)
    }
  }

  const handleReset = async () => {
    setResetConfirmActive(true)
    setResetCountdown(5)
    resetTimerRef.current = setInterval(() => {
      setResetCountdown(prev => {
        if (prev <= 1) {
          if (resetTimerRef.current) clearInterval(resetTimerRef.current)
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }

  const cancelReset = () => {
    setResetConfirmActive(false)
    if (resetTimerRef.current) {
      clearInterval(resetTimerRef.current)
      resetTimerRef.current = null
    }
  }

  const executeReset = async () => {
    cancelReset()
    try {
      // Xoá toàn bộ dữ liệu trên Supabase
      if (dbMode === 'supabase') {
        const tables = ['notifications', 'expenses', 'invoices', 'contracts', 'tenants', 'rooms', 'services', 'zones']
        const session = JSON.parse(localStorage.getItem('ql_nhatro_session') || '{}')
        const uid = session.user?.id || ''
        for (const table of tables) {
          const { error } = await supabase.from(table).delete().eq('owner_id', uid)
          if (error) console.warn(`Xoá bảng ${table} thất bại:`, error.message)
        }
      }
      // Reset settings
      setSettings(DEFAULT_SETTINGS)
      const session = JSON.parse(localStorage.getItem('ql_nhatro_session') || '{}')
      const uid = session.user?.id || 'default'
      localStorage.setItem(`app_system_settings_${uid}`, JSON.stringify(DEFAULT_SETTINGS))
      localStorage.setItem(`app_name_simple_${uid}`, DEFAULT_SETTINGS.appName)
      localStorage.setItem(`app_logo_simple_${uid}`, DEFAULT_SETTINGS.appLogo)
      localStorage.setItem('app_system_settings_owner', session.user?.id || '')
      try {
        const py = (window as any).pywebview
        if (py && py.api && py.api.save_settings) {
          await py.api.save_settings(DEFAULT_SETTINGS, uid)
        }
      } catch (e) {
        console.warn('Python reset failed:', e)
      }
      window.dispatchEvent(new Event('system-settings-changed'))
      alert('Đã xoá toàn bộ dữ liệu và khôi phục cài đặt gốc thành công!')
    } catch (err: any) {
      alert(`Lỗi: ${err.message}`)
    }
  }

  // Hidden file input ref for import
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const [importStatus, setImportStatus] = useState<string | null>(null)
  const [exportStatus, setExportStatus] = useState<string | null>(null)
  const [dedupStatus, setDedupStatus] = useState<string | null>(null)

  const handleDedupData = async () => {
    setDedupStatus('Đang kiểm tra dữ liệu...')
    try {
      // Use proxy API (server-side service key) to bypass RLS so we can see ALL owners' data
      const proxyDb = { from: (t: string) => proxyQuery(t) }

      let totalDeleted = 0
      let totalMerged = 0

      // === STEP 1: Merge duplicate rooms (by name within same zone, ALL owners) ===
      setDedupStatus('Bước 1/3: Đang gộp phòng trùng tên...')
      const { data: rooms } = await proxyDb
        .from('rooms')
        .select('id, name, zone_id, owner_id')
      console.log('[dedup] rooms count:', rooms?.length, rooms?.map(r => r.name + '|' + r.owner_id))
      if (rooms) {
        const roomGroups: Record<string, typeof rooms> = {}
        for (const r of rooms) {
          const key = `${r.name}|${r.zone_id || ''}`
          if (!roomGroups[key]) roomGroups[key] = []
          roomGroups[key].push(r)
        }
        for (const [, group] of Object.entries(roomGroups)) {
          if (group.length <= 1) continue
          const keepRoom = group[0]
          for (let i = 1; i < group.length; i++) {
            const delRoom = group[i]
            const { data: rc } = await proxyDb.from('contracts').select('id').eq('room_id', delRoom.id)
            if (rc) { for (const c of rc) { await proxyDb.from('contracts').update({ room_id: keepRoom.id }).eq('id', c.id); totalMerged++ } }
            const { data: ri } = await proxyDb.from('invoices').select('id').eq('room_id', delRoom.id)
            if (ri) { for (const inv of ri) { await proxyDb.from('invoices').update({ room_id: keepRoom.id }).eq('id', inv.id); totalMerged++ } }
            await proxyDb.from('rooms').delete().eq('id', delRoom.id)
            totalDeleted++
          }
        }
      }

      // === STEP 2: Merge duplicate tenants (by CCCD then by name, ALL owners) ===
      setDedupStatus('Bước 2/3: Đang gộp tenant trùng...')
      const { data: tenants } = await proxyDb
        .from('tenants')
        .select('id, id_card, full_name, owner_id')
      console.log('[dedup] tenants count:', tenants?.length, tenants?.map(t => t.full_name + '|' + t.id_card + '|' + t.owner_id))
      if (tenants) {
        const processedIds = new Set<string>()

        // 2a. Group by CCCD
        const ccGroups: Record<string, typeof tenants> = {}
        for (const t of tenants) {
          if (t.id_card) {
            if (!ccGroups[t.id_card]) ccGroups[t.id_card] = []
            ccGroups[t.id_card].push(t)
          }
        }
        for (const [, group] of Object.entries(ccGroups)) {
          if (group.length <= 1) continue
          const unprocessed = group.filter(t => !processedIds.has(t.id))
          if (unprocessed.length <= 1) continue
          // Fetch current owner ID for preference
          const curSession = JSON.parse(localStorage.getItem('ql_nhatro_session') || '{}')
          const curOwnerId = curSession.user?.id || ''

          // Prefer tenant belonging to current owner, then the one with more data
          let primaryId = unprocessed.find(t => t.owner_id === curOwnerId)?.id || ''

          if (!primaryId) {
            const counts = await Promise.all(unprocessed.map(async t => {
              const [{ data: cc }, { data: ii }] = await Promise.all([
                proxyDb.from('contracts').select('id').eq('tenant_id', t.id),
                proxyDb.from('invoices').select('id').eq('tenant_id', t.id)
              ])
              return { id: t.id, count: (cc?.length || 0) + (ii?.length || 0) }
            }))
            counts.sort((a, b) => b.count - a.count)
            primaryId = counts[0].id
          }

          for (const t of unprocessed) {
            if (t.id === primaryId || processedIds.has(t.id)) continue
            processedIds.add(t.id)
            const [{ data: cc }, { data: ii }] = await Promise.all([
              proxyDb.from('contracts').select('id').eq('tenant_id', t.id),
              proxyDb.from('invoices').select('id').eq('tenant_id', t.id)
            ])
            if (cc) { for (const row of cc) { await proxyDb.from('contracts').update({ tenant_id: primaryId }).eq('id', row.id); totalMerged++ } }
            if (ii) { for (const row of ii) { await proxyDb.from('invoices').update({ tenant_id: primaryId }).eq('id', row.id); totalMerged++ } }
            const kept = unprocessed.find(x => x.id === primaryId)
            const del = unprocessed.find(x => x.id === t.id)
            if (kept && del && !kept.id_card && del.id_card) {
              await proxyDb.from('tenants').update({ id_card: del.id_card }).eq('id', primaryId)
            }
            await proxyDb.from('tenants').delete().eq('id', t.id)
            totalDeleted++
          }
        }

        // 2b. Group by normalized full_name (for remaining unprocessed)
        const nameGroups: Record<string, typeof tenants> = {}
        for (const t of tenants) {
          if (processedIds.has(t.id)) continue
          const name = (t.full_name || '').trim().toLowerCase()
          if (name) {
            if (!nameGroups[name]) nameGroups[name] = []
            nameGroups[name].push(t)
          }
        }
        for (const [, group] of Object.entries(nameGroups)) {
          if (group.length <= 1) continue
          const unprocessed = group.filter(t => !processedIds.has(t.id))
          if (unprocessed.length <= 1) continue
          const curSession2 = JSON.parse(localStorage.getItem('ql_nhatro_session') || '{}')
          const curOwnerId2 = curSession2.user?.id || ''

          let primaryId = unprocessed.find(t => t.owner_id === curOwnerId2)?.id || ''

          if (!primaryId) {
            const counts = await Promise.all(unprocessed.map(async t => {
              const [{ data: cc }, { data: ii }] = await Promise.all([
                proxyDb.from('contracts').select('id').eq('tenant_id', t.id),
                proxyDb.from('invoices').select('id').eq('tenant_id', t.id)
              ])
              return { id: t.id, count: (cc?.length || 0) + (ii?.length || 0) }
            }))
            counts.sort((a, b) => b.count - a.count)
            primaryId = counts[0].id
          }

          for (const t of unprocessed) {
            if (t.id === primaryId || processedIds.has(t.id)) continue
            processedIds.add(t.id)
            const [{ data: cc }, { data: ii }] = await Promise.all([
              proxyDb.from('contracts').select('id').eq('tenant_id', t.id),
              proxyDb.from('invoices').select('id').eq('tenant_id', t.id)
            ])
            if (cc) { for (const row of cc) { await proxyDb.from('contracts').update({ tenant_id: primaryId }).eq('id', row.id); totalMerged++ } }
            if (ii) { for (const row of ii) { await proxyDb.from('invoices').update({ tenant_id: primaryId }).eq('id', row.id); totalMerged++ } }
            const kept = unprocessed.find(x => x.id === primaryId)
            const del = unprocessed.find(x => x.id === t.id)
            if (kept && del && !kept.id_card && del.id_card) {
              await proxyDb.from('tenants').update({ id_card: del.id_card }).eq('id', primaryId)
            }
            await proxyDb.from('tenants').delete().eq('id', t.id)
            totalDeleted++
          }
        }
      }

      // === STEP 3: Deduplicate contracts (each tenant should have at most 1 active contract) ===
      setDedupStatus('Bước 3/4: Đang gộp hợp đồng trùng...')
      const curSession3 = JSON.parse(localStorage.getItem('ql_nhatro_session') || '{}')
      const curOwnerId3 = curSession3.user?.id || ''
      const { data: allRooms3 } = await proxyDb.from('rooms').select('id, name, owner_id')
      const roomOwnerMap: Record<string, string> = {}
      const roomNameByOwner: Record<string, Record<string, string>> = {}
      if (allRooms3) {
        for (const r of allRooms3) {
          roomOwnerMap[r.id] = r.owner_id
          if (!roomNameByOwner[r.owner_id]) roomNameByOwner[r.owner_id] = {}
          roomNameByOwner[r.owner_id][r.name] = r.id
        }
      }
      const { data: allContracts } = await proxyDb
        .from('contracts')
        .select('id, tenant_id, room_id, status, created_at')
      if (allContracts) {
        const contractByTenant: Record<string, typeof allContracts> = {}
        for (const c of allContracts) {
          if (!contractByTenant[c.tenant_id]) contractByTenant[c.tenant_id] = []
          contractByTenant[c.tenant_id].push(c)
        }
        for (const [, group] of Object.entries(contractByTenant)) {
          // If there are multiple contracts for this tenant, prefer the one pointing to current owner's room
          const activeOnes = group.filter(c => c.status === 'active')
          if (activeOnes.length === 0) continue
          if (activeOnes.length === 1) {
            const active = activeOnes[0]
            const activeRoomOwner = roomOwnerMap[active.room_id]
            if (activeRoomOwner !== curOwnerId3) {
              // Find room with same name belonging to current owner, then update contract
              const roomForKeep = allRooms3?.find(r => roomOwnerMap[r.id] === curOwnerId3 && r.name === allRooms3?.find(x => x.id === active.room_id)?.name)
              if (roomForKeep) {
                await proxyDb.from('contracts').update({ room_id: roomForKeep.id }).eq('id', active.id)
                totalMerged++
              }
            }
            continue
          }
          // Multiple active contracts: prefer the one pointing to current owner's room
          const preferred = activeOnes.find(c => roomOwnerMap[c.room_id] === curOwnerId3)
          if (preferred) {
            for (const c of activeOnes) {
              if (c.id === preferred.id) continue
              await proxyDb.from('contracts').update({ status: 'expired' }).eq('id', c.id)
              totalMerged++
            }
          } else {
            // No contract points to current owner's room: keep newest and find matching room
            activeOnes.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
            const kept = activeOnes[0]
            for (let i = 1; i < activeOnes.length; i++) {
              await proxyDb.from('contracts').update({ status: 'expired' }).eq('id', activeOnes[i].id)
              totalMerged++
            }
            const roomForSwap = allRooms3?.find(r => roomOwnerMap[r.id] === curOwnerId3 && r.name === allRooms3?.find(x => x.id === kept.room_id)?.name)
            if (roomForSwap) {
              await proxyDb.from('contracts').update({ room_id: roomForSwap.id }).eq('id', kept.id)
              totalMerged++
            }
          }
        }
      }

      // === STEP 4: Clean orphaned rooms ===
      setDedupStatus('Bước 4/4: Đang dọn phòng trống...')
      const { data: allRooms } = await proxyDb.from('rooms').select('id, name')
      if (allRooms) {
        for (const room of allRooms) {
          const { data: rc } = await proxyDb.from('contracts').select('id').eq('room_id', room.id).limit(1)
          if (!rc || rc.length === 0) {
            await proxyDb.from('rooms').delete().eq('id', room.id)
            totalDeleted++
          }
        }
      }

      setDedupStatus(null)
      const msg = totalDeleted > 0
        ? `✅ Đã dọn dẹp: xoá ${totalDeleted} bản ghi trùng, gộp ${totalMerged} bản ghi.`
        : '✅ Không phát hiện dữ liệu trùng lặp.'
      alert(msg)
      if (totalDeleted > 0) setTimeout(() => window.location.reload(), 1500)
    } catch (e: any) {
      setDedupStatus(null)
      alert(`Lỗi: ${e.message}`)
    }
  }

  const handleExportData = async () => {
    setExportStatus('Đang tải dữ liệu...')
    try {
      const tables = ['zones', 'rooms', 'tenants', 'contracts', 'invoices', 'expenses', 'services', 'notifications']
      const backupData: any = {
        exportedAt: new Date().toISOString(),
        version: '2.0',
        settings
      }
      for (const table of tables) {
        setExportStatus(`Đang tải bảng ${table}...`)
        const { data } = await supabase.from(table).select('*')
        backupData[table] = data || []
      }

      const appName = settings?.appName || 'NhaTro'
      const safeName = appName.replace(/[^a-zA-Z0-9]/g, '_')
      const dateStr = new Date().toISOString().split('T')[0]
      const fileName = `Sao_luu_NhaTro_${safeName}_${dateStr}.json`
      const jsonStr = JSON.stringify(backupData, null, 2)

      setExportStatus('Đang lưu tệp...')

      // Approach 1: File System Access API (showSaveFilePicker)
      // Works on Chrome 86+ desktop / Android WebView with secure context
      try {
        const isSecure = window.isSecureContext
        const hasPicker = typeof (window as any).showSaveFilePicker === 'function'
        if (isSecure && hasPicker) {
          const handle = await (window as any).showSaveFilePicker({
            suggestedName: fileName,
            types: [{
              description: 'JSON Backup',
              accept: { 'application/json': ['.json'] }
            }]
          })
          const writable = await handle.createWritable()
          await writable.write(jsonStr)
          await writable.close()
          setExportStatus(null)
          alert(`Đã lưu thành công tại: ${handle.name}`)
          return
        }
      } catch (e: any) {
        if (e?.name === 'AbortError' || e?.message?.includes('abort')) {
          setExportStatus(null)
          return // user cancelled
        }
        // Fallback
      }

      // Approach 2: Capacitor native — write file + open save-to location
      const isNative = Capacitor.isNativePlatform()
      if (isNative) {
        try {
          const result = await Filesystem.writeFile({
            path: fileName,
            data: jsonStr,
            directory: Directory.Cache
          })
          await Share.share({
            title: 'Sao lưu dữ liệu Nhà Trọ',
            url: result.uri,
            dialogTitle: 'Chọn nơi lưu tệp'
          })
          setExportStatus(null)
          return
        } catch (e: any) {
          if (e?.message?.includes('cancel')) {
            setExportStatus(null)
            return
          }
        }
      }

      // Approach 3: Web Share API
      try {
        const blob = new Blob([jsonStr], { type: 'application/json' })
        const file = new File([blob], fileName, { type: 'application/json' })
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'Sao lưu dữ liệu Nhà Trọ'
          })
          setExportStatus(null)
          return
        }
      } catch (_e) {}

      // Approach 4: Download via anchor
      const blob2 = new Blob([jsonStr], { type: 'application/json' })
      const blobUrl = URL.createObjectURL(blob2)
      const a = document.createElement('a')
      a.href = blobUrl
      a.download = fileName
      a.style.display = 'none'
      document.body.appendChild(a)
      a.click()
      setTimeout(() => {
        document.body.removeChild(a)
        URL.revokeObjectURL(blobUrl)
      }, 100)

      setExportStatus(null)
      alert(`Xuất dữ liệu thành công!`)
    } catch (e: any) {
      setExportStatus(null)
      alert(`Lỗi: ${e.message}`)
    }
  }

  const handleImportData = async (file: File) => {
    setImportStatus(null)
    try {
      const text = await file.text()
      const backup = JSON.parse(text)
      if (!backup.version) {
        alert('Tệp sao lưu không hợp lệ hoặc đã cũ. Vui lòng xuất tệp mới từ phiên bản hiện tại.')
        return
      }

      const totalRows = Object.keys(backup).reduce((sum, k) => {
        if (Array.isArray(backup[k])) return sum + backup[k].length
        return sum
      }, 0)
      if (totalRows === 0) {
        alert('Tệp sao lưu không chứa dữ liệu.')
        return
      }

      if (!confirm(`Bạn có chắc chắn muốn khôi phục ${totalRows} bản ghi từ tệp sao lưu?\n\nLưu ý: Hệ thống sẽ tự động gộp dữ liệu trùng (tenant trùng CCCD, phòng trùng tên) vào bản ghi đã có.`)) return

      setImportStatus('Đang khôi phục dữ liệu...')

      const supabaseUrl = localStorage.getItem('app_supabase_url') || ''
      const importAnonKey = localStorage.getItem('app_supabase_anon_key') || ''
      const importSession = JSON.parse(localStorage.getItem('ql_nhatro_session') || '{}')
      const importJwt = importSession.access_token || ''

      if (!supabaseUrl || !importAnonKey || !importJwt) {
        alert('Vui lòng đăng nhập trước khi khôi phục dữ liệu.')
        return
      }

      // Decode JWT để lấy đúng auth.uid() — tránh RLS violation
      let currentAdminId = ''
      try {
        const payload = JSON.parse(atob(importJwt.split('.')[1]))
        currentAdminId = payload.sub || ''
      } catch {}
      if (!currentAdminId) {
        alert('Token không hợp lệ. Vui lòng đăng nhập lại.')
        return
      }

      // Tạo Supabase client riêng cho import, dùng setSession để đảm bảo auth.uid() khớp
      const importClient = createClient(supabaseUrl, importAnonKey, {
        auth: { persistSession: false, storageKey: 'sb-import-temp' }
      })
      if (importSession.refresh_token) {
        await importClient.auth.setSession({
          access_token: importJwt,
          refresh_token: importSession.refresh_token
        })
      }

      const order = ['zones', 'services', 'rooms', 'tenants', 'contracts', 'invoices', 'expenses', 'notifications']

      // === LOAD EXISTING DATA FOR DEDUP ===
      setImportStatus('Đang kiểm tra dữ liệu hiện có để tránh trùng lặp...')
      const existingTenantsByCCCD: Record<string, string> = {}
      const existingRoomsByKey: Record<string, string> = {}

      const { data: existingTenants } = await importClient
        .from('tenants')
        .select('id, id_card')
        .eq('owner_id', currentAdminId)
      if (existingTenants) {
        for (const t of existingTenants) {
          if (t.id_card) existingTenantsByCCCD[t.id_card] = t.id
        }
      }

      const { data: existingRooms } = await importClient
        .from('rooms')
        .select('id, name, zone_id')
        .eq('owner_id', currentAdminId)
      if (existingRooms) {
        for (const r of existingRooms) {
          existingRoomsByKey[`${r.name}|${r.zone_id || ''}`] = r.id
        }
      }

      // Build ID mapping: old → new UUIDs (with dedup)
      const idMap: Record<string, string> = {}
      const rowsToSkip = new Set<string>()

      for (const table of order) {
        const rows = backup[table]
        if (!rows) continue
        for (const row of rows) {
          if (row.id) {
            if (table === 'tenants' && row.id_card && existingTenantsByCCCD[row.id_card]) {
              // Tenant trùng CCCD → gộp vào bản ghi đã có
              idMap[row.id] = existingTenantsByCCCD[row.id_card]
              rowsToSkip.add(row.id)
            } else if (table === 'rooms' && row.name) {
              const key = `${row.name}|${row.zone_id || ''}`
              if (existingRoomsByKey[key]) {
                idMap[row.id] = existingRoomsByKey[key]
                rowsToSkip.add(row.id)
              } else {
                idMap[row.id] = crypto.randomUUID()
              }
            } else {
              idMap[row.id] = crypto.randomUUID()
            }
          }
        }
      }

      // FK remap rules: [table, fk_column, referenced_table]
      const fkRules: [string, string, string][] = [
        ['zones', 'owner_id', ''],
        ['services', 'owner_id', ''],
        ['rooms', 'zone_id', 'zones'],
        ['rooms', 'owner_id', ''],
        ['tenants', 'room_id', 'rooms'],
        ['tenants', 'owner_id', ''],
        ['contracts', 'room_id', 'rooms'],
        ['contracts', 'tenant_id', 'tenants'],
        ['contracts', 'owner_id', ''],
        ['invoices', 'room_id', 'rooms'],
        ['invoices', 'tenant_id', 'tenants'],
        ['invoices', 'owner_id', ''],
        ['expenses', 'room_id', 'rooms'],
        ['expenses', 'owner_id', ''],
        ['notifications', 'owner_id', ''],
      ]

      let restored = 0
      let skipped = 0
      for (const table of order) {
        const rows = backup[table]
        if (!rows || rows.length === 0) continue
        const updatedRows = rows
          .filter(row => !rowsToSkip.has(row.id))
          .map((row: any) => {
            const newRow = { ...row, id: idMap[row.id] || crypto.randomUUID(), owner_id: currentAdminId }
            // Remap foreign keys
            for (const [tbl, fk, refTable] of fkRules) {
              if (tbl === table && newRow[fk] && refTable && idMap[newRow[fk]]) {
                newRow[fk] = idMap[newRow[fk]]
              }
            }
            return newRow
          })
        if (rows.length > 0) {
          const tableSkipped = rows.length - updatedRows.length
          if (tableSkipped > 0) skipped += tableSkipped
        }
        if (updatedRows.length === 0) continue
        const batchSize = 50
        for (let i = 0; i < updatedRows.length; i += batchSize) {
          const batch = updatedRows.slice(i, i + batchSize)
          const { error } = await importClient.from(table).insert(batch)
          if (error) {
            throw new Error(`Lỗi khi khôi phục bảng ${table}: ${error.message}`)
          }
        }
        restored += updatedRows.length
        const note = skipped > 0 ? ` (đã lược ${skipped} bản ghi trùng)` : ''
        setImportStatus(`Đã khôi phục ${restored}/${totalRows} bản ghi${note}...`)
      }

      // Verify
      setImportStatus('Đang xác minh dữ liệu...')
      let verified = 0
      for (const table of order) {
        const rows = backup[table]
        if (!rows || rows.length === 0) continue
        const { data, error } = await importClient.from(table).select('id').limit(5)
        if (!error && data) {
          verified += data.length
        }
      }

      if (backup.settings) {
        setSettings(backup.settings)
        const session = JSON.parse(localStorage.getItem('ql_nhatro_session') || '{}')
        const uid = session.user?.id || 'default'
        localStorage.setItem(`app_system_settings_${uid}`, JSON.stringify(backup.settings))
        localStorage.setItem(`app_name_simple_${uid}`, backup.settings.appName || '')
        localStorage.setItem(`app_logo_simple_${uid}`, backup.settings.appLogo || '')
        window.dispatchEvent(new Event('system-settings-changed'))
      }

      setImportStatus('Hoàn tất! Đang tải lại trang...')
      const skipNote = skipped > 0 ? `\n🔄 Đã lược: ${skipped} bản ghi trùng (đã gộp vào dữ liệu hiện có)` : ''
      alert(`✅ Đã khôi phục: ${restored} bản ghi\n✅ Xác minh: ${verified} bản ghi${skipNote}`)
      setTimeout(() => window.location.reload(), 1500)
    } catch (e: any) {
      setImportStatus(null)
      alert(`Lỗi khi khôi phục: ${e.message}`)
    }
  }

  // Sidebar Tabs Config
  const tabs = [
    { id: 'branding', label: 'Thông tin nhà trọ', icon: Home },
    { id: 'payment', label: 'Tài khoản & QR nhận tiền', icon: CreditCard },
    { id: 'pricing', label: 'Đơn giá dịch vụ mặc định', icon: DollarSign },
    { id: 'sms', label: 'Mẫu thông báo Zalo/SMS', icon: MessageSquare },
    { id: 'policy', label: 'Hạn thanh toán & Chính sách', icon: AlertTriangle },
    { id: 'account', label: 'Tài khoản & Mật khẩu', icon: Lock },
    { id: 'database_config', label: 'Cơ sở dữ liệu', icon: Cloud },
    { id: 'data', label: 'Sao lưu & Reset dữ liệu', icon: Database },
  ] as const

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-[#1D3557]">Cài đặt hệ thống</h2>
        <p className="text-xs text-slate-500 font-medium">Cấu hình đơn giá chốt phòng, thông tin VietQR, mẫu tin nhắn Zalo/SMS và tài khoản cá nhân.</p>
      </div>

      {saveSuccess && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-100 text-emerald-800 rounded-2xl text-xs font-bold text-center animate-fadeIn">
          Cài đặt hệ thống đã được lưu thành công!
        </div>
      )}

      {/* Main Split Layout */}
      <div className="flex flex-col md:flex-row gap-6">
        
        {/* Left Settings Sidebar */}
        <div className="w-full md:w-64 shrink-0 bg-white p-4 rounded-3xl border border-slate-200/40 shadow-[0_4px_12px_rgba(0,0,0,0.01)] flex flex-col gap-1.5 h-fit">
          {tabs.map((tab) => {
            const Icon = tab.icon
            const isSelected = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-left text-xs font-bold transition-all ${
                  isSelected
                    ? 'bg-[#1D3557] text-white shadow-sm'
                    : 'text-[#49454F] hover:bg-slate-50 hover:text-[#1C1B1F]'
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                {tab.label}
              </button>
            )
          })}
        </div>

        {/* Right Settings Content Block */}
        <div className="flex-1 bg-white p-6 rounded-[28px] border border-slate-200/40 shadow-sm min-h-[400px]">
          
          {/* TAB 1: BRANDING */}
          {activeTab === 'branding' && (
            <form onSubmit={handleSave} className="space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-sm font-bold text-[#1D3557] uppercase tracking-wider flex items-center gap-2">
                  <Home className="h-4.5 w-4.5 text-[#4EA8DE]" />
                  Thông tin nhà trọ
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">Tên và logo hiển thị trên sidebar, bảng điều khiển và hóa đơn gửi khách thuê.</p>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">Tên nhà trọ</label>
                <input
                  type="text"
                  value={settings.appName}
                  onChange={(e) => setSettings({ ...settings, appName: e.target.value })}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE]"
                  placeholder="Ví dụ: Hương Xuân"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">Ảnh đại diện (Logo)</label>
                <div className="flex items-center gap-4">
                  <div className="h-16 w-16 rounded-[14px] overflow-hidden bg-slate-100 border border-slate-200 shrink-0 flex items-center justify-center">
                    {settings.appLogo ? (
                      <img src={settings.appLogo} alt="Logo" className="h-full w-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} />
                    ) : (
                      <Home className="h-6 w-6 text-slate-400" />
                    )}
                  </div>
                  <label className="cursor-pointer px-4 py-2 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1.5">
                    <Upload className="h-4 w-4" />
                    Chọn ảnh
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) {
                          const reader = new FileReader()
                          reader.onload = (ev) => {
                            setSettings({ ...settings, appLogo: ev.target?.result as string })
                          }
                          reader.readAsDataURL(file)
                        }
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setSettings({ ...settings, appLogo: '' })}
                    className="text-[11px] text-rose-600 hover:underline font-semibold"
                  >
                    Xóa ảnh
                  </button>
                </div>
                <p className="text-[9px] text-slate-400 mt-1">Chọn ảnh từ máy tính (JPG, PNG) hoặc dán URL bên dưới.</p>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">Hoặc đường dẫn URL ảnh</label>
                <input
                  type="text"
                  value={settings.appLogo.includes('http') || settings.appLogo.startsWith('/') ? settings.appLogo : ''}
                  onChange={(e) => setSettings({ ...settings, appLogo: e.target.value })}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] font-mono text-slate-500"
                  placeholder="/logo_nhatro.jpeg"
                />
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                <p className="text-[11px] text-slate-500 font-semibold">Xem trước:</p>
                <div className="flex items-center gap-3 mt-2">
                  {settings.appLogo && (
                    <img 
                      src={settings.appLogo} 
                      alt="Logo preview" 
                      className="h-10 w-10 rounded-[12px] object-cover bg-white shadow-sm"
                      onError={(e) => { (e.target as HTMLImageElement).src = '/logo_nhatro.jpeg' }}
                    />
                  )}
                  <div>
                    <p className="font-extrabold text-sm tracking-tight text-[#1D3557]">{settings.appName || 'Hương Xuân'}</p>
                    <p className="text-[9px] text-[#49454F] font-semibold">Quản lý trọ</p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-4 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex items-center gap-1.5 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all"
                >
                  <Save className="h-4 w-4" />
                  Lưu thay đổi
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: PAYMENT */}
          {activeTab === 'payment' && (
            <form onSubmit={handleSave} className="space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-sm font-bold text-[#1D3557] uppercase tracking-wider flex items-center gap-2">
                  <CreditCard className="h-4.5 w-4.5 text-[#4EA8DE]" />
                  Thiết lập Thông tin Thanh toán & VietQR
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">Thông tin này sẽ được dùng để tự động sinh mã QR chuyển khoản động đính kèm hóa đơn.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Tên ngân hàng</label>
                  <input
                    type="text"
                    value={settings.bankName}
                    onChange={(e) => setSettings({ ...settings, bankName: e.target.value })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE]"
                    placeholder="Ví dụ: Techcombank"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Số tài khoản nhận tiền</label>
                  <input
                    type="text"
                    value={settings.bankAccountNumber}
                    onChange={(e) => setSettings({ ...settings, bankAccountNumber: e.target.value })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] font-mono"
                    placeholder="Ví dụ: 4606062005"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">Tên chủ tài khoản (Viết hoa không dấu)</label>
                <input
                  type="text"
                  value={settings.ownerName}
                  onChange={(e) => setSettings({ ...settings, ownerName: e.target.value })}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE]"
                  placeholder="Ví dụ: NGUYEN TIEN TRUNG"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">Đường dẫn API VietQR Template (Tự động tạo QR động)</label>
                <input
                  type="text"
                  value={settings.qrImageUrl}
                  onChange={(e) => setSettings({ ...settings, qrImageUrl: e.target.value })}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] font-mono text-slate-500"
                  placeholder="https://img.vietqr.io/image/VCB-1234567890-compact2.png"
                />
              </div>

              <div className="flex justify-end pt-4 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex items-center gap-1.5 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all"
                >
                  <Save className="h-4 w-4" />
                  Lưu thay đổi
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: PRICING */}
          {activeTab === 'pricing' && (
            <form onSubmit={handleSave} className="space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-sm font-bold text-[#1D3557] uppercase tracking-wider flex items-center gap-2">
                  <DollarSign className="h-4.5 w-4.5 text-emerald-600" />
                  Đơn giá Dịch vụ Mặc định
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">Hệ thống tự động điền các đơn giá này khi bạn tạo hóa đơn phòng mới.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Giá Điện (VNĐ/kWh)</label>
                  <input
                    type="number"
                    value={settings.defaultElectricityPrice}
                    onChange={(e) => setSettings({ ...settings, defaultElectricityPrice: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Giá Nước (VNĐ/m³)</label>
                  <input
                    type="number"
                    value={settings.defaultWaterPrice}
                    onChange={(e) => setSettings({ ...settings, defaultWaterPrice: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Mạng Internet (VNĐ/Phòng)</label>
                  <input
                    type="number"
                    value={settings.defaultInternetPrice}
                    onChange={(e) => setSettings({ ...settings, defaultInternetPrice: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Rác & Vệ sinh (VNĐ/Phòng)</label>
                  <input
                    type="number"
                    value={settings.defaultCleaningPrice}
                    onChange={(e) => setSettings({ ...settings, defaultCleaningPrice: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1 max-w-xs">
                <label className="text-[11px] font-bold text-slate-600">Ngày chốt sổ mặc định trong tháng</label>
                <select
                  value={settings.defaultBillingDay}
                  onChange={(e) => setSettings({ ...settings, defaultBillingDay: Number(e.target.value) })}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-white focus:outline-none focus:border-[#4EA8DE] font-mono text-slate-700 font-semibold"
                >
                  {Array.from({ length: 31 }, (_, i) => i + 1).map(day => (
                    <option key={day} value={day}>Ngày {day} hàng tháng</option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end pt-4 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex items-center gap-1.5 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all"
                >
                  <Save className="h-4 w-4" />
                  Lưu thay đổi
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: SMS TEMPLATES */}
          {activeTab === 'sms' && (
            <form onSubmit={handleSave} className="space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-sm font-bold text-[#1D3557] uppercase tracking-wider flex items-center gap-2">
                  <MessageSquare className="h-4.5 w-4.5 text-blue-600" />
                  Quản lý Mẫu Tin nhắn Zalo & SMS
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">Tùy biến nội dung tin nhắn gửi thông báo tiền phòng cho khách hàng.</p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Mẫu tin nhắn gửi hóa đơn mới</label>
                  <textarea
                    value={settings.invoiceSmsTemplate}
                    onChange={(e) => setSettings({ ...settings, invoiceSmsTemplate: e.target.value })}
                    rows={4}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] leading-relaxed"
                  />
                  <span className="text-[9px] text-slate-400 font-semibold">Từ khóa thay thế động: <code className="font-mono text-slate-600 bg-slate-100 px-1 rounded">[TenNhaTro], [TenKhach], [Phong], [Thang], [TongTien], [NgayHan], [LinkHoaDon]</code></span>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Mẫu tin nhắc nợ tự động</label>
                  <textarea
                    value={settings.reminderSmsTemplate}
                    onChange={(e) => setSettings({ ...settings, reminderSmsTemplate: e.target.value })}
                    rows={4}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] leading-relaxed"
                  />
                  <span className="text-[9px] text-slate-400 font-semibold">Từ khóa thay thế động: <code className="font-mono text-slate-600 bg-slate-100 px-1 rounded">[TenKhach], [Phong], [Thang], [ConNo]</code></span>
                </div>
              </div>

              <div className="flex justify-end pt-4 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex items-center gap-1.5 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all"
                >
                  <Save className="h-4 w-4" />
                  Lưu thay đổi
                </button>
              </div>
            </form>
          )}

          {/* TAB 4: POLICY */}
          {activeTab === 'policy' && (
            <form onSubmit={handleSave} className="space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-sm font-bold text-[#1D3557] uppercase tracking-wider flex items-center gap-2">
                  <AlertTriangle className="h-4.5 w-4.5 text-amber-500" />
                  Hạn thanh toán & Quy tắc quản lý nợ
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">Cấu hình thời hạn đóng tiền và giới hạn công nợ tối đa cho toàn trọ.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Số ngày gia hạn đóng tiền (từ lúc lập hóa đơn)</label>
                  <input
                    type="number"
                    value={settings.paymentDueDays}
                    onChange={(e) => setSettings({ ...settings, paymentDueDays: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Dư nợ tích lũy tối đa cho phép (VNĐ)</label>
                  <input
                    type="number"
                    value={settings.maxAllowedDebt}
                    onChange={(e) => setSettings({ ...settings, maxAllowedDebt: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE] font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-4 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex items-center gap-1.5 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all"
                >
                  <Save className="h-4 w-4" />
                  Lưu thay đổi
                </button>
              </div>
            </form>
          )}

          {/* TAB 5: CHANGE PASSWORD (PERSONAL ACCOUNT) */}
          {activeTab === 'account' && (
            <form onSubmit={handlePasswordChange} className="space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-sm font-bold text-[#1D3557] uppercase tracking-wider flex items-center gap-2">
                  <User className="h-4.5 w-4.5 text-[#1D3557]" />
                  Tài khoản & Đổi mật khẩu
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">Cập nhật mật khẩu đăng nhập hệ thống quản lý nhà trọ.</p>
              </div>

              {passwordMessage && (
                <div className={`p-3 rounded-2xl text-center text-xs font-bold border transition-all ${
                  passwordMessage.type === 'success' 
                    ? 'bg-emerald-50 border-emerald-100 text-emerald-800' 
                    : 'bg-rose-50 border-rose-100 text-rose-800'
                }`}>
                  {passwordMessage.text}
                </div>
              )}

              <div className="space-y-4 max-w-sm">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Mật khẩu mới</label>
                  <div className="relative">
                    <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Tối thiểu 6 ký tự"
                      className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Xác nhận mật khẩu mới</label>
                  <div className="relative">
                    <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu mới"
                      className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/10 focus:outline-none focus:border-[#4EA8DE]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-4 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={passwordLoading}
                  className="flex items-center gap-1.5 px-6 py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-xs font-bold transition-all"
                >
                  <Lock className="h-4 w-4" />
                  {passwordLoading ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
                </button>
              </div>
            </form>
          )}

          {/* TAB 6: DATABASE CONFIG */}
          {activeTab === 'database_config' && (
            <form onSubmit={handleSaveSupabaseConfig} className="space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-sm font-bold text-[#1D3557] uppercase tracking-wider flex items-center gap-2">
                  <Cloud className="h-4.5 w-4.5 text-[#4EA8DE]" />
                  Đồng bộ dữ liệu
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">
                  Chọn chế độ lưu trữ dữ liệu
                </p>
              </div>

              {connectionMessage && (
                <div className={`p-3.5 rounded-2xl text-center text-xs font-bold border ${
                  connectionStatus === 'success'
                    ? 'bg-emerald-50 border-emerald-100 text-emerald-800'
                    : connectionStatus === 'error'
                    ? 'bg-rose-50 border-rose-100 text-rose-800'
                    : 'bg-indigo-50 border-indigo-100 text-indigo-800'
                }`}>
                  {connectionMessage}
                </div>
              )}

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-600 block">Chế độ cơ sở dữ liệu</label>
                  <div className="flex flex-col gap-3">
                    <label className={`flex items-center gap-3 p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      dbMode === 'mysql' ? 'border-[#1D3557] bg-[#1D3557]/5' : 'border-slate-200 hover:border-slate-300'
                    }`}>
                      <input
                        type="radio"
                        name="db_mode"
                        checked={dbMode === 'mysql'}
                        onChange={() => setDbMode('mysql')}
                        className="text-[#1D3557] focus:ring-[#1D3557]"
                      />
                      <div>
                        <div className="text-sm font-bold text-slate-800">MySQL Cục bộ</div>
                        <div className="text-[11px] text-slate-400">Dữ liệu lưu trên máy tính này, chạy offline</div>
                      </div>
                    </label>
                    <label className={`flex items-center gap-3 p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      dbMode === 'supabase' ? 'border-[#1D3557] bg-[#1D3557]/5' : 'border-slate-200 hover:border-slate-300'
                    }`}>
                      <input
                        type="radio"
                        name="db_mode"
                        checked={dbMode === 'supabase'}
                        onChange={() => setDbMode('supabase')}
                        className="text-[#1D3557] focus:ring-[#1D3557]"
                      />
                      <div>
                        <div className="text-sm font-bold text-slate-800">Supabase Cloud</div>
                        <div className="text-[11px] text-slate-400">Đồng bộ đa thiết bị, cấu hình từ server trung tâm</div>
                      </div>
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-4 border-t border-slate-100">
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-6 py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-xs font-bold transition-all"
                >
                  <Save className="h-4 w-4" />
                  Lưu
                </button>
              </div>
            </form>
          )}

          {/* TAB 7: DATA SAO LUU */}
          {activeTab === 'data' && (
            <div className="space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-sm font-bold text-[#1D3557] uppercase tracking-wider flex items-center gap-2">
                  <Database className="h-4.5 w-4.5 text-slate-500" />
                  Quản lý & Sao lưu dữ liệu
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">Xuất tệp sao lưu lưu trữ trên máy cá nhân hoặc đặt lại các cài đặt hệ thống.</p>
              </div>

              <div className="space-y-4 bg-slate-50/50 p-5 rounded-2xl border border-slate-100">
                <h4 className="text-xs font-bold text-slate-800">1. Xuất cơ sở dữ liệu dự phòng</h4>
                <p className="text-[11px] text-slate-400">Tải xuống tệp lưu trữ cục bộ toàn bộ danh sách khu vực, phòng trọ, khách thuê, hợp đồng, hóa đơn, chi phí, dịch vụ định dạng JSON. Dùng tệp này để khôi phục khi cần.</p>
                <button
                  type="button"
                  onClick={handleExportData}
                  disabled={!!exportStatus}
                  className="flex items-center gap-1.5 px-5 py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 disabled:bg-slate-300 text-white rounded-xl text-xs font-bold shadow-sm transition-all"
                >
                  <Download className="h-4 w-4" />
                  {exportStatus || 'Tải xuống tệp Sao lưu (JSON)'}
                </button>
              </div>

              <div className="space-y-4 bg-sky-50/30 p-5 rounded-2xl border border-sky-100/50">
                <h4 className="text-xs font-bold text-sky-800">2. Khôi phục dữ liệu từ tệp sao lưu</h4>
                <p className="text-[11px] text-slate-400">Chọn tệp JSON để khôi phục. Hệ thống tự động gộp tenant trùng CCCD và phòng trùng tên vào dữ liệu hiện có, không tạo bản ghi mới.</p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) handleImportData(f)
                    e.target.value = ''
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={!!importStatus}
                  className="flex items-center gap-1.5 px-5 py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all disabled:bg-slate-300"
                >
                  <Upload className="h-4 w-4" />
                  {importStatus || 'Chọn tệp và Khôi phục'}
                </button>
              </div>

              <div className="space-y-4 bg-amber-50/30 p-5 rounded-2xl border border-amber-100/50">
                <h4 className="text-xs font-bold text-amber-800">3. Dọn dẹp dữ liệu trùng lặp</h4>
                <p className="text-[11px] text-slate-400">Tự động gộp các bản ghi tenant/phòng bị trùng (cùng CCCD hoặc cùng tên phòng) và xoá các bản ghi thừa.</p>
                <button
                  type="button"
                  onClick={handleDedupData}
                  disabled={!!dedupStatus}
                  className="flex items-center gap-1.5 px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all disabled:bg-slate-300"
                >
                  <RefreshCw className={`h-4 w-4 ${dedupStatus?.includes('Đang') ? 'animate-spin' : ''}`} />
                  {dedupStatus || 'Dọn dẹp dữ liệu trùng'}
                </button>
              </div>

              <div className="space-y-4 bg-rose-50/10 p-5 rounded-2xl border border-rose-100/30">
                <h4 className="text-xs font-bold text-rose-800">4. Khôi phục cài đặt gốc & Xoá toàn bộ dữ liệu</h4>
                <p className="text-[11px] text-slate-400">Thao tác này sẽ xoá sạch toàn bộ dữ liệu (khu vực, phòng, khách thuê, hợp đồng, hoá đơn, chi phí) và đưa cấu hình hệ thống về trạng thái mặc định.</p>
                {resetConfirmActive ? (
                  <div className="space-y-3 p-4 bg-rose-100/40 rounded-xl border border-rose-200">
                    <p className="text-xs font-semibold text-rose-700">
                      ⚠️ Cảnh báo: Hành động này sẽ xoá vĩnh viễn TOÀN BỘ dữ liệu trên cả thiết bị và đám mây!
                    </p>
                    <p className="text-[11px] text-rose-600">
                      💡 Khuyên nghị: Hãy <strong>sao lưu dữ liệu</strong> trước khi xoá (dùng nút "Xuất dữ liệu" bên trên).
                    </p>
                    <div className="flex items-center gap-3 pt-1">
                      <button
                        type="button"
                        disabled={resetCountdown > 0}
                        onClick={executeReset}
                        className="flex-1 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:bg-rose-300 text-white rounded-xl text-xs font-bold transition-all"
                      >
                        {resetCountdown > 0 ? `Chờ ${resetCountdown}s để xác nhận...` : 'Tôi hiểu, xoá tất cả'}
                      </button>
                      <button
                        type="button"
                        onClick={cancelReset}
                        className="px-4 py-2.5 border border-slate-200 hover:bg-slate-100 text-slate-600 rounded-xl text-xs font-bold transition-all"
                      >
                        Huỷ
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="flex items-center gap-1.5 px-5 py-2.5 border border-rose-200 hover:bg-rose-50 text-rose-600 rounded-xl text-xs font-bold transition-all"
                  >
                    <RefreshCw className="h-4 w-4" />
                    Xoá dữ liệu & Khôi phục gốc
                  </button>
                )}
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  )
}
