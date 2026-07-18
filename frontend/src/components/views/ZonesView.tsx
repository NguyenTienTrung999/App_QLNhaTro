import React, { useEffect, useState } from 'react'
import { Plus, Building, Settings, Trash2, ArrowLeft, ArrowRight, ChevronRight, Bed, DollarSign, Wrench, User, AlertCircle, Check } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { ZoneFormModal } from '../modals/ZoneFormModal'

interface Zone {
  id: string
  name: string
  description: string
  image_url?: string
  status: string
  address?: string
  manager_phone?: string
  rooms_count?: number
  occupancy?: number
  contracts_count?: number
  revenue?: string
}

interface Room {
  id: string
  name: string
  status: string
  rent_price: number
  area: number
  utilities: string[]
  tenant_name?: string
}

export const ZonesView: React.FC = () => {
  const [zones, setZones] = useState<Zone[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null)
  const [detailRooms, setDetailRooms] = useState<Room[]>([])
  const [loadingDetailRooms, setLoadingDetailRooms] = useState(false)
  const [debugInfo, setDebugInfo] = useState<string | null>(null)

  // Modal & Form States
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create')
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null)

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

  async function loadZones() {
    setLoading(true)
    setDebugInfo(null)
    try {
      const sessionStr = localStorage.getItem('ql_nhatro_session') || '{}'
      let sessionInfo = 'Không có session'
      try {
        const s = JSON.parse(sessionStr)
        const jwt = s.access_token || ''
        const isMocked = jwt.startsWith('mocked-')
        const uid = s.user?.id || ''
        const role = s.user?.user_metadata?.role || ''
        sessionInfo = `JWT: ${isMocked ? 'MOCKED' : 'REAL'}, role: ${role}, uid: ${uid.substring(0, 8)}...`
      } catch {}

      const { data: zonesData, error: zonesError } = await supabase.from('zones').select('*')
      if (zonesError) {
        setDebugInfo(`${sessionInfo}\nLỖI: ${zonesError.message}`)
        setZones([])
        return
      }
      if (!zonesData || zonesData.length === 0) {
        setDebugInfo(`${sessionInfo}\nKhông có dữ liệu (zonesData is empty or null)`)
        setZones([])
        return
      }
        const loadedZones = await Promise.all(
          zonesData.map(async (zone) => {
            // Count rooms in this zone
            const { count: roomsCount } = await supabase
              .from('rooms')
              .select('*', { count: 'exact', head: true })
              .eq('zone_id', zone.id)

            const { count: occupiedCount } = await supabase
              .from('rooms')
              .select('*', { count: 'exact', head: true })
              .eq('zone_id', zone.id)
              .eq('status', 'occupied')

            const { count: contractsCount } = await supabase
              .from('contracts')
              .select('*, rooms!inner(zone_id)', { count: 'exact', head: true })
              .eq('rooms.zone_id', zone.id)
              .eq('status', 'active')

            const { data: occupiedRooms } = await supabase
              .from('rooms')
              .select('rent_price')
              .eq('zone_id', zone.id)
              .eq('status', 'occupied')

            const revenueVal = occupiedRooms
              ? occupiedRooms.reduce((sum, r) => sum + Number(r.rent_price || 0), 0)
              : 0

            const occupancy = roomsCount ? Math.round((occupiedCount || 0) / roomsCount * 100) : 0
            
            return {
              ...zone,
              rooms_count: roomsCount || 0,
              occupancy: occupancy || 0,
              contracts_count: contractsCount || 0,
              revenue: `${revenueVal.toLocaleString('vi-VN')}đ`
            }
          })
        )
        setZones(loadedZones)
    } catch (error) {
      console.error('Error loading zones:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadZones()
    window.addEventListener('refresh-active-view', loadZones)
    return () => window.removeEventListener('refresh-active-view', loadZones)
  }, [])

  async function loadDetailRoomsData(zoneId: string) {
    setLoadingDetailRooms(true)
    try {
      const { data: roomsData } = await supabase
        .from('rooms')
        .select('*')
        .eq('zone_id', zoneId)

      if (roomsData && roomsData.length > 0) {
        const roomIds = roomsData.map(r => r.id)
        const { data: contracts } = await supabase
          .from('contracts')
          .select('room_id, tenants!inner(id, full_name)')
          .in('room_id', roomIds)
          .eq('status', 'active')

        const tenantByRoom: Record<string, { id: string; full_name: string }> = {}
        if (contracts) {
          for (const c of contracts) {
            tenantByRoom[c.room_id] = c.tenants as any
          }
        }

        const loadedRooms = roomsData.map((room: any) => {
          const tenantInfo = tenantByRoom[room.id]
          const isOccupied = !!tenantInfo
          return {
            ...room,
            status: isOccupied ? 'occupied' : room.status === 'occupied' ? 'available' : room.status,
            tenant_name: tenantInfo?.full_name || ''
          }
        })
        setDetailRooms(loadedRooms as any)
      } else {
        setDetailRooms([])
      }
    } catch (err) {
      console.error('Error loading detail rooms:', err)
      setDetailRooms([])
    } finally {
      setLoadingDetailRooms(false)
    }
  }

  useEffect(() => {
    if (selectedZoneId) {
      loadDetailRoomsData(selectedZoneId)
    }
  }, [selectedZoneId])

  const handleOpenCreateModal = () => {
    setModalMode('create')
    setEditingZoneId(null)
    setIsModalOpen(true)
  }

  const handleOpenEditModal = (zone: Zone) => {
    setModalMode('edit')
    setEditingZoneId(zone.id)
    setIsModalOpen(true)
  }

  const handleDeleteZone = async (zoneId: string, name: string) => {
    const zone = zones.find(z => z.id === zoneId)
    if (zone && (zone.rooms_count || 0) > 0) {
      setConfirmModal({
        isOpen: true,
        title: 'Không thể xóa khu vực',
        message: `Khu vực "${name}" hiện đang có ${zone.rooms_count} phòng trực thuộc. Vui lòng xóa hoặc di chuyển các phòng trước khi xóa khu vực này.`,
        showCancel: false,
        type: 'error',
        onConfirm: () => {}
      })
      return
    }

    setConfirmModal({
      isOpen: true,
      title: 'Xác nhận xóa khu vực',
      message: `Bạn có chắc chắn muốn xóa khu vực "${name}" không? Hành động này không thể hoàn tác.`,
      showCancel: true,
      type: 'warning',
      onConfirm: async () => {
        try {
          const { error } = await supabase.from('zones').delete().eq('id', zoneId)
          if (error) {
            setConfirmModal({
              isOpen: true,
              title: 'Không thể xóa',
              message: `Không thể xóa khu vực này.\nChi tiết: ${error.message || 'Có thể vẫn còn phòng trực thuộc khu vực.'}`,
              showCancel: false,
              type: 'error',
              onConfirm: () => {}
            })
            console.error(error)
          } else {
            await loadZones()
            window.dispatchEvent(new Event('refresh-active-view'))
            setConfirmModal({
              isOpen: true,
              title: 'Xóa thành công',
              message: `Đã xóa khu vực "${name}" thành công.`,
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

  // Calculate overall metrics for main header
  const totalRooms = zones.reduce((sum, z) => sum + (z.rooms_count || 0), 0)
  const totalOccupied = zones.reduce((sum, z) => sum + Math.round((z.rooms_count || 0) * (z.occupancy || 0) / 100), 0)
  const emptyRooms = totalRooms - totalOccupied
  const overallOccupancy = totalRooms > 0 ? Math.round((totalOccupied / totalRooms) * 100) : 0
  const totalRevenue = zones.reduce((sum, z) => {
    const val = parseInt(z.revenue?.replace(/\./g, '').replace('đ', '') || '0')
    return sum + val
  }, 0)

  // Find currently selected zone for detail view
  const currentZone = zones.find(z => z.id === selectedZoneId)

  // Calculate detail zone metrics dynamically
  const detailTotalRooms = detailRooms.length
  const detailRentedCount = detailRooms.filter(r => r.status === 'occupied').length
  const detailEmptyCount = detailRooms.filter(r => r.status === 'available').length
  const detailOccupancy = detailTotalRooms > 0 ? Math.round((detailRentedCount / detailTotalRooms) * 100) : 0
  const detailExpectedRev = detailRooms.filter(r => r.status === 'occupied').reduce((sum, r) => sum + Number(r.rent_price || 0), 0)
  const detailCollectedRev = Math.round(detailExpectedRev * 0.94)
  const detailRemainingRev = detailExpectedRev - detailCollectedRev
  const detailOpCosts = Math.round(detailExpectedRev * 0.28)
  const detailUtilityCosts = Math.round(detailOpCosts * 0.89)
  const detailMaintCosts = detailOpCosts - detailUtilityCosts

  return (
    <div className="space-y-8">
      {selectedZoneId && currentZone ? (
        // ================= ZONE DETAILS VIEW =================
        <div className="space-y-8 animate-fadeIn">
          {/* Breadcrumbs & Title */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                <button onClick={() => setSelectedZoneId(null)} className="hover:text-[#1D3557] transition-colors">Dashboard</button>
                <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                <button onClick={() => setSelectedZoneId(null)} className="hover:text-[#1D3557] transition-colors">Quản lý Khu vực</button>
                <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                <span className="text-[#1D3557]">{currentZone.name}</span>
              </div>
              <div className="flex items-center flex-wrap gap-2 md:gap-3">
                <button 
                  onClick={() => setSelectedZoneId(null)}
                  className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-900 transition-colors shrink-0"
                  title="Quay lại"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <h2 className="text-xl md:text-3xl font-extrabold text-[#1D3557] tracking-tight">
                  Chi tiết Khu vực: {currentZone.name}
                </h2>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider shrink-0 whitespace-nowrap ${
                  currentZone.status === 'active' ? 'bg-emerald-50 text-emerald-600 border border-emerald-200/55' : 'bg-amber-50 text-amber-600 border border-amber-200/55'
                }`}>
                  {currentZone.status === 'active' ? 'Đang hoạt động' : 'Bảo trì'}
                </span>
              </div>
              <div className="mt-2 text-sm text-slate-500 flex flex-col sm:flex-row gap-x-6 gap-y-1">
                {currentZone.address && (
                  <span><strong>Địa chỉ:</strong> {currentZone.address}</span>
                )}
                {currentZone.manager_phone && (
                  <span><strong>SĐT quản lý:</strong> {currentZone.manager_phone}</span>
                )}
              </div>
            </div>
          </div>

          {/* Detailed Overview Cards */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-[0_8px_30px_rgba(0,0,0,0.02)] flex flex-col justify-between">
              <div className="flex items-center justify-between mb-4">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Tình trạng phòng</p>
                <Bed className="h-5 w-5 text-[#4EA8DE]" />
              </div>
              <div className="mb-4">
                <h3 className="text-2xl font-bold text-slate-900">{detailTotalRooms} phòng</h3>
                <p className="text-xs text-slate-400">Tổng số quy mô khu vực</p>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-slate-400">Phòng trống</span>
                  <span className="font-bold text-[#4EA8DE]">{detailEmptyCount}</span>
                </div>
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-slate-400">Đang thuê</span>
                  <span className="font-bold text-[#1D3557]">{detailRentedCount}</span>
                </div>
                <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden mt-3">
                  <div className="bg-[#4EA8DE] h-full transition-all duration-500" style={{ width: `${detailOccupancy}%` }}></div>
                </div>
                <p className="text-[10px] text-right text-slate-400 font-semibold uppercase tracking-wider mt-1">{detailOccupancy}% occupancy</p>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-[0_8px_30px_rgba(0,0,0,0.02)] flex flex-col justify-between">
              <div className="flex items-center justify-between mb-4">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Tài chính tháng này</p>
                <DollarSign className="h-5 w-5 text-emerald-500" />
              </div>
              <div className="mb-4">
                <h3 className="text-2xl font-bold text-slate-900 font-mono">{detailExpectedRev.toLocaleString('vi-VN')}đ</h3>
                <p className="text-xs text-slate-400">Doanh thu dự kiến</p>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-slate-400">Đã thu</span>
                  <span className="font-bold text-emerald-600 font-mono">{detailCollectedRev.toLocaleString('vi-VN')}đ</span>
                </div>
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-slate-400">Còn lại</span>
                  <span className="font-bold text-rose-500 font-mono">{detailRemainingRev.toLocaleString('vi-VN')}đ</span>
                </div>
                <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden mt-3">
                  <div className="bg-emerald-500 h-full transition-all duration-500" style={{ width: `${detailExpectedRev > 0 ? 94 : 0}%` }}></div>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-[0_8px_30px_rgba(0,0,0,0.02)] flex flex-col justify-between">
              <div className="flex items-center justify-between mb-4">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Chi phí vận hành</p>
                <Wrench className="h-5 w-5 text-amber-500" />
              </div>
              <div className="mb-4">
                <h3 className="text-2xl font-bold text-slate-900 font-mono">{detailOpCosts.toLocaleString('vi-VN')}đ</h3>
                <p className="text-xs text-slate-400">Tổng chi ước tính trong tháng</p>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-slate-400">Điện nước</span>
                  <span className="font-bold text-slate-800 font-mono">{detailUtilityCosts.toLocaleString('vi-VN')}đ</span>
                </div>
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-slate-400">Bảo trì dịch vụ</span>
                  <span className="font-bold text-slate-800 font-mono">{detailMaintCosts.toLocaleString('vi-VN')}đ</span>
                </div>
                <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden mt-3">
                  <div className="bg-amber-500 h-full transition-all duration-500" style={{ width: '80%' }}></div>
                </div>
              </div>
            </div>
          </section>

          {/* Rooms Grid inside Zone Details */}
          <section className="space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Danh sách phòng ({detailRooms.length})</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {loadingDetailRooms ? (
                <div className="col-span-5 text-center py-12 text-slate-400">Đang tải danh sách phòng trong khu...</div>
              ) : detailRooms.length > 0 ? (
                detailRooms.map((room) => {
                  const nameStr = room.name || ''
                  const floorNum = nameStr.includes('.') ? nameStr.split('.')[0].replace('P', '')[0] : (nameStr[0] || '1')
                  return (
                    <div 
                      key={room.id}
                      className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-[0_5px_15px_rgba(0,0,0,0.01)] hover:border-[#4EA8DE] transition-all duration-200 group cursor-pointer flex flex-col justify-between h-44"
                    >
                      <div>
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <h4 className="text-lg font-bold text-slate-900">P.{room.name}</h4>
                            <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Tầng {floorNum}</p>
                          </div>
                          <span className={`px-2 py-0.5 text-[9px] uppercase font-bold rounded-md ${
                            room.status === 'occupied' 
                              ? 'bg-[#1D3557]/10 text-[#1D3557]' 
                              : room.status === 'available'
                              ? 'bg-sky-50 text-[#4EA8DE]'
                              : 'bg-amber-50 text-amber-600'
                          }`}>
                            {room.status === 'occupied' ? 'Đang thuê' : room.status === 'available' ? 'Trống' : 'Bảo trì'}
                          </span>
                        </div>
                        <div className="space-y-1 my-2">
                          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                            <User className="h-3.5 w-3.5 text-slate-400" />
                            {room.status === 'occupied' ? (
                              <span className="truncate text-slate-700">{room.tenant_name || 'Chưa gán khách'}</span>
                            ) : (
                              <span className="italic text-slate-400">Chưa có khách</span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                            <DollarSign className="h-3.5 w-3.5 text-slate-400" />
                            <span className="font-semibold text-slate-800 font-mono">{Number(room.rent_price || 0).toLocaleString('vi-VN')}đ/tháng</span>
                          </div>
                        </div>
                      </div>
                      <div className="pt-2 border-t border-slate-100 flex justify-between items-center text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                        <span>Hợp đồng: 12 tháng</span>
                        <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-[#4EA8DE] transition-colors" />
                      </div>
                    </div>
                  )
                })
              ) : (
                <div className="col-span-5 text-center py-12 text-slate-400 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
                  Chưa có phòng nào được tạo trực thuộc khu vực này.
                </div>
              )}
            </div>
          </section>
        </div>
      ) : (
        // ================= MAIN ZONES LIST VIEW =================
        <div className="space-y-4 md:space-y-8 animate-fadeIn">
          {/* View Header */}
          <div className="flex items-center justify-between gap-3 border-b border-[#E1E2EC] pb-4 md:pb-6">
            <div>
              <h2 className="text-xl md:text-3xl font-extrabold text-[#1D3557] tracking-tight">Quản lý Khu vực</h2>
              <p className="text-xs md:text-sm text-slate-500 mt-0.5">Quản lý cơ sở, phòng trọ và tỷ lệ lấp đầy theo từng khu vực</p>
            </div>
            <button
              onClick={handleOpenCreateModal}
              className="flex items-center justify-center gap-1.5 px-3 py-2 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-xs font-bold transition-all duration-200 shadow-sm shrink-0 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Thêm khu vực mới</span>
              <span className="inline sm:hidden">Thêm</span>
            </button>
          </div>

          {/* Stats Summary Row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-6">
            <div className="bg-white p-4 md:p-5 rounded-2xl border border-slate-200/80 shadow-[0_10px_30px_rgba(0,0,0,0.01)]">
              <p className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Tổng số khu vực</p>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl md:text-3xl font-extrabold text-[#1D3557]">{zones.length.toString().padStart(2, '0')}</span>
                <span className="text-[10px] md:text-xs text-[#4EA8DE] font-semibold">Hoạt động</span>
              </div>
            </div>
            <div className="bg-white p-4 md:p-5 rounded-2xl border border-slate-200/80 shadow-[0_10px_30px_rgba(0,0,0,0.01)]">
              <p className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Tỷ lệ lấp đầy</p>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl md:text-3xl font-extrabold text-[#1D3557]">{overallOccupancy}%</span>
                <span className="text-[10px] md:text-xs text-emerald-600 font-semibold">↑ 2.4%</span>
              </div>
            </div>
            <div className="bg-white p-4 md:p-5 rounded-2xl border border-slate-200/80 shadow-[0_10px_30px_rgba(0,0,0,0.01)]">
              <p className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Phòng trống</p>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl md:text-3xl font-extrabold text-[#1D3557]">{emptyRooms.toString().padStart(2, '0')}</span>
                <span className="text-[10px] md:text-xs text-slate-400 font-semibold">Sẵn sàng</span>
              </div>
            </div>
            <div className="bg-white p-4 md:p-5 rounded-2xl border border-slate-200/80 shadow-[0_10px_30px_rgba(0,0,0,0.01)] border-l-4 border-[#4EA8DE]">
              <p className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Doanh thu tháng</p>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xl md:text-2xl font-extrabold text-[#1D3557] font-mono">{(totalRevenue / 1000000).toFixed(1)}M</span>
                <span className="text-[10px] md:text-xs text-slate-400 font-semibold">VNĐ</span>
              </div>
            </div>
          </div>

          {/* Zones Bento Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {loading ? (
              <div className="col-span-4 text-center py-12 text-slate-400">Đang tải thông tin khu vực...</div>
            ) : zones.length > 0 ? (
              zones.map((zone) => (
                <div
                  key={zone.id}
                  className="bg-white rounded-3xl border border-slate-200/80 shadow-[0_10px_30px_rgba(0,0,0,0.02)] hover:shadow-[0_15px_45px_rgba(0,0,0,0.04)] transition-all duration-300 flex flex-col justify-between overflow-hidden h-[460px] group"
                >
                  <div className="h-44 w-full relative overflow-hidden bg-slate-100 flex-shrink-0">
                    {zone.image_url ? (
                      <img
                        src={zone.image_url}
                        alt={zone.name}
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-tr from-[#1D3557] to-[#4EA8DE] flex items-center justify-center text-white/20">
                        <Building className="h-12 w-12" />
                      </div>
                    )}
                    <div className="absolute top-4 right-4">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold backdrop-blur-md shadow-sm border border-white/20 ${
                          zone.status === 'active'
                            ? 'bg-emerald-500/90 text-white'
                            : 'bg-amber-500/90 text-white'
                        }`}
                      >
                        {zone.status === 'active' ? 'Đang vận hành' : 'Bảo trì'}
                      </span>
                    </div>
                  </div>

                  <div className="p-6 flex-grow flex flex-col justify-between">
                    <div>
                      <h3 className="text-xl font-extrabold text-slate-900 group-hover:text-[#1D3557] transition-colors mb-1">
                        {zone.name}
                      </h3>
                      <p className="text-xs text-slate-400 line-clamp-1">{zone.description || 'Không có mô tả chi tiết'}</p>
                      <div className="mt-2 space-y-1 text-slate-500 text-[11px] font-medium">
                        {zone.address ? (
                          <div className="truncate">📍 {zone.address}</div>
                        ) : (
                          <div className="text-slate-300 italic">Chưa cập nhật địa chỉ</div>
                        )}
                        {zone.manager_phone && (
                          <div>📞 {zone.manager_phone}</div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-y-4 border-b border-slate-100 pb-4 mb-4 mt-4 text-xs">
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Số lượng</p>
                        <p className="text-slate-800 font-extrabold text-sm">{zone.rooms_count} phòng</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Lấp đầy</p>
                        <p className="text-emerald-600 font-extrabold text-sm">{zone.occupancy}%</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Hợp đồng</p>
                        <p className="text-slate-800 font-extrabold text-sm">{zone.contracts_count}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Doanh thu</p>
                        <p className="text-slate-800 font-extrabold text-sm font-mono">{zone.revenue}</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1 mt-auto">
                      <button
                        onClick={() => setSelectedZoneId(zone.id)}
                        className="text-[#1D3557] hover:underline font-bold transition-all flex items-center gap-1"
                      >
                        Xem chi tiết
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      <div className="flex gap-3">
                        <button
                          onClick={() => handleOpenEditModal(zone)}
                          className="text-slate-400 hover:text-[#1D3557] font-semibold transition-colors flex items-center gap-1"
                          title="Chỉnh sửa khu vực"
                        >
                          <Settings className="h-3.5 w-3.5" />
                          Sửa
                        </button>
                        <button
                          onClick={() => handleDeleteZone(zone.id, zone.name)}
                          className="text-slate-400 hover:text-rose-600 font-semibold transition-colors flex items-center gap-1"
                          title="Xóa khu vực"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xóa
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            ) : debugInfo ? (
              <div className="col-span-4 text-center p-6 bg-amber-50 border border-amber-200 rounded-3xl">
                <pre className="text-xs text-amber-800 whitespace-pre-wrap text-left">{debugInfo}</pre>
              </div>
            ) : (
              <div className="col-span-4 text-center py-12 text-slate-400 bg-slate-50/50 rounded-3xl border border-dashed border-slate-200">
                Không tìm thấy khu vực nào. Vui lòng thêm khu vực mới.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Zone Form Dialog Modal */}
      <ZoneFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={async () => {
          await loadZones()
          window.dispatchEvent(new Event('refresh-active-view'))
          setConfirmModal({
            isOpen: true,
            title: modalMode === 'create' ? 'Thêm thành công' : 'Cập nhật thành công',
            message: modalMode === 'create'
              ? 'Đã thêm khu vực mới vào hệ thống thành công.'
              : 'Đã cập nhật thông tin khu vực thành công.',
            showCancel: false,
            type: 'success',
            onConfirm: () => {}
          })
        }}
        mode={modalMode}
        editingZoneId={editingZoneId}
      />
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
