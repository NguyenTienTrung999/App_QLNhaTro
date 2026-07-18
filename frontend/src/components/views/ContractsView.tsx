import React, { useEffect, useState } from 'react'
import { Plus, Search, Eye, User, ArrowLeft, FileText, Download, ShieldCheck, Trash2, AlertCircle, Loader2, Calendar, Ban, Upload, ImageIcon, X, Check, Edit2 } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'

interface Room {
  id: string
  name: string
  rent_price: number
  status: string
  zone_id?: string
  zones?: {
    id: string
    name: string
  }
}

interface Tenant {
  id: string
  full_name: string
  phone: string
  room_id?: string
}

interface Contract {
  id: string
  room_id: string
  tenant_id: string
  start_date: string
  end_date: string
  deposit: number
  status: string
  contract_file_url?: string
  created_at?: string
  rooms?: {
    name: string
    rent_price: number
    zones?: {
      name: string
    }
  }
  tenants?: {
    full_name: string
    phone: string
    avatar_url?: string
  }
}

export const ContractsView: React.FC = () => {
  const [contracts, setContracts] = useState<Contract[]>([])
  const [rooms, setRooms] = useState<Room[]>([])
  const [tenants, setTenants] = useState<Tenant[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  // Detailed view state
  const [selectedContractId, setSelectedContractId] = useState<string | null>(null)

  // Form inputs state
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create')
  const [editingContractId, setEditingContractId] = useState<string | null>(null)
  
  const [zones, setZones] = useState<{ id: string; name: string }[]>([])
  const [selectedZoneId, setSelectedZoneId] = useState('')
  const [selectedRoomId, setSelectedRoomId] = useState('')
  const [selectedTenantId, setSelectedTenantId] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [deposit, setDeposit] = useState(0)
  const [contractStatus, setContractStatus] = useState('active')
  const [contractFileUrl, setContractFileUrl] = useState('')
  const [formError, setFormError] = useState('')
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

  async function loadData() {
    setLoading(true)
    try {
      const { data: zonesData } = await supabase.from('zones').select('id, name')
      setZones(zonesData || [])

      const { data: roomsData } = await supabase.from('rooms').select('id, name, rent_price, status, zone_id')
      setRooms(roomsData || [])

      // Fetch tenants and their active contract details (to resolve their current room_id if any)
      const { data: tenantsData } = await supabase.from('tenants').select('id, full_name, phone')
      
      const { data: activeContracts } = await supabase
        .from('contracts')
        .select('tenant_id, room_id')
        .eq('status', 'active')

      const mappedTenants = (tenantsData || []).map(t => {
        const matchingContract = (activeContracts || []).find(c => c.tenant_id === t.id)
        return {
          ...t,
          room_id: matchingContract ? matchingContract.room_id : undefined
        }
      })
      setTenants(mappedTenants)

      const { data: contractsData } = await supabase
        .from('contracts')
        .select(`
          *,
          rooms (
            name,
            rent_price,
            zones (name)
          ),
          tenants (
            full_name,
            phone,
            avatar_url
          )
        `)
        .order('created_at', { ascending: false })
      
      setContracts(contractsData || [])
    } catch (error) {
      console.error('Error loading contracts data:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    window.addEventListener('refresh-active-view', loadData)
    return () => window.removeEventListener('refresh-active-view', loadData)
  }, [])

  const handleOpenCreateModal = () => {
    setModalMode('create')
    setEditingContractId(null)
    
    // Find rooms that have tenants but do not currently have an active contract
    const eligibleRoom = rooms.find(r => {
      const hasTenants = tenants.some(t => t.room_id === r.id)
      const hasActiveContract = contracts.some(c => c.room_id === r.id && c.status === 'active')
      return hasTenants && !hasActiveContract
    })

    if (eligibleRoom) {
      setSelectedZoneId(eligibleRoom.zone_id || '')
      setSelectedRoomId(eligibleRoom.id)
    } else {
      setSelectedZoneId(zones.length > 0 ? zones[0].id : '')
      setSelectedRoomId('')
    }
    
    setSelectedTenantId('')
    
    const today = new Date()
    const todayStr = today.toISOString().split('T')[0]
    const nextYear = new Date()
    nextYear.setFullYear(today.getFullYear() + 1)
    const nextYearStr = nextYear.toISOString().split('T')[0]
    
    setStartDate(todayStr)
    setEndDate(nextYearStr)
    setDeposit(0)
    setContractStatus('active')
    setContractFileUrl('')
    setFormError('')
    setIsModalOpen(true)
  }

  const handleOpenEditModal = (contract: Contract) => {
    setModalMode('edit')
    setEditingContractId(contract.id)
    
    // Retrieve zone corresponding to room
    const matchingRoom = rooms.find(r => r.id === contract.room_id)
    setSelectedZoneId(matchingRoom ? matchingRoom.zone_id || '' : '')
    setSelectedRoomId(contract.room_id || '')
    setSelectedTenantId(contract.tenant_id || '')
    setStartDate(contract.start_date)
    setEndDate(contract.end_date)
    setDeposit(Number(contract.deposit || 0))
    setContractStatus(contract.status)
    setContractFileUrl(contract.contract_file_url || '')
    setFormError('')
    setIsModalOpen(true)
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
        setContractFileUrl(reader.result)
      }
    }
    reader.onerror = () => {
      setFormError('Lỗi đọc file ảnh.')
    }
    reader.readAsDataURL(file)
  }

  const handleSaveContract = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedRoomId) {
      setFormError('Vui lòng chọn phòng trọ!')
      return
    }
    if (!selectedTenantId) {
      setFormError('Vui lòng chọn khách thuê!')
      return
    }
    if (!startDate || !endDate) {
      setFormError('Vui lòng nhập đầy đủ ngày bắt đầu và ngày kết thúc!')
      return
    }

    setSubmitting(true)
    setFormError('')

    try {
      let prevRoomId = ''
      if (modalMode === 'edit' && editingContractId) {
        const prevContract = contracts.find(c => c.id === editingContractId)
        if (prevContract) {
          prevRoomId = prevContract.room_id
        }
      }

      const payload = {
        room_id: selectedRoomId,
        tenant_id: selectedTenantId,
        start_date: startDate,
        end_date: endDate,
        deposit: deposit,
        status: contractStatus,
        contract_file_url: contractFileUrl || null
      }

      if (modalMode === 'create') {
        const { data: existingContract } = await supabase
          .from('contracts')
          .select('id')
          .eq('tenant_id', selectedTenantId)
          .eq('status', 'active')
          .limit(1)
          .maybeSingle()

        if (existingContract) {
          const { error } = await supabase
            .from('contracts')
            .update(payload)
            .eq('id', existingContract.id)
          if (error) throw error
        } else {
          const { error } = await supabase.from('contracts').insert(payload)
          if (error) throw error
        }

        if (contractStatus === 'active') {
          await supabase.from('rooms').update({ status: 'occupied' }).eq('id', selectedRoomId)
        }
      } else {
        const { error } = await supabase
          .from('contracts')
          .update(payload)
          .eq('id', editingContractId)
        if (error) throw error

        if (prevRoomId && prevRoomId !== selectedRoomId) {
          await supabase.from('rooms').update({ status: 'available' }).eq('id', prevRoomId)
          if (contractStatus === 'active') {
            await supabase.from('rooms').update({ status: 'occupied' }).eq('id', selectedRoomId)
          }
        } else {
          if (contractStatus === 'active') {
            await supabase.from('rooms').update({ status: 'occupied' }).eq('id', selectedRoomId)
          } else {
            await supabase.from('rooms').update({ status: 'available' }).eq('id', selectedRoomId)
          }
        }
      }

      setIsModalOpen(false)
      await loadData()
      window.dispatchEvent(new Event('refresh-active-view'))
      
      setConfirmModal({
        isOpen: true,
        title: modalMode === 'create' ? 'Tạo thành công' : 'Cập nhật thành công',
        message: modalMode === 'create'
          ? 'Đã tạo hợp đồng thuê mới thành công.'
          : 'Đã cập nhật thông tin hợp đồng thành công.',
        showCancel: false,
        type: 'success',
        onConfirm: () => {}
      })
    } catch (err: any) {
      setFormError(err.message || 'Lỗi khi lưu hợp đồng')
    } finally {
      setSubmitting(false)
    }
  }

  const handleTerminateContract = async (contract: Contract) => {
    setConfirmModal({
      isOpen: true,
      title: 'Thanh lý hợp đồng',
      message: `Bạn có chắc chắn muốn thanh lý hợp đồng của phòng ${contract.rooms?.name}?`,
      showCancel: true,
      type: 'warning',
      onConfirm: async () => {
        try {
          const { error } = await supabase
            .from('contracts')
            .update({ status: 'inactive' })
            .eq('id', contract.id)
          
          if (error) throw error
          await supabase.from('rooms').update({ status: 'available' }).eq('id', contract.room_id)
          await loadData()
          window.dispatchEvent(new Event('refresh-active-view'))
          
          setConfirmModal({
            isOpen: true,
            title: 'Thanh lý thành công',
            message: `Hợp đồng phòng ${contract.rooms?.name} đã được thanh lý thành công.`,
            showCancel: false,
            type: 'success',
            onConfirm: () => {}
          })
        } catch (err: any) {
          console.error('Error terminating contract:', err)
          setConfirmModal({
            isOpen: true,
            title: 'Lỗi khi thanh lý',
            message: err.message || 'Không thể thanh lý hợp đồng',
            showCancel: false,
            type: 'error',
            onConfirm: () => {}
          })
        }
      }
    })
  }

  const handleDeleteContract = async (contractId: string, roomId: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Xác nhận xóa hợp đồng',
      message: 'Bạn có chắc chắn muốn xóa vĩnh viễn hợp đồng này không? Thao tác này không thể hoàn tác.',
      showCancel: true,
      type: 'warning',
      onConfirm: async () => {
        try {
          const { error } = await supabase.from('contracts').delete().eq('id', contractId)
          if (error) throw error
          
          await supabase.from('rooms').update({ status: 'available' }).eq('id', roomId)
          await loadData()
          window.dispatchEvent(new Event('refresh-active-view'))
          setSelectedContractId(null)
          
          setConfirmModal({
            isOpen: true,
            title: 'Xóa thành công',
            message: 'Đã xóa hợp đồng vĩnh viễn khỏi hệ thống.',
            showCancel: false,
            type: 'success',
            onConfirm: () => {}
          })
        } catch (err: any) {
          console.error('Error deleting contract:', err)
          setConfirmModal({
            isOpen: true,
            title: 'Lỗi khi xóa',
            message: err.message || 'Không thể xóa hợp đồng',
            showCancel: false,
            type: 'error',
            onConfirm: () => {}
          })
        }
      }
    })
  }

  const todayStr = new Date().toISOString().split('T')[0]
  const oneMonthFromNow = new Date()
  oneMonthFromNow.setDate(oneMonthFromNow.getDate() + 30)
  const oneMonthFromNowStr = oneMonthFromNow.toISOString().split('T')[0]

  const filteredContracts = contracts.filter(c => {
    const matchSearch = 
      (c.rooms?.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.tenants?.full_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.tenants?.phone || '').includes(searchTerm)
    
    if (!matchSearch) return false

    if (statusFilter === 'all') return true
    if (statusFilter === 'active') {
      // Active and NOT expired
      return c.status === 'active' && c.end_date >= todayStr
    }
    if (statusFilter === 'expiring') {
      // Active and expiring within 30 days
      return c.status === 'active' && c.end_date >= todayStr && c.end_date <= oneMonthFromNowStr
    }
    if (statusFilter === 'expired') {
      // Active and end_date has passed
      return c.status === 'active' && c.end_date < todayStr
    }
    if (statusFilter === 'inactive') {
      return c.status === 'inactive'
    }
    return true
  })

  const totalCount = contracts.length
  const activeCount = contracts.filter(c => c.status === 'active' && c.end_date >= todayStr).length
  const inactiveCount = contracts.filter(c => c.status === 'inactive').length

  const expiringSoonCount = contracts.filter(c => 
    c.status === 'active' && 
    c.end_date >= todayStr && 
    c.end_date <= oneMonthFromNowStr
  ).length

  const expiredCount = contracts.filter(c => 
    c.status === 'active' && 
    c.end_date < todayStr
  ).length

  const currentContract = contracts.find(c => c.id === selectedContractId)

  const formatVietnameseDate = (dateStr?: string) => {
    if (!dateStr) return 'N/A'
    try {
      const d = new Date(dateStr)
      if (isNaN(d.getTime())) return 'N/A'
      return d.toLocaleDateString('vi-VN')
    } catch {
      return 'N/A'
    }
  }

  return (
    <div className="space-y-8">
      {selectedContractId && currentContract ? (
        // ================= CONTRACT DETAIL VIEW =================
        <div className="space-y-8 animate-fadeIn">
          {/* Breadcrumb Navigation */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <nav className="flex items-center gap-2 text-slate-400 mb-2">
                <button onClick={() => setSelectedContractId(null)} className="font-semibold text-xs uppercase tracking-wider hover:text-primary transition-colors">
                  Hợp đồng
                </button>
                <ChevronRightIcon />
                <span className="font-semibold text-xs uppercase tracking-wider text-primary">
                  Chi tiết Hợp đồng
                </span>
              </nav>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => setSelectedContractId(null)}
                    className="p-1 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-900 transition-colors"
                    title="Quay lại"
                  >
                    <ArrowLeft className="h-4.5 w-4.5" />
                  </button>
                  <h2 className="text-lg md:text-3xl font-extrabold text-[#1D3557] tracking-tight truncate">Hợp đồng Phòng {currentContract.rooms?.name}</h2>
                </div>
                <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border w-fit ${
                  currentContract.status === 'active'
                    ? 'bg-sky-50 text-[#4EA8DE] border-sky-200'
                    : 'bg-slate-50 text-slate-500 border-slate-200'
                }`}>
                  {currentContract.status === 'active' ? 'Đang hoạt động' : 'Đã thanh lý'}
                </span>
              </div>
              <p className="text-[10px] text-slate-400 mt-0.5 font-semibold">Mã hợp đồng: #HD-{currentContract.id.slice(0, 8).toUpperCase()}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto mt-4 md:mt-0">
              <button 
                onClick={() => handleOpenEditModal(currentContract)}
                className="flex items-center justify-center gap-1.5 px-4 py-2 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 font-semibold text-xs rounded-xl transition-all shadow-sm"
              >
                <Edit2 className="h-4 w-4 shrink-0" />
                <span>Chỉnh sửa</span>
              </button>
              {currentContract.status === 'active' && (
                <button 
                  onClick={() => handleTerminateContract(currentContract)}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 bg-rose-50 border border-rose-200 hover:bg-rose-100/50 text-rose-600 font-semibold text-xs rounded-xl transition-all"
                >
                  <Ban className="h-4 w-4 shrink-0" />
                  <span>Thanh lý</span>
                </button>
              )}
              <button 
                onClick={() => handleDeleteContract(currentContract.id, currentContract.room_id)}
                className="flex items-center justify-center gap-1.5 px-4 py-2 bg-white border border-rose-200 hover:border-rose-300 text-rose-600 hover:bg-rose-50 font-semibold text-xs rounded-xl transition-all shadow-sm"
                title="Xóa vĩnh viễn"
              >
                <Trash2 className="h-4 w-4 shrink-0" />
                <span>Xóa bỏ</span>
              </button>
            </div>
          </div>

          {/* Bento Grid */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-8 space-y-6">
              <section className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-6">
                <h3 className="font-bold text-lg text-slate-900 border-b border-slate-100 pb-4">Thông tin điều khoản hợp đồng</h3>
                <div className="grid grid-cols-2 gap-6 text-sm">
                  <div className="space-y-1">
                    <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Phòng trọ</span>
                    <p className="font-bold text-slate-800 text-lg">Phòng {currentContract.rooms?.name}</p>
                    <p className="text-xs text-slate-500">{currentContract.rooms?.zones?.name || 'Khu vực chưa xác định'}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Khách thuê đại diện</span>
                    <p className="font-bold text-[#1D3557] text-lg hover:underline cursor-pointer">{currentContract.tenants?.full_name}</p>
                    <p className="text-xs text-slate-500">SĐT: {currentContract.tenants?.phone}</p>
                  </div>
                  <div className="space-y-1 pt-4 border-t border-slate-50">
                    <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Giá thuê phòng</span>
                    <p className="font-extrabold text-[#4EA8DE] text-xl font-mono">{Number(currentContract.rooms?.rent_price || 0).toLocaleString('vi-VN')}đ<span className="text-xs text-slate-400 font-normal"> / tháng</span></p>
                  </div>
                  <div className="space-y-1 pt-4 border-t border-slate-50">
                    <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Tiền đặt cọc</span>
                    <p className="font-extrabold text-slate-800 text-xl font-mono">{Number(currentContract.deposit).toLocaleString('vi-VN')}đ</p>
                  </div>
                  <div className="space-y-1 pt-4 border-t border-slate-50">
                    <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Ngày hiệu lực</span>
                    <p className="font-bold text-slate-700">{formatVietnameseDate(currentContract.start_date)}</p>
                  </div>
                  <div className="space-y-1 pt-4 border-t border-slate-50">
                    <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Ngày kết thúc</span>
                    <p className="font-bold text-slate-700">{formatVietnameseDate(currentContract.end_date)}</p>
                  </div>
                </div>
              </section>

              <section className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-base text-slate-900">Tệp hợp đồng đính kèm</h3>
                  {currentContract.contract_file_url && (
                    <button className="flex items-center gap-1 text-xs font-bold text-[#4EA8DE] hover:underline">
                      <Download className="h-3.5 w-3.5" />
                      Tải về tệp
                    </button>
                  )}
                </div>
                {currentContract.contract_file_url ? (
                  <div className="border border-slate-200 rounded-2xl overflow-hidden bg-slate-50 flex items-center justify-center p-4 min-h-[300px]">
                    <img 
                      src={currentContract.contract_file_url} 
                      alt="Hợp đồng đính kèm" 
                      className="max-h-[500px] rounded-lg border border-slate-100 object-contain shadow-sm"
                    />
                  </div>
                ) : (
                  <div className="border border-dashed border-slate-200 rounded-2xl p-12 text-center text-slate-400">
                    <FileText className="h-10 w-10 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs font-semibold">Chưa có tệp scan/ảnh chụp hợp đồng được tải lên.</p>
                  </div>
                )}
              </section>
            </div>

            <div className="md:col-span-4 space-y-6">
              <section className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm">
                <h4 className="font-bold text-sm text-slate-400 uppercase tracking-widest mb-4">Đại diện ký hợp đồng</h4>
                <div className="flex items-center gap-4 mb-4">
                  <div className="h-12 w-12 rounded-full bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center">
                    {currentContract.tenants?.avatar_url ? (
                      <img src={currentContract.tenants.avatar_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <User className="h-6 w-6 text-slate-400" />
                    )}
                  </div>
                  <div>
                    <h5 className="font-bold text-slate-800 text-base">{currentContract.tenants?.full_name}</h5>
                    <p className="text-xs text-slate-500">{currentContract.tenants?.phone}</p>
                  </div>
                </div>
                <div className="text-xs space-y-2 border-t border-slate-100 pt-4 text-slate-600">
                  <div className="flex justify-between">
                    <span>Mã định danh (CCCD)</span>
                    <span className="font-bold text-slate-800">{(currentContract.tenants as any)?.id_card || 'Chưa cập nhật'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Quê quán</span>
                    <span className="font-bold text-slate-800">{(currentContract.tenants as any)?.hometown || 'Chưa cập nhật'}</span>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      ) : (
        // ================= MAIN CONTRACTS LIST VIEW =================
        <div className="space-y-8 animate-fadeIn">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-[#E1E2EC] pb-4 md:pb-6">
            <div>
              <h2 className="text-xl md:text-3xl font-extrabold text-[#1D3557] tracking-tight">Quản lý Hợp đồng</h2>
              <p className="text-xs md:text-sm text-slate-500 mt-0.5">Danh sách hồ sơ pháp lý, tiền cọc và thời hạn thuê trọ</p>
            </div>
            <button 
              onClick={handleOpenCreateModal}
              className="flex items-center justify-center gap-1.5 px-3 py-2 md:px-5 md:py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-xs md:text-sm font-bold transition-all duration-200 w-full md:w-auto"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span className="md:hidden">Tạo hợp đồng</span>
              <span className="hidden md:inline">Tạo hợp đồng mới</span>
            </button>
          </div>

          {/* Stats Bar */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 md:gap-6">
            <div className="bg-white p-3.5 md:p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Tổng hợp đồng</span>
                <span className="text-lg md:text-2xl font-black text-slate-800 mt-1 block">{totalCount}</span>
              </div>
              <div className="p-2 md:p-3 bg-slate-50 rounded-xl text-slate-500 shrink-0">
                <FileText className="h-5 w-5 md:h-6 md:w-6" />
              </div>
            </div>
            <div className="bg-white p-3.5 md:p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-[9px] md:text-[10px] font-bold text-[#4EA8DE] uppercase tracking-widest block">Đang hoạt động</span>
                <span className="text-lg md:text-2xl font-black text-[#4EA8DE] mt-1 block">{activeCount}</span>
              </div>
              <div className="p-2 md:p-3 bg-sky-50 rounded-xl text-[#4EA8DE] shrink-0">
                <ShieldCheck className="h-5 w-5 md:h-6 md:w-6" />
              </div>
            </div>
            <div className="bg-white p-3.5 md:p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-[9px] md:text-[10px] font-bold text-amber-500 uppercase tracking-widest block">Sắp hết hạn</span>
                <span className="text-lg md:text-2xl font-black text-amber-500 mt-1 block">{expiringSoonCount}</span>
              </div>
              <div className="p-2 md:p-3 bg-amber-50 rounded-xl text-amber-500 shrink-0">
                <Calendar className="h-5 w-5 md:h-6 md:w-6" />
              </div>
            </div>
            <div className="bg-white p-3.5 md:p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-[9px] md:text-[10px] font-bold text-rose-500 uppercase tracking-widest block">Đã hết hạn</span>
                <span className="text-lg md:text-2xl font-black text-rose-500 mt-1 block">{expiredCount}</span>
              </div>
              <div className="p-2 md:p-3 bg-rose-50 rounded-xl text-rose-500 shrink-0">
                <AlertCircle className="h-5 w-5 md:h-6 md:w-6" />
              </div>
            </div>
            <div className="bg-white p-3.5 md:p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Đã thanh lý</span>
                <span className="text-lg md:text-2xl font-black text-slate-500 mt-1 block">{inactiveCount}</span>
              </div>
              <div className="p-2 md:p-3 bg-slate-100 rounded-xl text-slate-400 shrink-0">
                <Ban className="h-5 w-5 md:h-6 md:w-6" />
              </div>
            </div>
          </div>

          {/* Filters and Search */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 bg-white p-3 md:p-4 rounded-xl border border-slate-200/80 shadow-[0_5px_15px_rgba(0,0,0,0.01)]">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm kiếm hợp đồng theo phòng, khách..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-slate-200/80 rounded-lg text-xs focus:outline-none focus:border-[#4EA8DE] focus:ring-1 focus:ring-[#4EA8DE] transition-all bg-slate-50/30"
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider hidden md:inline">Trạng thái:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:border-[#4EA8DE] focus:ring-1 focus:ring-[#4EA8DE] transition-all"
              >
                <option value="all">Tất cả ({totalCount})</option>
                <option value="active">Đang hiệu lực ({activeCount})</option>
                <option value="expiring">Sắp hết hạn ({expiringSoonCount})</option>
                <option value="expired">Đã hết hạn ({expiredCount})</option>
                <option value="inactive">Đã thanh lý ({inactiveCount})</option>
              </select>
            </div>
          </div>

          {/* Table Container */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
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
              <table className="w-full text-left text-sm text-slate-600 min-w-[850px]">
                <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-4 whitespace-nowrap">Phòng</th>
                    <th className="px-6 py-4 whitespace-nowrap">Họ tên khách thuê</th>
                    <th className="px-6 py-4 whitespace-nowrap">Ngày bắt đầu</th>
                    <th className="px-6 py-4 whitespace-nowrap">Ngày kết thúc</th>
                    <th className="px-6 py-4 whitespace-nowrap">Tiền đặt cọc</th>
                    <th className="px-6 py-4 whitespace-nowrap">Trạng thái</th>
                    <th className="px-6 py-4 text-right whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-slate-400">Đang tải hồ sơ hợp đồng...</td>
                    </tr>
                  ) : filteredContracts.length > 0 ? (
                    filteredContracts.map((contract) => (
                      <tr key={contract.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="px-2 py-1 bg-slate-50 rounded-lg border border-slate-100 text-slate-700 font-semibold font-mono">
                            Phòng {contract.rooms?.name || 'N/A'}
                          </span>
                        </td>
                        <td className="px-6 py-4 font-semibold text-slate-800 whitespace-nowrap">{contract.tenants?.full_name || 'N/A'}</td>
                        <td className="px-6 py-4 font-mono text-slate-500 whitespace-nowrap">{formatVietnameseDate(contract.start_date)}</td>
                        <td className="px-6 py-4 font-mono text-slate-500 whitespace-nowrap">{formatVietnameseDate(contract.end_date)}</td>
                        <td className="px-6 py-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                          {Number(contract.deposit || 0).toLocaleString('vi-VN')}đ
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {(() => {
                            if (contract.status === 'inactive') {
                              return (
                                <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-500">
                                  Đã thanh lý
                                </span>
                              )
                            }
                            
                            const isExpired = contract.end_date < todayStr
                            const isExpiring = contract.end_date >= todayStr && contract.end_date <= oneMonthFromNowStr
                            
                            if (isExpired) {
                              return (
                                <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-500 border border-rose-100">
                                  Đã hết hạn
                                </span>
                              )
                            }
                            if (isExpiring) {
                              return (
                                <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-600 border border-amber-200">
                                  Sắp hết hạn
                                </span>
                              )
                            }
                            return (
                              <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-[#4EA8DE] border border-sky-100">
                                Đang hiệu lực
                              </span>
                            )
                          })()}
                        </td>
                        <td className="px-6 py-4 text-right space-x-2 whitespace-nowrap">
                          <button 
                            onClick={() => setSelectedContractId(contract.id)}
                            className="p-1.5 text-slate-400 hover:text-[#1D3557] rounded-lg hover:bg-slate-50 transition-colors"
                            title="Xem chi tiết"
                          >
                            <Eye className="h-4.5 w-4.5" />
                          </button>
                          <button 
                            onClick={() => handleOpenEditModal(contract)}
                            className="p-1.5 text-slate-400 hover:text-[#4EA8DE] rounded-lg hover:bg-slate-50 transition-colors"
                            title="Chỉnh sửa"
                          >
                            <Edit2 className="h-4.5 w-4.5" />
                          </button>
                          {contract.status === 'active' && (
                            <button 
                               onClick={() => handleTerminateContract(contract)}
                              className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-slate-50 transition-colors"
                              title="Thanh lý hợp đồng"
                            >
                              <Ban className="h-4.5 w-4.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-slate-400">Không tìm thấy hợp đồng nào phù hợp.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* CREATE/EDIT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-backdrop-in">
          <div className="bg-white rounded-3xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-xl border border-slate-100 overflow-hidden animate-content-in">
            {/* Header */}
            <div className="bg-[#1D3557] px-6 py-4 flex items-center justify-between text-white shrink-0">
              <h3 className="font-bold text-lg">{modalMode === 'create' ? 'Tạo hợp đồng mới' : 'Chỉnh sửa điều khoản hợp đồng'}</h3>
              <button onClick={() => setIsModalOpen(false)} className="p-1 text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition-colors">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Form Body */}
            <form onSubmit={handleSaveContract} className="p-6 space-y-4 overflow-y-auto flex-1">
              {formError && (
                <div className="p-3 bg-rose-50 text-rose-800 text-xs font-semibold rounded-xl border border-rose-100 text-center">
                  {formError}
                </div>
              )}

              {/* Zone Choice */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Chọn Khu vực</label>
                <select
                  required
                  value={selectedZoneId}
                  onChange={(e) => {
                    const zoneId = e.target.value
                    setSelectedZoneId(zoneId)
                    // Find rooms matching zone that have tenants and do not have an active contract
                    const matchingRooms = rooms.filter(r => r.zone_id === zoneId)
                    const eligibleRooms = matchingRooms.filter(r => {
                      const hasTenants = tenants.some(t => t.room_id === r.id)
                      const hasActiveContract = contracts.some(c => c.room_id === r.id && c.status === 'active')
                      return hasTenants && !hasActiveContract
                    })
                    
                    if (eligibleRooms.length > 0) {
                      setSelectedRoomId(eligibleRooms[0].id)
                    } else if (matchingRooms.length > 0) {
                      setSelectedRoomId(matchingRooms[0].id) // Fallback to any room in zone
                    } else {
                      setSelectedRoomId('')
                    }
                    setSelectedTenantId('')
                  }}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-semibold"
                >
                  <option value="" disabled>-- Chọn khu vực --</option>
                  {zones.map(z => (
                    <option key={z.id} value={z.id}>{z.name}</option>
                  ))}
                </select>
              </div>

              {/* Room Choice */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Chọn Phòng trọ</label>
                <select
                  required
                  value={selectedRoomId}
                  onChange={(e) => {
                    setSelectedRoomId(e.target.value)
                    setSelectedTenantId('') // Reset tenant choice to select from newly selected room
                  }}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-semibold"
                >
                  <option value="" disabled>-- Chọn một phòng --</option>
                  {rooms
                    .filter(r => r.zone_id === selectedZoneId)
                    .filter(r => {
                      // Only show rooms with tenants and without active contract, except the current editing room
                      const hasTenants = tenants.some(t => t.room_id === r.id)
                      const hasActiveContract = contracts.some(c => c.room_id === r.id && c.status === 'active')
                      const isCurrentEditing = r.id === selectedRoomId
                      return (hasTenants && !hasActiveContract) || isCurrentEditing
                    })
                    .map(r => {
                      const isAvailable = r.status === 'available'
                      const isSelected = r.id === selectedRoomId
                      if (!isAvailable && !isSelected && modalMode === 'edit') return null
                      return (
                        <option key={r.id} value={r.id}>
                          Phòng {r.name} - {Number(r.rent_price).toLocaleString('vi-VN')}đ ({isAvailable ? 'Trống' : 'Đang thuê'})
                        </option>
                      )
                    })}
                </select>
              </div>

              {/* Tenant Choice */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Chọn Khách thuê đại diện ký hợp đồng</label>
                <select
                  required
                  value={selectedTenantId}
                  onChange={(e) => setSelectedTenantId(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-semibold"
                >
                  <option value="" disabled>-- Chọn khách thuê thuộc phòng --</option>
                  {tenants
                    .filter(t => {
                      // Only show tenants belonging to selected room
                      if (!selectedRoomId) return false
                      return t.room_id === selectedRoomId
                    })
                    .map(t => (
                      <option key={t.id} value={t.id}>{t.full_name} ({t.phone})</option>
                    ))}
                  
                  {/* Fallback to all tenants if no tenants exist in that room yet, or if it is a vacant room */}
                  {tenants.filter(t => selectedRoomId && t.room_id === selectedRoomId).length === 0 && (
                    <>
                      <option value="" disabled className="text-slate-400">--- Danh sách khách thuê hệ thống (Chưa gán phòng) ---</option>
                      {tenants
                        .filter(t => !t.room_id) // Only show unassigned tenants
                        .map(t => (
                          <option key={t.id} value={t.id}>{t.full_name} ({t.phone}) - Chưa có phòng</option>
                        ))}
                    </>
                  )}
                </select>
              </div>

              {/* Date pickers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Ngày bắt đầu</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Ngày kết thúc</label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-mono"
                  />
                  {/* Quick extension shortcuts */}
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    {[
                      { label: '+3t', value: 3 },
                      { label: '+6t', value: 6 },
                      { label: '+1 năm', value: 12 },
                      { label: '+2 năm', value: 24 }
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          const base = endDate ? new Date(endDate) : new Date()
                          if (isNaN(base.getTime())) return
                          const newD = new Date(base)
                          newD.setMonth(newD.getMonth() + opt.value)
                          setEndDate(newD.toISOString().split('T')[0])
                        }}
                        className="px-2.5 py-1 bg-sky-50 hover:bg-sky-100/80 border border-sky-100 text-[#4EA8DE] text-[10px] font-bold rounded-lg transition-all"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Deposit */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Tiền đặt cọc (VND)</label>
                <input
                  type="number"
                  value={deposit}
                  onChange={(e) => setDeposit(Number(e.target.value))}
                  placeholder="0"
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-mono"
                />
              </div>

              {/* Status */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Trạng thái hợp đồng</label>
                  <select
                    value={contractStatus}
                    onChange={(e) => setContractStatus(e.target.value)}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-semibold"
                  >
                    <option value="active">Đang hiệu lực</option>
                    <option value="inactive">Đã thanh lý</option>
                  </select>
                </div>
              </div>

              {/* Upload Contract File */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Ảnh chụp Hợp đồng</label>
                
                <div className="h-40 w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-50 relative flex items-center justify-center">
                  {contractFileUrl ? (
                    <>
                      <img src={contractFileUrl} alt="Hợp đồng Preview" className="w-full h-full object-contain p-2" />
                      <button
                        type="button"
                        onClick={() => setContractFileUrl('')}
                        className="absolute top-2 right-2 p-1.5 bg-rose-600/90 text-white rounded-lg hover:bg-rose-600 transition-colors shadow-sm"
                        title="Xóa ảnh"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </>
                  ) : (
                    <div className="text-center text-slate-400 text-xs flex flex-col items-center gap-1">
                      <ImageIcon className="h-8 w-8 text-slate-300" />
                      Chưa tải lên ảnh hợp đồng
                    </div>
                  )}
                </div>

                <div className="relative">
                  <input
                    type="file"
                    id="contract-file-upload"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <label
                    htmlFor="contract-file-upload"
                    className="w-full py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Upload className="h-4 w-4 text-slate-400" />
                    Tải ảnh hợp đồng lên từ máy tính (Dưới 1MB)
                  </label>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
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
      )}
      {/* Custom Confirmation Modal */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-backdrop-in">
          <div className="bg-white rounded-3xl w-full max-w-sm shadow-2xl border border-slate-100 p-6 space-y-4 animate-content-in text-center">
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
              <h3 className="font-bold text-lg text-slate-900">{confirmModal.title}</h3>
              <p className="text-sm text-slate-500 whitespace-pre-line">{confirmModal.message}</p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              {confirmModal.showCancel !== false && (
                <button
                  type="button"
                  onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 text-sm font-semibold transition-colors"
                >
                  Hủy bỏ
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  confirmModal.onConfirm()
                  setConfirmModal(prev => ({ ...prev, isOpen: false }))
                }}
                className={`px-5 py-2 text-white rounded-xl text-sm font-semibold transition-all shadow-md ${
                  confirmModal.type === 'success'
                    ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/10'
                    : 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/10'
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

const ChevronRightIcon = () => (
  <svg className="h-3 w-3 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M9 5l7 7-7 7" />
  </svg>
)
