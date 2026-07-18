import React, { useEffect, useState } from 'react'
import { Plus, Search, User, ArrowLeft, ChevronRight, ArrowRight, ShieldCheck, Edit, Trash2, AlertCircle, Loader2, Building, Layers, MapPin, DollarSign, Bed, Wrench, Check } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { RoomFormModal } from '../modals/RoomFormModal'

interface Zone {
  id: string
  name: string
}

interface Room {
  id: string
  zone_id: string
  name: string
  rent_price: number
  area: number
  status: string
  utilities?: string[]
  tenant_name?: string
  image_url?: string
  zones?: {
    id: string
    name: string
  }
}

interface Contract {
  id: string
  start_date: string
  end_date: string
  deposit: number
  tenants?: {
    full_name: string
    occupation: string
    avatar_url: string
    phone: string
  }
}

interface Invoice {
  id: string
  billing_month: string
  electricity_prev: number
  electricity_curr: number
  water_prev: number
  water_curr: number
  total_amount: number
  status: string
}

export const RoomsView: React.FC = () => {
  const [rooms, setRooms] = useState<Room[]>([])
  const [zones, setZones] = useState<Zone[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedZone, setSelectedZone] = useState('all')
  const [selectedStatus, setSelectedStatus] = useState('all')

  // Room details state
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null)
  const [activeRoomContracts, setActiveRoomContracts] = useState<Contract[]>([])
  const [activeRoomInvoices, setActiveRoomInvoices] = useState<Invoice[]>([])
  const [roomExpenses, setRoomExpenses] = useState<any[]>([])
  const [loadingRoomDetails, setLoadingRoomDetails] = useState(false)

  // Form Modal state
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create')
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null)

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

  // Grab to scroll states for payment history table
  const paymentTableRef = React.useRef<HTMLDivElement>(null)
  const [isPaymentMouseDown, setIsPaymentMouseDown] = useState(false)
  const [paymentStartX, setPaymentStartX] = useState(0)
  const [paymentScrollLeft, setPaymentScrollLeft] = useState(0)

  const handlePaymentMouseDown = (e: React.MouseEvent) => {
    const container = paymentTableRef.current
    if (!container) return
    setIsPaymentMouseDown(true)
    setPaymentStartX(e.pageX - container.offsetLeft)
    setPaymentScrollLeft(container.scrollLeft)
  }

  const handlePaymentMouseLeaveOrUp = () => {
    setIsPaymentMouseDown(false)
  }

  const handlePaymentMouseMove = (e: React.MouseEvent) => {
    if (!isPaymentMouseDown) return
    e.preventDefault()
    const container = paymentTableRef.current
    if (!container) return
    const x = e.pageX - container.offsetLeft
    const walk = (x - paymentStartX) * 1.5
    container.scrollLeft = paymentScrollLeft - walk
  }

  async function loadRoomsData() {
    setLoading(true)
    try {
      const { data: zonesData } = await supabase.from('zones').select('*')
      setZones(zonesData || [])

      const { data: roomsData } = await supabase.from('rooms').select('*')
      const { data: contractTenants } = await supabase
        .from('contracts')
        .select('room_id, tenants(id, full_name)')
        .eq('status', 'active')

      if (roomsData) {
        const loadedRooms = roomsData.map((room: any) => {
          const contractInfo = (contractTenants || []).find((c: any) => c.room_id === room.id)
          const tenant = contractInfo?.tenants
          const zone = (zonesData || []).find((z: any) => z.id === room.zone_id)
          let tenantName = tenant?.full_name || ''
          let dynamicStatus = room.status

          if (tenant?.id) {
            dynamicStatus = 'occupied'
          } else if (room.status === 'occupied') {
            dynamicStatus = 'available'
          }

          return {
            ...room,
            status: dynamicStatus,
            tenant_name: tenantName,
            zones: zone || null
          }
        })
        setRooms(loadedRooms as any)
      }
    } catch (error) {
      console.error('Error loading rooms:', error)
    } finally {
      setLoading(false)
    }
  }

  async function loadRoomDetails(roomId: string) {
    setLoadingRoomDetails(true)
    try {
      const { data: contractsData } = await supabase
        .from('contracts')
        .select('*, tenants(*)')
        .eq('room_id', roomId)
        .eq('status', 'active')
      
      setActiveRoomContracts(contractsData || [])

      const { data: invoicesData } = await supabase
        .from('invoices')
        .select('*')
        .eq('room_id', roomId)
        .order('billing_month', { ascending: false })
      
      setActiveRoomInvoices(invoicesData || [])

      const { data: expensesData } = await supabase
        .from('expenses')
        .select('*')
        .eq('room_id', roomId)
        .order('expense_date', { ascending: false })

      setRoomExpenses(expensesData || [])
    } catch (error) {
      console.error('Error loading room details:', error)
    } finally {
      setLoadingRoomDetails(false)
    }
  }

  useEffect(() => {
    loadRoomsData()
    window.addEventListener('refresh-active-view', loadRoomsData)
    return () => window.removeEventListener('refresh-active-view', loadRoomsData)
  }, [])

  useEffect(() => {
    if (selectedRoomId) {
      loadRoomDetails(selectedRoomId)
    }
  }, [selectedRoomId])

  const handleOpenCreateModal = () => {
    setModalMode('create')
    setEditingRoomId(null)
    setIsModalOpen(true)
  }

  const handleOpenEditModal = (room: Room) => {
    setModalMode('edit')
    setEditingRoomId(room.id)
    setIsModalOpen(true)
  }

  const handleDeleteRoom = async (roomId: string, name: string) => {
    const room = rooms.find(r => r.id === roomId)
    if (room && room.status === 'occupied') {
      setConfirmModal({
        isOpen: true,
        title: 'Không thể xóa phòng',
        message: `Phòng ${name} hiện đang có khách thuê hoạt động. Vui lòng thanh lý hoặc kết thúc hợp đồng thuê trước khi xóa phòng.`,
        showCancel: false,
        type: 'error',
        onConfirm: () => {}
      })
      return
    }

    setConfirmModal({
      isOpen: true,
      title: 'Xác nhận xóa phòng',
      message: `Bạn có chắc chắn muốn xóa phòng ${name} không?`,
      showCancel: true,
      type: 'warning',
      onConfirm: async () => {
        try {
          await supabase.from('contracts').delete().eq('room_id', roomId)
          await supabase.from('invoices').delete().eq('room_id', roomId)
          const { error } = await supabase.from('rooms').delete().eq('id', roomId)
          if (error) {
            setConfirmModal({
              isOpen: true,
              title: 'Không thể xóa',
              message: `Không thể xóa phòng này.\nChi tiết: ${error.message}`,
              showCancel: false,
              type: 'error',
              onConfirm: () => {}
            })
            console.error(error)
          } else {
            await loadRoomsData()
            window.dispatchEvent(new Event('refresh-active-view'))
            setSelectedRoomId(null)
            setConfirmModal({
              isOpen: true,
              title: 'Xóa thành công',
              message: `Đã xóa phòng ${name} thành công.`,
              showCancel: false,
              type: 'success',
              onConfirm: () => {}
            })
          }
        } catch (err: any) {
          setConfirmModal({
            isOpen: true,
            title: 'Lỗi khi xóa',
            message: err.message || 'Lỗi không xác định',
            showCancel: false,
            type: 'error',
            onConfirm: () => {}
          })
        }
      }
    })
  }

  const filteredRooms = rooms.filter(room => {
    const matchesSearch = room.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          (room.tenant_name && room.tenant_name.toLowerCase().includes(searchTerm.toLowerCase()))
    const matchesZone = selectedZone === 'all' || room.zone_id === selectedZone
    const matchesStatus = selectedStatus === 'all' || room.status === selectedStatus
    
    return matchesSearch && matchesZone && matchesStatus
  })

  // Calculate metrics for summary cards
  const totalRoomsCount = rooms.length
  const emptyRoomsCount = rooms.filter(r => r.status === 'available').length
  const occupiedRoomsCount = rooms.filter(r => r.status === 'occupied').length
  const maintenanceRoomsCount = rooms.filter(r => r.status === 'maintenance').length

  const formatContractDate = (dateStr: any) => {
    if (!dateStr || dateStr === 'N/A') return 'N/A'
    try {
      const d = new Date(dateStr)
      if (isNaN(d.getTime())) return 'N/A'
      return d.toLocaleDateString('vi-VN')
    } catch {
      return 'N/A'
    }
  }

  const currentRoom = rooms.find(r => r.id === selectedRoomId)

  return (
    <div className="space-y-8">
      {selectedRoomId && currentRoom ? (
        // ================= ROOM DETAILS VIEW =================
        <div className="space-y-8 animate-fadeIn">
          {/* Breadcrumbs & Title */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <nav className="flex items-center gap-2 text-slate-400 mb-2">
                <button onClick={() => setSelectedRoomId(null)} className="font-semibold text-xs uppercase tracking-wider hover:text-primary transition-colors">
                  Quản lý Phòng
                </button>
                <ChevronRight className="h-3 w-3 text-slate-300" />
                <span className="font-semibold text-xs uppercase tracking-wider text-slate-500">
                  {currentRoom.zones?.name || 'Khu trọ'}
                </span>
                <ChevronRight className="h-3 w-3 text-slate-300" />
                <span className="font-semibold text-xs uppercase tracking-wider text-primary">
                  Chi tiết Phòng {currentRoom.name}
                </span>
              </nav>
              <div className="flex items-center flex-wrap gap-2 md:gap-3">
                <button 
                  onClick={() => setSelectedRoomId(null)}
                  className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-900 transition-colors shrink-0"
                  title="Quay lại"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <h2 className="text-xl md:text-3xl font-extrabold text-[#1D3557] tracking-tight">Phòng {currentRoom.name}</h2>
                <span className={`inline-flex px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border shrink-0 whitespace-nowrap ${
                  currentRoom.status === 'occupied'
                    ? 'bg-emerald-50 text-emerald-600 border-emerald-200'
                    : currentRoom.status === 'available'
                    ? 'bg-sky-50 text-[#4EA8DE] border-sky-200'
                    : 'bg-amber-50 text-amber-600 border-amber-200'
                }`}>
                  {currentRoom.status === 'occupied' ? 'Đang thuê' : currentRoom.status === 'available' ? 'Còn trống' : 'Bảo trì'}
                </span>
              </div>
              <p className="text-sm text-slate-500 mt-1">Phân loại: Căn hộ Studio cao cấp · {currentRoom.area} m² diện tích</p>
            </div>
            <div className="flex items-center flex-wrap gap-2 md:gap-3">
              <button 
                onClick={() => handleOpenEditModal(currentRoom)}
                className="flex items-center gap-1.5 px-3 md:px-5 py-2 md:py-2.5 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 font-semibold text-xs md:text-sm rounded-xl transition-all shadow-sm shrink-0"
              >
                <Edit className="h-3.5 w-3.5" />
                Chỉnh sửa phòng
              </button>
              <button 
                onClick={() => handleDeleteRoom(currentRoom.id, currentRoom.name)}
                className="flex items-center gap-1.5 px-3 md:px-5 py-2 md:py-2.5 bg-white border border-rose-200 hover:border-rose-300 text-rose-600 hover:bg-rose-50 font-semibold text-xs md:text-sm rounded-xl transition-all shadow-sm shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Xóa phòng
              </button>
              <button 
                onClick={() => setSelectedRoomId(null)}
                className="flex items-center gap-1.5 px-3 md:px-5 py-2 md:py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white font-semibold text-xs md:text-sm rounded-xl transition-all shadow-md shadow-[#1D3557]/10 shrink-0"
              >
                Quay lại danh sách
              </button>
            </div>
          </div>

          {/* Bento Grid Details */}
          <div className="grid grid-cols-12 gap-6">
            {/* Left Column: Room Image Frame */}
            <div className="col-span-12 lg:col-span-8 bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-sm relative min-h-[400px] flex flex-col justify-end">
              {currentRoom.image_url ? (
                <img 
                  src={currentRoom.image_url} 
                  alt={`Room ${currentRoom.name}`} 
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-tr from-[#1D3557] to-[#4EA8DE] flex items-center justify-center text-white/10">
                  <Building className="h-28 w-28" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-transparent to-transparent"></div>
              
              <div className="relative z-10 p-6 text-white space-y-3">
                <div className="flex gap-3">
                  <div className="bg-white/20 backdrop-blur-md px-3.5 py-1.5 rounded-lg flex items-center gap-2 text-xs font-semibold">
                    <Layers className="h-3.5 w-3.5" />
                    <span>{currentRoom.area} m²</span>
                  </div>
                  <div className="bg-white/20 backdrop-blur-md px-3.5 py-1.5 rounded-lg flex items-center gap-2 text-xs font-semibold">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>Khu trọ: {currentRoom.zones?.name || 'Chưa phân loại'}</span>
                  </div>
                </div>
                <h3 className="text-2xl font-bold">Phòng {currentRoom.name}</h3>
                <p className="text-white/80 text-sm">{currentRoom.zones?.name || 'Khu trọ'} · Diện tích {currentRoom.area} m² · Trang bị {currentRoom.utilities?.length || 0} tiện ích.</p>
              </div>
            </div>

            {/* Right Column: Specification and Tenant Info */}
            <div className="col-span-12 lg:col-span-4 flex flex-col gap-6">
              {/* Specification Card */}
              <div className="p-6 bg-white border border-slate-200/80 rounded-2xl shadow-sm">
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">Thông số phòng trọ</h4>
                <ul className="divide-y divide-slate-100">
                  <li className="flex items-center justify-between py-3">
                    <span className="text-sm text-slate-500 flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-slate-400" />
                      Khu vực
                    </span>
                    <span className="text-sm font-semibold text-slate-900">{currentRoom.zones?.name || 'N/A'}</span>
                  </li>
                  <li className="flex items-center justify-between py-3">
                    <span className="text-sm text-slate-500 flex items-center gap-2">
                      <DollarSign className="h-4 w-4 text-slate-400" />
                      Giá thuê hàng tháng
                    </span>
                    <span className="text-sm font-extrabold text-[#1D3557] font-mono">
                      {Number(currentRoom.rent_price).toLocaleString('vi-VN')}đ
                    </span>
                  </li>
                  <li className="flex items-center justify-between py-3">
                    <span className="text-sm text-slate-500 flex items-center gap-2">
                      <Layers className="h-4 w-4 text-slate-400" />
                      Diện tích phòng
                    </span>
                    <span className="text-sm font-semibold text-slate-900">{currentRoom.area} m²</span>
                  </li>
                  <li className="flex items-center justify-between py-3">
                    <span className="text-sm text-slate-500 flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-slate-400" />
                      Trạng thái hiện tại
                    </span>
                    <span className={`text-xs font-bold uppercase ${
                      currentRoom.status === 'occupied' ? 'text-emerald-600' : currentRoom.status === 'available' ? 'text-sky-500' : 'text-amber-500'
                    }`}>
                      {currentRoom.status === 'occupied' ? 'Đã cho thuê' : currentRoom.status === 'available' ? 'Sẵn sàng' : 'Bảo trì'}
                    </span>
                  </li>
                </ul>
                <div className="mt-4 pt-4 border-t border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Tiện ích đi kèm</p>
                  <div className="flex flex-wrap gap-1.5">
                    {currentRoom.utilities && currentRoom.utilities.length > 0 ? (
                      currentRoom.utilities.map((u, idx) => (
                        <span key={idx} className="px-2 py-1 bg-slate-50 text-slate-600 text-[10px] font-semibold rounded-md border border-slate-100">
                          {u}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs italic text-slate-400">Không có tiện ích đi kèm</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Active Tenant / Room Empty Card */}
              {loadingRoomDetails ? (
                <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center justify-center py-12">
                  <Loader2 className="h-6 w-6 animate-spin text-[#1D3557]" />
                </div>
              ) : currentRoom.status === 'occupied' && activeRoomContracts.length > 0 ? (
                <div className="p-6 bg-[#1D3557] text-white rounded-2xl shadow-md relative overflow-hidden flex flex-col justify-between h-full">
                  <div className="relative z-10 space-y-4">
                    <h4 className="text-[10px] font-bold text-white/50 uppercase tracking-widest">Khách thuê hiện tại ({activeRoomContracts.length})</h4>
                    
                    <div className="space-y-3 max-h-[180px] overflow-y-auto pr-1">
                      {activeRoomContracts.map((contract) => (
                        <div key={contract.id} className="flex items-center gap-3 py-1.5 border-b border-white/5 last:border-0">
                          {contract.tenants?.avatar_url ? (
                            <img 
                              src={contract.tenants.avatar_url} 
                              alt={contract.tenants.full_name} 
                              className="w-10 h-10 rounded-xl object-cover border border-white/20 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center shrink-0">
                              <User className="h-5 w-5 text-white/50" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <h5 className="font-bold text-sm truncate">{contract.tenants?.full_name}</h5>
                            <p className="text-[10px] text-white/60 truncate">
                              {contract.tenants?.phone || 'N/A'} · {contract.tenants?.occupation || 'Chưa khai báo'}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/10 text-xs">
                      <div>
                        <p className="text-[9px] text-white/40 uppercase tracking-wider font-semibold">Bắt đầu hợp đồng</p>
                        <p className="font-semibold mt-0.5">{formatContractDate(activeRoomContracts[0]?.start_date)}</p>
                      </div>
                      <div>
                        <p className="text-[9px] text-white/40 uppercase tracking-wider font-semibold">Kết thúc hợp đồng</p>
                        <p className="font-semibold mt-0.5">{formatContractDate(activeRoomContracts[0]?.end_date)}</p>
                      </div>
                      <div>
                        <p className="text-[9px] text-white/40 uppercase tracking-wider font-semibold">Tổng tiền đặt cọc</p>
                        <p className="font-bold font-mono text-[#70c7ff] mt-0.5">
                          {activeRoomContracts.reduce((sum, c) => sum + Number(c.deposit || 0), 0).toLocaleString('vi-VN')}đ
                        </p>
                      </div>
                    </div>
                  </div>
                  {/* Decorative blur circle */}
                  <div className="absolute -right-10 -bottom-10 w-28 h-28 bg-[#70c7ff] opacity-10 rounded-full blur-2xl"></div>
                </div>
              ) : (
                <div className="p-6 bg-emerald-50/50 border border-dashed border-emerald-200 text-[#1D3557] rounded-2xl flex flex-col justify-center items-center text-center py-12 space-y-3">
                  <div className="w-12 h-12 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-500">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <div>
                    <h5 className="font-bold text-base">Phòng đang trống</h5>
                    <p className="text-xs text-slate-500 mt-1 max-w-[200px]">Phòng này hiện tại chưa có hợp đồng thuê hoạt động nào.</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Payment History and Timeline */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Payments Table */}
            <div className="lg:col-span-2 p-6 bg-white border border-slate-200/80 rounded-2xl shadow-sm">
              <div className="flex justify-between items-center mb-6">
                <h3 className="font-bold text-lg text-slate-900">Lịch sử thanh toán</h3>
                <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Hóa đơn phòng</span>
              </div>
              
              {loadingRoomDetails ? (
                <div className="text-center py-12">
                  <Loader2 className="h-6 w-6 animate-spin mx-auto text-[#1D3557]" />
                </div>
              ) : activeRoomInvoices.length > 0 ? (
                <div 
                  ref={paymentTableRef}
                  onMouseDown={handlePaymentMouseDown}
                  onMouseLeave={handlePaymentMouseLeaveOrUp}
                  onMouseUp={handlePaymentMouseLeaveOrUp}
                  onMouseMove={handlePaymentMouseMove}
                  className="overflow-x-auto w-full -mx-4 px-4 sm:mx-0 sm:px-0 cursor-grab active:cursor-grabbing select-none"
                >
                  <table className="w-full min-w-[500px]">
                    <thead>
                      <tr className="border-b border-slate-100 text-left text-xs font-bold text-slate-400 uppercase tracking-wider">
                        <th className="pb-3 whitespace-nowrap">Kỳ thanh toán</th>
                        <th className="pb-3 whitespace-nowrap">Chỉ số điện nước</th>
                        <th className="pb-3 whitespace-nowrap">Tổng tiền</th>
                        <th className="pb-3 text-right whitespace-nowrap">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {activeRoomInvoices.map((inv) => (
                        <tr key={inv.id}>
                          <td className="py-4 font-semibold text-slate-800 whitespace-nowrap">
                            Tháng {inv.billing_month}
                          </td>
                          <td className="py-4 text-xs text-slate-500 font-medium whitespace-nowrap">
                            ⚡ {inv.electricity_curr - inv.electricity_prev} kWh | 💧 {inv.water_curr - inv.water_prev} m³
                          </td>
                          <td className="py-4 font-bold text-[#1D3557] font-mono whitespace-nowrap">
                            {Number(inv.total_amount).toLocaleString('vi-VN')}đ
                          </td>
                          <td className="py-4 text-right whitespace-nowrap">
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 whitespace-nowrap ${
                              inv.status === 'paid'
                                ? 'bg-emerald-50 text-emerald-600'
                                : 'bg-rose-50 text-rose-500'
                            }`}>
                              {inv.status === 'paid' ? 'Đã thanh toán' : 'Chưa đóng'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-12 text-slate-400 text-xs italic bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                  Chưa có lịch sử lập hóa đơn tính tiền cho phòng này.
                </div>
              )}
            </div>

            {/* Maintenance Logs */}
            <div className="p-6 bg-white border border-slate-200/80 rounded-2xl shadow-sm flex flex-col justify-between">
              <div>
                <h3 className="font-bold text-lg text-slate-900 mb-6">Chi phí phát sinh</h3>
                {loadingRoomDetails ? (
                  <div className="text-center py-6 text-slate-400 text-xs italic">Đang tải...</div>
                ) : roomExpenses.length > 0 ? (
                  <div className="space-y-6">
                    {roomExpenses.map((exp, idx) => {
                      const isLast = idx === roomExpenses.length - 1
                      return (
                        <div key={exp.id} className="flex gap-3 relative">
                          {!isLast && <div className="absolute left-[13px] top-7 bottom-[-24px] w-[1px] bg-slate-200"></div>}
                          <div className={`w-7 h-7 rounded-full border flex items-center justify-center z-10 ${
                            exp.type === 'recurring'
                              ? 'bg-sky-50 border-sky-200 text-[#4EA8DE]'
                              : 'bg-amber-50 border-amber-200 text-amber-600'
                          }`}>
                            <Wrench className="h-3.5 w-3.5" />
                          </div>
                          <div className="flex-1">
                            <p className="font-semibold text-sm text-slate-800">{exp.description}</p>
                            <p className="text-xs text-slate-400 mt-0.5">
                              {exp.type === 'recurring' ? 'Chi phí định kỳ' : 'Chi phí một lần'} — <span className="font-semibold text-slate-700 font-mono">{Number(exp.amount).toLocaleString('vi-VN')}đ</span>
                            </p>
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-1">{new Date(exp.expense_date).toLocaleDateString('vi-VN')}</p>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="text-center py-6 text-slate-400 text-xs italic bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                    Chưa có chi phí phát sinh cho phòng này.
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      ) : (
        // ================= MAIN ROOMS LIST VIEW =================
        <div className="space-y-4 md:space-y-8 animate-fadeIn">
          {/* View Header */}
          <div className="flex items-center justify-between gap-3 border-b border-[#E1E2EC] pb-4 md:pb-6">
            <div>
              <h2 className="text-xl md:text-3xl font-extrabold text-[#1D3557] tracking-tight">Quản lý Phòng</h2>
              <p className="text-xs md:text-sm text-[#49454F] mt-0.5">Danh sách chi tiết phòng trọ, trạng thái sử dụng và quản lý tiện ích</p>
            </div>
            <button
              onClick={handleOpenCreateModal}
              className="flex items-center justify-center gap-1.5 px-3 py-2 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-xs font-bold transition-all duration-200 shadow-sm shrink-0 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Thêm phòng mới</span>
              <span className="inline sm:hidden">Thêm</span>
            </button>
          </div>

          {/* Room Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6">
            <div className="bg-white p-4 md:p-5 rounded-2xl border border-[#E1E2EC] shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[9px] md:text-[10px] font-bold text-[#49454F] uppercase tracking-wider mb-1">Tổng số phòng</p>
                <h3 className="text-xl md:text-2xl font-extrabold text-[#1D3557]">{totalRoomsCount.toString().padStart(2, '0')}</h3>
                <p className="text-[8px] md:text-[10px] text-[#49454F] mt-0.5 font-semibold">Tất cả các khu</p>
              </div>
              <div className="w-9 h-9 md:w-11 md:h-11 bg-[#F3F4FD] rounded-xl flex items-center justify-center text-[#1D3557] border border-[#E1E2EC]/50 shrink-0">
                <Building className="h-4 w-4 md:h-5 md:w-5" />
              </div>
            </div>

            <div className="bg-white p-4 md:p-5 rounded-2xl border border-[#E1E2EC] shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[9px] md:text-[10px] font-bold text-[#49454F] uppercase tracking-wider mb-1">Phòng trống</p>
                <h3 className="text-xl md:text-2xl font-extrabold text-[#4EA8DE]">{emptyRoomsCount.toString().padStart(2, '0')}</h3>
                <p className="text-[8px] md:text-[10px] text-[#4EA8DE] mt-0.5 font-semibold">Sẵn sàng đón khách</p>
              </div>
              <div className="w-9 h-9 md:w-11 md:h-11 bg-sky-50 rounded-xl flex items-center justify-center text-[#4EA8DE] border border-sky-100/50 shrink-0">
                <Bed className="h-4 w-4 md:h-5 md:w-5" />
              </div>
            </div>

            <div className="bg-white p-4 md:p-5 rounded-2xl border border-[#E1E2EC] shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[9px] md:text-[10px] font-bold text-[#49454F] uppercase tracking-wider mb-1">Đang thuê</p>
                <h3 className="text-xl md:text-2xl font-extrabold text-emerald-600">{occupiedRoomsCount.toString().padStart(2, '0')}</h3>
                <p className="text-[8px] md:text-[10px] text-emerald-500 mt-0.5 font-semibold">
                  Tỷ lệ {totalRoomsCount > 0 ? Math.round((occupiedRoomsCount / totalRoomsCount) * 100) : 0}% lấp đầy
                </p>
              </div>
              <div className="w-9 h-9 md:w-11 md:h-11 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600 border border-emerald-100/50 shrink-0">
                <User className="h-4 w-4 md:h-5 md:w-5" />
              </div>
            </div>

            <div className="bg-white p-4 md:p-5 rounded-2xl border border-[#E1E2EC] shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[9px] md:text-[10px] font-bold text-[#49454F] uppercase tracking-wider mb-1">Bảo trì</p>
                <h3 className="text-xl md:text-2xl font-extrabold text-amber-500">{maintenanceRoomsCount.toString().padStart(2, '0')}</h3>
                <p className="text-[8px] md:text-[10px] text-amber-500 mt-0.5 font-semibold">Tạm ngưng hoạt động</p>
              </div>
              <div className="w-9 h-9 md:w-11 md:h-11 bg-amber-50 rounded-xl flex items-center justify-center text-amber-500 border border-amber-100/50 shrink-0">
                <Wrench className="h-4 w-4 md:h-5 md:w-5" />
              </div>
            </div>
          </div>

          {/* Filter and Search Bar */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-white p-4 rounded-[24px] border border-[#E1E2EC] shadow-sm">
            <div className="relative md:col-span-2">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[#49454F]" />
              <input
                type="text"
                placeholder="Tìm theo số phòng, tên khách thuê..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-12 pr-4 py-2 border border-[#79747E] rounded-full text-sm focus:outline-none focus:border-[#1D3557] focus:ring-1 focus:ring-[#1D3557] transition-all bg-white text-[#1C1B1F] placeholder-[#49454F]/70 shadow-sm"
              />
            </div>

            <select
              value={selectedZone}
              onChange={(e) => setSelectedZone(e.target.value)}
              className="px-4 py-2 border border-[#79747E] rounded-full text-sm focus:outline-none focus:border-[#1D3557] bg-white font-bold text-[#49454F] cursor-pointer shadow-sm"
            >
              <option value="all">Tất cả Khu vực</option>
              {zones.map(z => (
                <option key={z.id} value={z.id}>{z.name}</option>
              ))}
            </select>

            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="px-4 py-2 border border-[#79747E] rounded-full text-sm focus:outline-none focus:border-[#1D3557] bg-white font-bold text-[#49454F] cursor-pointer shadow-sm"
            >
              <option value="all">Tất cả Trạng thái</option>
              <option value="available">Phòng trống</option>
              <option value="occupied">Đang thuê</option>
              <option value="maintenance">Bảo trì</option>
            </select>
          </div>

          {/* Rooms Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {loading ? (
              <div className="col-span-4 text-center py-12 text-[#49454F] font-bold">Đang tải danh sách phòng...</div>
            ) : filteredRooms.length > 0 ? (
              filteredRooms.map((room) => (
                <div
                  key={room.id}
                  className="bg-white rounded-[28px] border border-[#E1E2EC] shadow-[0_4px_12px_rgba(0,0,0,0.01)] hover:shadow-[0_12px_28px_rgba(0,0,0,0.04)] hover:-translate-y-0.5 transition-all duration-300 flex flex-col justify-between overflow-hidden h-96 group"
                >
                  <div className="h-44 w-full relative overflow-hidden bg-[#F3F4FD] flex-shrink-0">
                    {room.image_url ? (
                      <img
                        src={room.image_url}
                        alt={room.name}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-tr from-[#1D3557] to-[#4EA8DE] flex items-center justify-center text-white/20">
                        <Building className="h-12 w-12" />
                      </div>
                    )}
                    <div className="absolute top-4 right-4">
                      <span
                        className={`inline-flex px-3.5 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider border backdrop-blur-md shadow-sm ${
                          room.status === 'occupied'
                            ? 'bg-[#1D3557] border-[#1D3557]/10 text-white'
                            : room.status === 'available'
                            ? 'bg-sky-50 border-sky-200 text-[#4EA8DE]'
                            : 'bg-rose-50 border-rose-200 text-rose-600'
                        }`}
                      >
                        {room.status === 'occupied' ? 'Đang thuê' : room.status === 'available' ? 'Còn trống' : 'Bảo trì'}
                      </span>
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-start mb-2">
                        <div>
                          <h3 className="font-extrabold text-lg text-[#1D3557]">Phòng {room.name}</h3>
                          <p className="text-[10px] text-[#49454F] font-bold uppercase tracking-wider">
                            {room.zones?.name || 'Khu trọ'}
                          </p>
                        </div>
                        <div className="flex gap-1">
                          <button
                            onClick={() => handleOpenEditModal(room)}
                            className="p-2 text-[#49454F] hover:text-[#1D3557] rounded-full hover:bg-[#F3F4FD] transition-colors"
                            title="Chỉnh sửa phòng"
                          >
                            <Edit className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteRoom(room.id, room.name)}
                            className="p-2 text-[#49454F] hover:text-rose-600 rounded-full hover:bg-rose-50 transition-colors"
                            title="Xóa phòng"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 text-[#49454F] text-xs mt-3 font-semibold">
                        <div className="flex items-center gap-1.5">
                          <Layers className="h-4 w-4 text-[#49454F]/70" />
                          <span>{room.area} m²</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <User className="h-4 w-4 text-[#49454F]/70" />
                          <span>{room.status === 'occupied' ? 'Đang thuê' : room.status === 'maintenance' ? 'Bảo trì' : 'Trống'}</span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#E1E2EC] flex items-center justify-between mt-4">
                      <div>
                        <p className="text-[10px] text-[#49454F] uppercase font-bold tracking-wider">Giá thuê</p>
                        <p className="text-base font-extrabold text-[#1D3557] font-mono">
                          {Number(room.rent_price || 0).toLocaleString('vi-VN')}đ
                        </p>
                      </div>
                      <button
                        onClick={() => setSelectedRoomId(room.id)}
                        className="bg-[#F3F4FD] hover:bg-[#1D3557] hover:text-white transition-all text-[#1D3557] font-bold text-xs px-4 py-2 rounded-full border border-[#E1E2EC]"
                      >
                        Chi tiết
                      </button>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="col-span-4 text-center py-12 text-[#49454F] bg-[#F3F4FD]/50 rounded-[28px] border border-dashed border-[#E1E2EC]">
                Không tìm thấy phòng nào phù hợp với bộ lọc.
              </div>
            )}
          </div>

          <div className="mt-8 flex justify-center">
            <button className="flex items-center gap-2 text-[#49454F] hover:text-[#1D3557] font-bold text-sm transition-colors py-3 px-6 border border-[#E1E2EC] rounded-full bg-white shadow-sm hover:bg-[#F3F4FD]">
              Xem thêm phòng
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Form Dialog Modal */}
      <RoomFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={async () => {
          await loadRoomsData()
          window.dispatchEvent(new Event('refresh-active-view'))
          setConfirmModal({
            isOpen: true,
            title: modalMode === 'create' ? 'Thêm thành công' : 'Cập nhật thành công',
            message: modalMode === 'create'
              ? 'Đã thêm phòng trọ mới vào hệ thống thành công.'
              : 'Đã cập nhật thông tin phòng trọ thành công.',
            showCancel: false,
            type: 'success',
            onConfirm: () => {}
          })
        }}
        mode={modalMode}
        editingRoomId={editingRoomId}
      />
      {/* Custom Confirmation Modal */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-[#1C1B1F]/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-backdrop-in">
          <div className="bg-white rounded-[28px] w-full max-w-sm shadow-2xl border border-[#E1E2EC] p-6 space-y-4 animate-content-in text-center">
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
              {confirmModal.showCancel !== false && (
                <button
                  type="button"
                  onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                  className="px-5 py-2.5 border border-[#79747E] rounded-full text-[#49454F] hover:bg-[#F3F4FD] text-sm font-bold transition-colors"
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
                className={`px-6 py-2.5 text-white rounded-full text-sm font-bold transition-all shadow-md ${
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
