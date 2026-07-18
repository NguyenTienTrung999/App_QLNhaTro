import React, { useState, useEffect } from 'react'
import { X, Loader2, Upload, ImageIcon } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'

interface TenantFormModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  mode?: 'create' | 'edit'
  editingTenantId?: string | null
}

export const TenantFormModal: React.FC<TenantFormModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  mode = 'create',
  editingTenantId = null
}) => {
  const [tenantName, setTenantName] = useState('')
  const [tenantPhone, setTenantPhone] = useState('')
  const [tenantIdCard, setTenantIdCard] = useState('')
  const [tenantHometown, setTenantHometown] = useState('')
  const [tenantOccupation, setTenantOccupation] = useState('')
  const [tenantAvatarUrl, setTenantAvatarUrl] = useState('')
  
  // Police registration fields
  const [tenantGender, setTenantGender] = useState('Nam')
  const [tenantBirthYear, setTenantBirthYear] = useState('')
  const [tenantPermanentAddress, setTenantPermanentAddress] = useState('')
  const [tenantReason, setTenantReason] = useState('Thuê nhà để ở')
  const [tenantArrivalDate, setTenantArrivalDate] = useState('')
  const [tenantDepartureDate, setTenantDepartureDate] = useState('')

  // Zone, Room and Deposit fields
  const [zones, setZones] = useState<any[]>([])
  const [rooms, setRooms] = useState<any[]>([])
  const [tenantZoneId, setTenantZoneId] = useState('')
  const [tenantRoomId, setTenantRoomId] = useState('')
  const [tenantDeposit, setTenantDeposit] = useState<number>(0)
  const [autoContract, setAutoContract] = useState(true)
  const [contractDuration, setContractDuration] = useState<'3m' | '6m' | '1y'>('1y')
  
  // Internal tracking states
  const [prevRoomId, setPrevRoomId] = useState('')
  const [activeContractId, setActiveContractId] = useState('')
  
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  const [shouldRender, setShouldRender] = useState(isOpen)
  const [isClosing, setIsClosing] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true)
      setIsClosing(false)
    } else {
      setIsClosing(true)
      const timer = setTimeout(() => {
        setShouldRender(false)
        setIsClosing(false)
      }, 150)
      return () => clearTimeout(timer)
    }
  }, [isOpen])

  useEffect(() => {
    async function loadFormOptions() {
      try {
        const { data: zonesData } = await supabase.from('zones').select('*')
        setZones(zonesData || [])
        
        const { data: roomsData } = await supabase.from('rooms').select('*')
        setRooms(roomsData || [])
      } catch (err) {
        console.error('Error loading options:', err)
      }
    }
    if (isOpen) {
      loadFormOptions()
    }
  }, [isOpen])

  // Auto-calculate departure date if auto-contract is enabled and values change
  useEffect(() => {
    if (autoContract && tenantArrivalDate) {
      const start = new Date(tenantArrivalDate)
      if (!isNaN(start.getTime())) {
        const end = new Date(start)
        if (contractDuration === '3m') {
          end.setMonth(start.getMonth() + 3)
        } else if (contractDuration === '6m') {
          end.setMonth(start.getMonth() + 6)
        } else if (contractDuration === '1y') {
          end.setFullYear(start.getFullYear() + 1)
        }
        setTenantDepartureDate(end.toISOString().split('T')[0])
      }
    }
  }, [autoContract, tenantArrivalDate, contractDuration])

  useEffect(() => {
    if (isOpen) {
      if (mode === 'edit' && editingTenantId) {
        loadTenantData(editingTenantId)
      } else {
        setTenantName('')
        setTenantPhone('')
        setTenantIdCard('')
        setTenantHometown('')
        setTenantOccupation('')
        setTenantAvatarUrl('')
        setTenantGender('Nam')
        setTenantBirthYear('')
        setTenantPermanentAddress('')
        setTenantReason('Thuê nhà để ở')
        
        // Default arrival date to today, departure to today + 1 year
        const today = new Date()
        const todayStr = today.toISOString().split('T')[0]
        const nextYear = new Date()
        nextYear.setFullYear(today.getFullYear() + 1)
        const nextYearStr = nextYear.toISOString().split('T')[0]
        
        setTenantArrivalDate(todayStr)
        setTenantDepartureDate(nextYearStr)
        setTenantZoneId('')
        setTenantRoomId('')
        setTenantDeposit(0)
        setPrevRoomId('')
        setActiveContractId('')
        setAutoContract(true) // Tự động tạo hợp đồng khi thêm người ở mới
        setContractDuration('1y')
        setFormError('')
      }
    }
  }, [isOpen, mode, editingTenantId])

  async function loadTenantData(id: string) {
    try {
      const { data, error } = await supabase.from('tenants').select('*').eq('id', id).single()
      if (error) throw error
      if (data) {
        setTenantName(data.full_name || '')
        setTenantPhone(data.phone || '')
        setTenantIdCard(data.id_card || '')
        setTenantHometown(data.hometown || '')
        setTenantOccupation(data.occupation || '')
        setTenantAvatarUrl(data.avatar_url || '')
        setTenantGender(data.gender || 'Nam')
        setTenantBirthYear(data.birth_year || '')
        setTenantPermanentAddress(data.permanent_address || '')
        setTenantReason(data.reason || 'Thuê nhà để ở')
        setTenantArrivalDate(data.arrival_date || '')
        setTenantDepartureDate(data.departure_date || '')

        // Load active contract to retrieve room, zone and deposit
        const { data: contractData } = await supabase
          .from('contracts')
          .select('*, rooms(*)')
          .eq('tenant_id', id)
          .eq('status', 'active')
          .limit(1)
          .maybeSingle()

        if (contractData) {
          setTenantZoneId(contractData.rooms?.zone_id || '')
          setTenantRoomId(contractData.room_id || '')
          setTenantDeposit(Number(contractData.deposit || 0))
          setPrevRoomId(contractData.room_id || '')
          setActiveContractId(contractData.id)
          setAutoContract(true)
        } else {
          setTenantZoneId('')
          setTenantRoomId('')
          setTenantDeposit(0)
          setPrevRoomId('')
          setActiveContractId('')
          setAutoContract(false)
        }
      }
    } catch (err: any) {
      setFormError(err.message || 'Lỗi khi tải dữ liệu khách thuê')
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (file.size > 1024 * 1024) {
      setFormError('Hình ảnh quá lớn! Vui lòng chọn ảnh nhỏ hơn 1MB.')
      return
    }

    const reader = new FileReader()
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        setTenantAvatarUrl(reader.result)
      }
    }
    reader.onerror = () => {
      setFormError('Lỗi đọc file ảnh.')
    }
    reader.readAsDataURL(file)
  }

  const handleSaveTenant = async (e: React.FormEvent) => {
    e.preventDefault()
    
    // Mandatory Validation
    if (!tenantName.trim()) {
      setFormError('Vui lòng nhập họ và tên!')
      return
    }
    if (!tenantPhone.trim()) {
      setFormError('Vui lòng nhập số điện thoại!')
      return
    }
    if (!tenantBirthYear.trim()) {
      setFormError('Vui lòng nhập năm sinh!')
      return
    }
    if (!tenantIdCard.trim()) {
      setFormError('Vui lòng nhập số CCCD!')
      return
    }
    if (!tenantHometown.trim()) {
      setFormError('Vui lòng nhập quê quán!')
      return
    }
    if (!tenantPermanentAddress.trim()) {
      setFormError('Vui lòng nhập hộ khẩu thường trú!')
      return
    }
    if (!tenantArrivalDate) {
      setFormError('Vui lòng nhập ngày bắt đầu tạm trú!')
      return
    }
    if (autoContract) {
      if (!tenantZoneId) {
        setFormError('Vui lòng chọn khu vực!')
        return
      }
      if (!tenantRoomId) {
        setFormError('Vui lòng chọn phòng trọ!')
        return
      }
    }

    if (submitting) return
    setSubmitting(true)
    setFormError('')

    try {
      const tenantPayload = {
        full_name: tenantName,
        phone: tenantPhone,
        id_card: tenantIdCard,
        hometown: tenantHometown,
        occupation: tenantOccupation || null,
        avatar_url: tenantAvatarUrl || null,
        gender: tenantGender,
        birth_year: tenantBirthYear,
        permanent_address: tenantPermanentAddress,
        reason: tenantReason,
        arrival_date: tenantArrivalDate,
        departure_date: tenantDepartureDate || null
      }

      let tenantId = editingTenantId || ''

      if (mode === 'create') {
        // 1. Create Tenant
        const { data: newTenant, error: tenantErr } = await supabase
          .from('tenants')
          .insert(tenantPayload)
          .select()
          .single()

        if (tenantErr) throw tenantErr
        tenantId = newTenant.id

        // 2. Create Active Contract only if autoContract AND a room is selected
        if (autoContract && tenantRoomId) {
          const contractPayload = {
            room_id: tenantRoomId,
            tenant_id: tenantId,
            start_date: tenantArrivalDate,
            end_date: tenantDepartureDate || null,
            deposit: tenantDeposit || 0,
            status: 'active'
          }
          const { error: contractErr } = await supabase.from('contracts').insert(contractPayload)
          if (contractErr) throw contractErr

          // 3. Update Room Status to occupied
          await supabase.from('rooms').update({ status: 'occupied' }).eq('id', tenantRoomId)
        }
      } else {
        // Edit Mode
        // 1. Update Tenant Info
        const { error: tenantErr } = await supabase
          .from('tenants')
          .update(tenantPayload)
          .eq('id', tenantId)
        if (tenantErr) throw tenantErr

        // 2. Sync contract based on room assignment and autoContract flag
        if (autoContract && tenantRoomId) {
          const contractPayload = {
            room_id: tenantRoomId,
            start_date: tenantArrivalDate,
            end_date: tenantDepartureDate || null,
            deposit: tenantDeposit || 0
          }
          if (activeContractId) {
            const { error: contractErr } = await supabase
              .from('contracts')
              .update(contractPayload)
              .eq('id', activeContractId)
            if (contractErr) throw contractErr

            if (prevRoomId && prevRoomId !== tenantRoomId) {
              await supabase.from('rooms').update({ status: 'available' }).eq('id', prevRoomId)
              await supabase.from('rooms').update({ status: 'occupied' }).eq('id', tenantRoomId)
            }
          } else {
            // Check if tenant already has an active contract before creating new one
            const { data: existingContract } = await supabase
              .from('contracts')
              .select('id')
              .eq('tenant_id', tenantId)
              .eq('status', 'active')
              .maybeSingle()

            if (existingContract) {
              await supabase.from('contracts').update(contractPayload).eq('id', existingContract.id)
            } else {
              const newContractPayload = {
                ...contractPayload,
                tenant_id: tenantId,
                status: 'active'
              }
              const { error: contractErr } = await supabase.from('contracts').insert(newContractPayload)
              if (contractErr) throw contractErr
            }
            await supabase.from('rooms').update({ status: 'occupied' }).eq('id', tenantRoomId)
          }
        } else if (!autoContract && activeContractId) {
          // autoContract is off but tenant has an active contract → terminate it
          const { error: deleteErr } = await supabase
            .from('contracts')
            .delete()
            .eq('id', activeContractId)
          if (deleteErr) throw deleteErr

          if (prevRoomId) {
            await supabase.from('rooms').update({ status: 'available' }).eq('id', prevRoomId)
          }
        }
      }

      onSuccess()
      onClose()
    } catch (err: any) {
      setFormError(err.message || 'Lỗi khi lưu thông tin khách thuê')
    } finally {
      setSubmitting(false)
    }
  }

  if (!shouldRender) return null

  // Filter rooms based on selected zone (show available + occupied, hide maintenance)
  // Note: if editing, the tenant's current room is also shown as an option
  const filteredRooms = rooms.filter(r => {
    const isSameZone = r.zone_id === tenantZoneId
    const isNotMaintenance = r.status !== 'maintenance'
    const isCurrentRoom = r.id === prevRoomId
    return isSameZone && (isNotMaintenance || isCurrentRoom)
  })

  return (
    <div className={`fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-all duration-150 ${isClosing ? 'opacity-0' : 'animate-backdrop-in'}`}>
      <div className={`bg-white rounded-3xl w-full max-w-4xl max-h-[95vh] flex flex-col shadow-[0_25px_60px_rgba(0,0,0,0.15)] border border-slate-100 overflow-hidden transition-all duration-150 ${isClosing ? 'scale-95 opacity-0' : 'animate-content-in'}`}>
        {/* Header */}
        <div className="bg-[#1D3557] px-4 md:px-6 py-3.5 md:py-4.5 flex items-center justify-between text-white shrink-0">
          <h3 className="font-bold text-sm md:text-lg truncate">
            {mode === 'create' ? 'Thêm khách thuê & Nhận phòng' : 'Chỉnh sửa hồ sơ khách thuê'}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>
 
        {/* Scrollable Form body in two column layout */}
        <form onSubmit={handleSaveTenant} className="p-4 md:p-6 space-y-4 md:space-y-6 overflow-y-auto flex-1">
          {formError && (
            <div className="p-3 bg-rose-50 text-rose-800 text-xs font-semibold rounded-xl border border-rose-100 text-center">
              {formError}
            </div>
          )}
 
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 items-start">
            {/* Left Column: Personal info & police registration */}
            <div className="space-y-3.5">
              <h4 className="text-xs font-bold text-[#1D3557] uppercase tracking-wider pb-2 border-b border-slate-100">
                Thông tin cá nhân & Đăng ký tạm trú
              </h4>
 
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-wider">Họ và tên *</label>
                  <input
                    type="text"
                    required
                    value={tenantName}
                    onChange={(e) => setTenantName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    className="w-full px-3 py-1.5 md:px-3.5 md:py-2 border border-slate-200 rounded-xl text-xs md:text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800"
                  />
                </div>
 
                <div className="space-y-1">
                  <label className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-wider">Số điện thoại *</label>
                  <input
                    type="text"
                    required
                    value={tenantPhone}
                    onChange={(e) => setTenantPhone(e.target.value)}
                    placeholder="09xx xxx xxx"
                    className="w-full px-3 py-1.5 md:px-3.5 md:py-2 border border-slate-200 rounded-xl text-xs md:text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800"
                  />
                </div>
              </div>
 
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-wider">Giới tính *</label>
                  <select
                    value={tenantGender}
                    onChange={(e) => setTenantGender(e.target.value)}
                    className="w-full px-3 py-1.5 md:px-3.5 md:py-2 border border-slate-200 rounded-xl text-xs md:text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800"
                  >
                    <option value="Nam">Nam</option>
                    <option value="Nữ">Nữ</option>
                  </select>
                </div>
 
                <div className="space-y-1">
                  <label className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-wider">Năm sinh *</label>
                  <input
                    type="text"
                    required
                    value={tenantBirthYear}
                    onChange={(e) => setTenantBirthYear(e.target.value)}
                    placeholder="1995"
                    className="w-full px-3 py-1.5 md:px-3.5 md:py-2 border border-slate-200 rounded-xl text-xs md:text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800"
                  />
                </div>
              </div>
 
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-wider">Số CCCD *</label>
                  <input
                    type="text"
                    required
                    value={tenantIdCard}
                    onChange={(e) => setTenantIdCard(e.target.value)}
                    placeholder="012345678901"
                    className="w-full px-3 py-1.5 md:px-3.5 md:py-2 border border-slate-200 rounded-xl text-xs md:text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-mono"
                  />
                </div>
 
                <div className="space-y-1">
                  <label className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-wider">Quê quán *</label>
                  <input
                    type="text"
                    required
                    value={tenantHometown}
                    onChange={(e) => setTenantHometown(e.target.value)}
                    placeholder="Hải Phòng..."
                    className="w-full px-3 py-1.5 md:px-3.5 md:py-2 border border-slate-200 rounded-xl text-xs md:text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800"
                  />
                </div>
              </div>
 
              <div className="space-y-1">
                <label className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-wider">Nơi đăng ký HK thường trú *</label>
                <input
                  type="text"
                  required
                  value={tenantPermanentAddress}
                  onChange={(e) => setTenantPermanentAddress(e.target.value)}
                  placeholder="Số 12 Ngõ 34, P. Láng Thượng, Q. Đống Đa, Hà Nội"
                  className="w-full px-3 py-1.5 md:px-3.5 md:py-2 border border-slate-200 rounded-xl text-xs md:text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800"
                />
              </div>
 
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-wider">Nghề nghiệp</label>
                  <input
                    type="text"
                    value={tenantOccupation}
                    onChange={(e) => setTenantOccupation(e.target.value)}
                    placeholder="Kỹ sư, Sinh viên..."
                    className="w-full px-3 py-1.5 md:px-3.5 md:py-2 border border-slate-200 rounded-xl text-xs md:text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800"
                  />
                </div>
 
                <div className="space-y-1">
                  <label className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-wider">Lý do tạm trú *</label>
                  <input
                    type="text"
                    required
                    value={tenantReason}
                    onChange={(e) => setTenantReason(e.target.value)}
                    placeholder="Thuê nhà để ở"
                    className="w-full px-3 py-1.5 md:px-3.5 md:py-2 border border-slate-200 rounded-xl text-xs md:text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800"
                  />
                </div>
              </div>
 
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-wider">Ngày bắt đầu tạm trú *</label>
                  <input
                    type="date"
                    required
                    value={tenantArrivalDate}
                    onChange={(e) => setTenantArrivalDate(e.target.value)}
                    className="w-full px-3 py-1.5 md:px-3.5 md:py-2 border border-slate-200 rounded-xl text-xs md:text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-mono"
                  />
                </div>
 
                <div className="space-y-1">
                  <label className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-wider">Ngày kết thúc tạm trú</label>
                  <input
                    type="date"
                    value={tenantDepartureDate}
                    onChange={(e) => setTenantDepartureDate(e.target.value)}
                    className="w-full px-3 py-1.5 md:px-3.5 md:py-2 border border-slate-200 rounded-xl text-xs md:text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-mono"
                  />
                </div>
              </div>
            </div>
 
            {/* Right Column: Room assignment & Avatar */}
            <div className="space-y-4">
              <div className="bg-slate-50 p-4 md:p-5 rounded-2xl border border-slate-150 space-y-3.5">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200/60 flex-wrap gap-2">
                  <h4 className="text-xs font-bold text-[#1D3557] uppercase tracking-wider">
                    Thông tin Nhận phòng & Đặt cọc
                  </h4>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input 
                      type="checkbox" 
                      className="sr-only peer" 
                      checked={autoContract}
                      onChange={(e) => setAutoContract(e.target.checked)}
                    />
                    <div className="w-9 h-5 bg-slate-250 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#4EA8DE]"></div>
                    <span className="ml-2 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Tạo hợp đồng</span>
                  </label>
                </div>
                
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600">Chọn Khu vực *</label>
                  <select
                    required
                    value={tenantZoneId}
                    onChange={(e) => {
                      setTenantZoneId(e.target.value)
                      setTenantRoomId('')
                    }}
                    className="w-full px-3 py-1.5 md:px-3.5 md:py-2 border border-slate-200 rounded-xl text-xs md:text-sm focus:outline-none focus:border-[#4EA8DE] bg-white text-slate-800 font-semibold"
                  >
                    <option value="" disabled>-- Chọn Khu vực --</option>
                    {zones.map(z => (
                      <option key={z.id} value={z.id}>{z.name}</option>
                    ))}
                  </select>
                </div>
 
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600">Chọn Phòng *</label>
                  <select
                    required
                    disabled={!tenantZoneId}
                    value={tenantRoomId}
                    onChange={(e) => setTenantRoomId(e.target.value)}
                    className="w-full px-3 py-1.5 md:px-3.5 md:py-2 border border-slate-200 rounded-xl text-xs md:text-sm focus:outline-none focus:border-[#4EA8DE] bg-white text-slate-800 font-semibold disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="" disabled>-- Chọn Phòng --</option>
                    {filteredRooms.map(r => (
                      <option key={r.id} value={r.id}>
                        Phòng {r.name} ({Number(r.rent_price).toLocaleString('vi-VN')}đ)
                      </option>
                    ))}
                  </select>
                </div>
 
                {autoContract && tenantRoomId && (
                  <>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600">Thời hạn hợp đồng</label>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { value: '3m', label: '3 tháng' },
                          { value: '6m', label: '6 tháng' },
                          { value: '1y', label: '1 năm' }
                        ].map(opt => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setContractDuration(opt.value as any)}
                            className={`py-1.5 md:py-2 rounded-xl text-xs font-bold transition-all border ${
                              contractDuration === opt.value
                                ? 'bg-[#1D3557] text-white border-[#1D3557] shadow-sm'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
 
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600">Tiền đặt cọc phòng (VNĐ)</label>
                      <input
                        type="number"
                        value={tenantDeposit}
                        onChange={(e) => setTenantDeposit(Number(e.target.value))}
                        placeholder="Ví dụ: 3000000"
                        className="w-full px-3 py-1.5 md:px-3.5 md:py-2 border border-slate-200 rounded-xl text-xs md:text-sm focus:outline-none focus:border-[#4EA8DE] bg-white text-slate-800 font-mono font-bold"
                      />
                    </div>
                  </>
                )}
              </div>
 
              {/* Avatar selection */}
              <div className="space-y-2">
                <label className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-wider block">Ảnh đại diện</label>
                <div className="h-40 w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-50 relative flex items-center justify-center">
                  {tenantAvatarUrl ? (
                    <>
                      <img src={tenantAvatarUrl} alt="Preview" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setTenantAvatarUrl('')}
                        className="absolute top-2 right-2 p-1.5 bg-rose-600/90 text-white rounded-lg hover:bg-rose-600 transition-colors shadow-sm"
                        title="Xóa ảnh"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </>
                  ) : (
                    <div className="text-center text-slate-400 text-xs flex flex-col items-center gap-1.5">
                      <ImageIcon className="h-8 w-8 text-slate-300" />
                      Chưa chọn ảnh
                    </div>
                  )}
                </div>

                <div className="relative">
                  <input
                    type="file"
                    id="tenant-file-upload-modal"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <label
                    htmlFor="tenant-file-upload-modal"
                    className="w-full py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Upload className="h-4 w-4 text-slate-400" />
                    Tải ảnh lên từ máy tính (Dưới 1MB)
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 text-sm font-semibold transition-colors"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-sm font-semibold transition-all flex items-center gap-1.5 disabled:bg-slate-200"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Lưu thay đổi
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
