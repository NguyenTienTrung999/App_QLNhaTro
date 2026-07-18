import React, { useState, useEffect } from 'react'
import { X, Loader2, Upload, ImageIcon } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'

interface Zone {
  id: string
  name: string
}

interface RoomFormModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  mode?: 'create' | 'edit'
  editingRoomId?: string | null
}

const AVAILABLE_UTILITIES = [
  'Điều hòa',
  'Bình nóng lạnh',
  'Tủ quần áo',
  'Giường đệm',
  'Kệ bếp',
  'Ban công',
  'Tủ lạnh',
  'Máy giặt'
]

export const RoomFormModal: React.FC<RoomFormModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  mode = 'create',
  editingRoomId = null
}) => {
  const [zones, setZones] = useState<Zone[]>([])
  const [roomName, setRoomName] = useState('')
  const [roomZoneId, setRoomZoneId] = useState('')
  const [roomRentPrice, setRoomRentPrice] = useState(2500000)
  const [roomArea, setRoomArea] = useState(20)
  const [roomStatus, setRoomStatus] = useState('available')
  const [roomUtilities, setRoomUtilities] = useState<string[]>([])
  const [roomImageUrl, setRoomImageUrl] = useState('')
  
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
    async function loadZones() {
      try {
        const { data } = await supabase.from('zones').select('id, name')
        if (data) {
          setZones(data)
          if (data.length > 0 && !roomZoneId) {
            setRoomZoneId(data[0].id)
          }
        }
      } catch (err) {
        console.error('Error loading zones in RoomModal:', err)
      }
    }
    loadZones()
  }, [])

  useEffect(() => {
    if (isOpen) {
      if (mode === 'edit' && editingRoomId) {
        loadRoomData(editingRoomId)
      } else {
        setRoomName('')
        if (zones.length > 0) {
          setRoomZoneId(zones[0].id)
        }
        setRoomRentPrice(2500000)
        setRoomArea(20)
        setRoomStatus('available')
        setRoomUtilities([])
        setRoomImageUrl('')
        setFormError('')
      }
    }
  }, [isOpen, mode, editingRoomId])

  async function loadRoomData(id: string) {
    try {
      const { data, error } = await supabase.from('rooms').select('*').eq('id', id).single()
      if (error) throw error
      if (data) {
        setRoomName(data.name || '')
        setRoomZoneId(data.zone_id || '')
        setRoomRentPrice(data.rent_price || 0)
        setRoomArea(data.area || 0)
        setRoomStatus(data.status || 'available')
        setRoomUtilities(data.utilities || [])
        setRoomImageUrl(data.image_url || '')
      }
    } catch (err: any) {
      setFormError(err.message || 'Lỗi khi tải dữ liệu phòng')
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
        setRoomImageUrl(reader.result)
      }
    }
    reader.onerror = () => {
      setFormError('Lỗi đọc file ảnh.')
    }
    reader.readAsDataURL(file)
  }

  const handleToggleUtility = (utility: string) => {
    if (roomUtilities.includes(utility)) {
      setRoomUtilities(roomUtilities.filter(u => u !== utility))
    } else {
      setRoomUtilities([...roomUtilities, utility])
    }
  }

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!roomName.trim()) {
      setFormError('Vui lòng nhập số phòng!')
      return
    }
    if (!roomZoneId) {
      setFormError('Vui lòng chọn khu vực!')
      return
    }

    setSubmitting(true)
    setFormError('')

    try {
      let query = supabase
        .from('rooms')
        .select('id')
        .eq('zone_id', roomZoneId)
        .eq('name', roomName.trim())
      
      if (mode === 'edit' && editingRoomId) {
        query = query.neq('id', editingRoomId)
      }
      
      const { data: duplicateData, error: duplicateError } = await query
      if (duplicateError) throw duplicateError
      if (duplicateData && duplicateData.length > 0) {
        setFormError('Tên phòng này đã tồn tại trong khu vực được chọn! Vui lòng chọn tên khác.')
        setSubmitting(false)
        return
      }

      const roomPayload = {
        name: roomName,
        zone_id: roomZoneId,
        rent_price: Number(roomRentPrice),
        area: Number(roomArea),
        status: roomStatus,
        utilities: roomUtilities,
        image_url: roomImageUrl || null
      }

      if (mode === 'create') {
        const { error } = await supabase.from('rooms').insert(roomPayload)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('rooms')
          .update(roomPayload)
          .eq('id', editingRoomId)
        if (error) throw error
      }

      onSuccess()
      onClose()
      window.dispatchEvent(new CustomEvent('app-notification', {
        detail: {
          type: 'mutation',
          title: mode === 'create' ? 'Thêm phòng thành công' : 'Cập nhật phòng thành công',
          message: `Phòng ${roomName} đã được ${mode === 'create' ? 'thêm' : 'cập nhật'} thành công.`,
          mutationInfo: mode === 'create'
            ? { table: 'rooms', action: 'insert', newData: roomPayload }
            : { table: 'rooms', action: 'update', recordId: editingRoomId, oldData: { name: roomName } }
        }
      }))
    } catch (err: any) {
      setFormError(err.message || 'Lỗi khi lưu phòng')
    } finally {
      setSubmitting(false)
    }
  }

  if (!shouldRender) return null

  return (
    <div className={`fixed inset-0 bg-[#1C1B1F]/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-all duration-150 ${isClosing ? 'opacity-0' : 'animate-backdrop-in'}`}>
      <div className={`bg-white rounded-[28px] w-full max-w-lg shadow-[0_24px_48px_rgba(0,0,0,0.15)] border border-[#E1E2EC] overflow-hidden transition-all duration-150 ${isClosing ? 'scale-95 opacity-0' : 'animate-content-in'}`}>
        <div className="bg-[#1D3557] px-6 py-4 flex items-center justify-between text-white">
          <h3 className="font-extrabold text-lg">{mode === 'create' ? 'Thêm phòng trọ mới' : 'Chỉnh sửa phòng trọ'}</h3>
          <button type="button" onClick={onClose} className="p-2 text-white/80 hover:text-white rounded-full hover:bg-white/10 transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSaveRoom} className="flex flex-col max-h-[80vh] overflow-hidden">
          <div className="p-6 space-y-4 overflow-y-auto flex-1">
            {formError && (
              <div className="p-3 bg-rose-50 text-rose-800 text-xs font-bold rounded-[12px] border border-rose-100 text-center">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#49454F] uppercase tracking-wider">Tên/Số phòng</label>
                <input
                  type="text"
                  required
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder="P.101"
                  className="w-full px-4 py-2 border border-[#79747E] rounded-full text-sm focus:outline-none focus:border-[#1D3557] focus:ring-1 focus:ring-[#1D3557] transition-all bg-white text-[#1C1B1F]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#49454F] uppercase tracking-wider">Khu vực</label>
                <select
                  value={roomZoneId}
                  onChange={(e) => setRoomZoneId(e.target.value)}
                  className="w-full px-4 py-2 border border-[#79747E] rounded-full text-sm focus:outline-none focus:border-[#1D3557] bg-white text-[#49454F] font-semibold"
                >
                  {zones.map(z => (
                    <option key={z.id} value={z.id}>{z.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#49454F] uppercase tracking-wider">Giá thuê (đ/tháng)</label>
                <input
                  type="number"
                  required
                  value={roomRentPrice}
                  onChange={(e) => setRoomRentPrice(Number(e.target.value))}
                  min={0}
                  className="w-full px-4 py-2 border border-[#79747E] rounded-full text-sm focus:outline-none focus:border-[#1D3557] focus:ring-1 focus:ring-[#1D3557] transition-all bg-white text-[#1C1B1F] font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#49454F] uppercase tracking-wider">Diện tích (m²)</label>
                <input
                  type="number"
                  required
                  value={roomArea}
                  onChange={(e) => setRoomArea(Number(e.target.value))}
                  min={0}
                  className="w-full px-4 py-2 border border-[#79747E] rounded-full text-sm focus:outline-none focus:border-[#1D3557] focus:ring-1 focus:ring-[#1D3557] transition-all bg-white text-[#1C1B1F] font-mono"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-[#49454F] uppercase tracking-wider">Hình ảnh phòng</label>
              <div className="h-28 w-full rounded-[16px] overflow-hidden border border-[#E1E2EC] bg-[#F3F4FD] relative flex items-center justify-center">
                {roomImageUrl ? (
                  <>
                    <img src={roomImageUrl} alt="Preview" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setRoomImageUrl('')}
                      className="absolute top-2 right-2 p-1.5 bg-rose-600/90 text-white rounded-full hover:bg-rose-600 transition-colors shadow-sm"
                      title="Xóa ảnh"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </>
                ) : (
                  <div className="text-center text-[#49454F] text-xs flex flex-col items-center gap-1 font-semibold">
                    <ImageIcon className="h-6 w-6 text-[#49454F]/70" />
                    Chưa chọn ảnh phòng
                  </div>
                )}
              </div>

              <div className="relative">
                <input
                  type="file"
                  id="room-file-upload-modal"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <label
                  htmlFor="room-file-upload-modal"
                  className="w-full py-2.5 border border-[#79747E] rounded-full text-xs font-bold text-[#49454F] hover:bg-[#F3F4FD] transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <Upload className="h-4 w-4 text-[#49454F]/80" />
                  Tải ảnh lên từ máy tính (Dưới 1MB)
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#49454F] uppercase tracking-wider">Trạng thái phòng</label>
              <div className="grid grid-cols-3 gap-2">
                {['available', 'occupied', 'maintenance'].map(status => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setRoomStatus(status)}
                    className="py-2 px-1 text-xs font-bold rounded-full border text-center transition-all bg-white border-[#79747E] text-[#49454F] hover:bg-[#F3F4FD] focus:outline-none"
                    style={{
                      backgroundColor: roomStatus === status ? '#1D3557' : '',
                      color: roomStatus === status ? '#ffffff' : '',
                      borderColor: roomStatus === status ? '#1D3557' : ''
                    }}
                  >
                    {status === 'available' ? 'Phòng trống' : status === 'occupied' ? 'Đang thuê' : 'Bảo trì'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-[#49454F] uppercase tracking-wider">Tiện ích kèm theo</label>
              <div className="grid grid-cols-3 gap-2 border border-[#E1E2EC] p-3 rounded-[20px] bg-[#F3F4FD]/40">
                {AVAILABLE_UTILITIES.map(util => {
                  const isChecked = roomUtilities.includes(util)
                  return (
                    <button
                      key={util}
                      type="button"
                      onClick={() => handleToggleUtility(util)}
                      className={`py-1.5 px-1 text-[10px] md:text-[11px] font-bold rounded-full border text-center transition-all ${
                        isChecked
                          ? 'bg-[#1D3557]/15 border-[#1D3557] text-[#1D3557]'
                          : 'bg-white border-[#79747E] text-[#49454F]'
                      }`}
                    >
                      {util}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 p-6 border-t border-[#E1E2EC] bg-slate-50 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 border border-[#79747E] rounded-full text-[#49454F] hover:bg-[#F3F4FD] text-sm font-bold transition-colors"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-full text-sm font-bold transition-all flex items-center gap-1.5 disabled:bg-slate-200"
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
