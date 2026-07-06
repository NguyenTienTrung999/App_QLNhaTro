import React, { useEffect, useState } from 'react'
import { Plus, Search, Eye, User, ArrowLeft, FileText, Download, ShieldCheck, Trash2, AlertCircle, Loader2, Calendar, Ban, Upload, ImageIcon, X, Check, Edit2 } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'

interface Room {
  id: string
  name: string
  rent_price: number
  status: string
}

interface Tenant {
  id: string
  full_name: string
  phone: string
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
      const { data: roomsData } = await supabase.from('rooms').select('id, name, rent_price, status')
      setRooms(roomsData || [])

      const { data: tenantsData } = await supabase.from('tenants').select('id, full_name, phone')
      setTenants(tenantsData || [])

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
    const firstAvailableRoom = rooms.find(r => r.status === 'available')
    setSelectedRoomId(firstAvailableRoom ? firstAvailableRoom.id : '')
    setSelectedTenantId(tenants.length > 0 ? tenants[0].id : '')
    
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

  const filteredContracts = contracts.filter(c => {
    const matchSearch = 
      (c.rooms?.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.tenants?.full_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.tenants?.phone || '').includes(searchTerm)
    
    if (statusFilter === 'all') return matchSearch
    return matchSearch && c.status === statusFilter
  })

  const totalCount = contracts.length
  const activeCount = contracts.filter(c => c.status === 'active').length
  const inactiveCount = contracts.filter(c => c.status === 'inactive').length

  const todayStr = new Date().toISOString().split('T')[0]
  const oneMonthFromNow = new Date()
  oneMonthFromNow.setDate(oneMonthFromNow.getDate() + 30)
  const oneMonthFromNowStr = oneMonthFromNow.toISOString().split('T')[0]

  const expiringSoonCount = contracts.filter(c => 
    c.status === 'active' && 
    c.end_date >= todayStr && 
    c.end_date <= oneMonthFromNowStr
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
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setSelectedContractId(null)}
                  className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-900 transition-colors"
                  title="Quay lại"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <h2 className="text-3xl font-extrabold text-[#1D3557] tracking-tight">Hợp đồng Phòng {currentContract.rooms?.name}</h2>
                <span className={`inline-flex px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border ${
                  currentContract.status === 'active'
                    ? 'bg-sky-50 text-[#4EA8DE] border-sky-200'
                    : 'bg-slate-50 text-slate-500 border-slate-200'
                }`}>
                  {currentContract.status === 'active' ? 'Đang hoạt động' : 'Đã thanh lý'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 font-semibold">Mã hợp đồng: #HD-{currentContract.id.slice(0, 8).toUpperCase()}</p>
            </div>
            <div className="flex items-center gap-3">
              <button 
                onClick={() => handleOpenEditModal(currentContract)}
                className="flex items-center gap-2 px-5 py-2.5 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 font-semibold text-sm rounded-xl transition-all shadow-sm"
              >
                <Edit2 className="h-4 w-4" />
                Chỉnh sửa hợp đồng
              </button>
              {currentContract.status === 'active' && (
                <button 
                  onClick={() => handleTerminateContract(currentContract)}
                  className="flex items-center gap-2 px-5 py-2.5 bg-rose-50 border border-rose-200 hover:bg-rose-100/50 text-rose-600 font-semibold text-sm rounded-xl transition-all"
                >
                  <Ban className="h-4 w-4" />
                  Thanh lý hợp đồng
                </button>
              )}
              <button 
                onClick={() => handleDeleteContract(currentContract.id, currentContract.room_id)}
                className="p-2.5 text-slate-400 hover:text-rose-600 rounded-xl hover:bg-rose-50 transition-colors"
                title="Xóa vĩnh viễn"
              >
                <Trash2 className="h-5 w-5" />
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
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-3xl font-extrabold text-[#1D3557] tracking-tight">Quản lý Hợp đồng</h2>
              <p className="text-slate-500 mt-1">Danh sách hồ sơ pháp lý, tiền cọc và thời hạn thuê trọ</p>
            </div>
            <button 
              onClick={handleOpenCreateModal}
              className="flex items-center gap-2 px-4 py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-sm font-semibold transition-all duration-200"
            >
              <Plus className="h-4 w-4" />
              Tạo hợp đồng mới
            </button>
          </div>

          {/* Stats Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Tổng hợp đồng</span>
                <span className="text-2xl font-black text-slate-800 mt-1 block">{totalCount}</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl text-slate-500">
                <FileText className="h-6 w-6" />
              </div>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-[#4EA8DE] uppercase tracking-widest block">Đang hoạt động</span>
                <span className="text-2xl font-black text-[#4EA8DE] mt-1 block">{activeCount}</span>
              </div>
              <div className="p-3 bg-sky-50 rounded-xl text-[#4EA8DE]">
                <ShieldCheck className="h-6 w-6" />
              </div>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-amber-500 uppercase tracking-widest block">Sắp hết hạn (30 ngày)</span>
                <span className="text-2xl font-black text-amber-500 mt-1 block">{expiringSoonCount}</span>
              </div>
              <div className="p-3 bg-amber-50 rounded-xl text-amber-500">
                <Calendar className="h-6 w-6" />
              </div>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Đã thanh lý</span>
                <span className="text-2xl font-black text-slate-500 mt-1 block">{inactiveCount}</span>
              </div>
              <div className="p-3 bg-slate-100 rounded-xl text-slate-400">
                <Ban className="h-6 w-6" />
              </div>
            </div>
          </div>

          {/* Filters and Search */}
          <div className="flex items-center gap-4 bg-white p-4 rounded-xl border border-slate-200/80 shadow-[0_5px_15px_rgba(0,0,0,0.01)]">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm kiếm hợp đồng theo tên phòng, họ tên khách thuê, số điện thoại..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-slate-200/80 rounded-lg text-sm focus:outline-none focus:border-[#4EA8DE] focus:ring-1 focus:ring-[#4EA8DE] transition-all bg-slate-50/30"
              />
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold">
              <button 
                onClick={() => setStatusFilter('all')}
                className={`px-3.5 py-2 rounded-lg transition-colors ${statusFilter === 'all' ? 'bg-[#1D3557] text-white' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'}`}
              >
                Tất cả
              </button>
              <button 
                onClick={() => setStatusFilter('active')}
                className={`px-3.5 py-2 rounded-lg transition-colors ${statusFilter === 'active' ? 'bg-[#1D3557] text-white' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'}`}
              >
                Đang hiệu lực
              </button>
              <button 
                onClick={() => setStatusFilter('inactive')}
                className={`px-3.5 py-2 rounded-lg transition-colors ${statusFilter === 'inactive' ? 'bg-[#1D3557] text-white' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'}`}
              >
                Đã thanh lý
              </button>
            </div>
          </div>

          {/* Table Container */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-4">Phòng</th>
                    <th className="px-6 py-4">Họ tên khách thuê</th>
                    <th className="px-6 py-4">Ngày bắt đầu</th>
                    <th className="px-6 py-4">Ngày kết thúc</th>
                    <th className="px-6 py-4">Tiền đặt cọc</th>
                    <th className="px-6 py-4">Trạng thái</th>
                    <th className="px-6 py-4 text-right">Thao tác</th>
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
                        <td className="px-6 py-4">
                          <span className="px-2 py-1 bg-slate-50 rounded-lg border border-slate-100 text-slate-700 font-semibold font-mono">
                            Phòng {contract.rooms?.name || 'N/A'}
                          </span>
                        </td>
                        <td className="px-6 py-4 font-semibold text-slate-800">{contract.tenants?.full_name || 'N/A'}</td>
                        <td className="px-6 py-4 font-mono text-slate-500">{formatVietnameseDate(contract.start_date)}</td>
                        <td className="px-6 py-4 font-mono text-slate-500">{formatVietnameseDate(contract.end_date)}</td>
                        <td className="px-6 py-4 font-mono font-semibold text-slate-800">
                          {Number(contract.deposit || 0).toLocaleString('vi-VN')}đ
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                            contract.status === 'active' ? 'bg-sky-50 text-[#4EA8DE]' : 'bg-slate-100 text-slate-500'
                          }`}>
                            {contract.status === 'active' ? 'Đang hiệu lực' : 'Đã thanh lý'}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right space-x-2">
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

              {/* Room Choice */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Chọn Phòng trọ</label>
                <select
                  required
                  value={selectedRoomId}
                  onChange={(e) => setSelectedRoomId(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-semibold"
                >
                  <option value="" disabled>-- Chọn một phòng --</option>
                  {rooms.map(r => {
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
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Chọn Khách thuê đại diện</label>
                <select
                  required
                  value={selectedTenantId}
                  onChange={(e) => setSelectedTenantId(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-semibold"
                >
                  <option value="" disabled>-- Chọn khách thuê --</option>
                  {tenants.map(t => (
                    <option key={t.id} value={t.id}>{t.full_name} ({t.phone})</option>
                  ))}
                </select>
              </div>

              {/* Date pickers */}
              <div className="grid grid-cols-2 gap-4">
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
