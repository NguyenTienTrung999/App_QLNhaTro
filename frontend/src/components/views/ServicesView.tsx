import React, { useEffect, useState } from 'react'
import { Plus, Zap, Droplet, Wifi, Trash2, Shield, Car, Wrench, Edit2, Loader2, X, CheckCircle2, AlertCircle } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'

interface Service {
  id: string
  name: string
  price: number
  unit: string
  icon: string
  status: string
  description: string
  created_at?: string
}

export const ServicesView: React.FC = () => {
  const [services, setServices] = useState<Service[]>([])
  const [loading, setLoading] = useState(true)

  // Edit modal state
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingService, setEditingService] = useState<Service | null>(null)
  const [serviceName, setServiceName] = useState('')
  const [servicePrice, setServicePrice] = useState(0)
  const [serviceUnit, setServiceUnit] = useState('')
  const [serviceIcon, setServiceIcon] = useState('Zap')
  const [serviceStatus, setServiceStatus] = useState('active')
  const [serviceDesc, setServiceDesc] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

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

  useEffect(() => {
    loadServices()
    window.addEventListener('refresh-active-view', loadServices)
    return () => window.removeEventListener('refresh-active-view', loadServices)
  }, [])

  async function loadServices() {
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('services')
        .select('*')
        .order('name', { ascending: true })

      if (error) throw error
      setServices(data || [])
    } catch (err) {
      console.error('Error loading services:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleOpenEditModal = (service: Service) => {
    setEditingService(service)
    setServiceName(service.name)
    setServicePrice(Number(service.price))
    setServiceUnit(service.unit)
    setServiceIcon(service.icon || 'Zap')
    setServiceStatus(service.status)
    setServiceDesc(service.description || '')
    setFormError('')
    setIsModalOpen(true)
  }

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!serviceName.trim()) {
      setFormError('Vui lòng nhập tên dịch vụ!')
      return
    }
    if (!serviceUnit.trim()) {
      setFormError('Vui lòng nhập đơn vị tính!')
      return
    }

    setSubmitting(true)
    setFormError('')

    try {
      const payload = {
        name: serviceName,
        price: servicePrice,
        unit: serviceUnit,
        icon: serviceIcon,
        status: serviceStatus,
        description: serviceDesc
      }

      if (editingService) {
        const { error } = await supabase
          .from('services')
          .update(payload)
          .eq('id', editingService.id)

        if (error) throw error
        setMessage({
          type: 'success',
          text: `Cập nhật dịch vụ "${serviceName}" thành công!`
        })
      } else {
        const { error } = await supabase
          .from('services')
          .insert(payload)

        if (error) throw error
        setMessage({
          type: 'success',
          text: `Thêm mới dịch vụ "${serviceName}" thành công!`
        })
      }

      setIsModalOpen(false)
      await loadServices()
      window.dispatchEvent(new Event('refresh-active-view'))
    } catch (err: any) {
      setFormError(err.message || 'Lỗi khi lưu dịch vụ')
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleStatus = async (service: Service) => {
    const nextStatus = service.status === 'active' ? 'inactive' : 'active'
    try {
      const { error } = await supabase
        .from('services')
        .update({ status: nextStatus })
        .eq('id', service.id)

      if (error) throw error
      await loadServices()
      window.dispatchEvent(new Event('refresh-active-view'))
    } catch (err) {
      console.error('Error toggling service status:', err)
    }
  }

  const handleOpenCreateModal = () => {
    setEditingService(null)
    setServiceName('')
    setServicePrice(0)
    setServiceUnit('tháng')
    setServiceIcon('Zap')
    setServiceStatus('active')
    setServiceDesc('')
    setFormError('')
    setIsModalOpen(true)
  }

  const handleDeleteService = async (serviceId: string, name: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Xác nhận xóa',
      message: `Bạn có chắc chắn muốn xóa dịch vụ "${name}" không?`,
      showCancel: true,
      type: 'danger',
      onConfirm: async () => {
        try {
          const { error } = await supabase
            .from('services')
            .delete()
            .eq('id', serviceId)

          if (error) throw error
          await loadServices()
          window.dispatchEvent(new Event('refresh-active-view'))
          setMessage({
            type: 'success',
            text: `Đã xóa dịch vụ "${name}" thành công!`
          })
        } catch (err: any) {
          console.error('Error deleting service:', err)
          setConfirmModal({
            isOpen: true,
            title: 'Lỗi',
            message: 'Không thể xóa dịch vụ này. Có thể dịch vụ đang được sử dụng trong các hợp đồng hoặc hóa đơn hoạt động.',
            showCancel: false,
            type: 'error',
            onConfirm: () => {}
          })
        }
      }
    })
  }

  // Get matching Lucide icon helper
  const renderServiceIcon = (iconName: string) => {
    const props = { className: 'h-6 w-6' }
    switch (iconName) {
      case 'Zap': return <Zap {...props} className="h-6 w-6 text-amber-500" />
      case 'Droplet': return <Droplet {...props} className="h-6 w-6 text-sky-500" />
      case 'Wifi': return <Wifi {...props} className="h-6 w-6 text-indigo-500" />
      case 'Trash2': return <Trash2 {...props} className="h-6 w-6 text-rose-500" />
      case 'Shield': return <Shield {...props} className="h-6 w-6 text-emerald-500" />
      case 'Car': return <Car {...props} className="h-6 w-6 text-blue-500" />
      case 'Wrench': return <Wrench {...props} className="h-6 w-6 text-slate-500" />
      default: return <Zap {...props} />
    }
  }

  const totalCount = services.length
  const activeCount = services.filter(s => s.status === 'active').length
  const inactiveCount = totalCount - activeCount

  return (
    <div className="space-y-6 md:space-y-8 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-[#E1E2EC] pb-4 md:pb-6">
        <div>
          <h2 className="text-xl md:text-3xl font-extrabold text-[#1D3557] tracking-tight">Quản lý Dịch vụ</h2>
          <p className="text-xs md:text-sm text-slate-500 mt-0.5">Cấu hình đơn giá điện, nước, wifi và các loại phí sinh hoạt khu trọ</p>
        </div>
        <button
          onClick={handleOpenCreateModal}
          className="flex items-center justify-center gap-1.5 px-3 py-2 md:px-5 md:py-2.5 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-xs md:text-sm font-bold transition-all duration-200 w-full md:w-auto"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span className="md:hidden">Thêm dịch vụ</span>
          <span className="hidden md:inline">Thêm dịch vụ mới</span>
        </button>
      </div>

      {message && (
        <div
          className="p-4 rounded-xl flex items-center gap-3 border text-sm animate-fadeIn bg-emerald-50 border-emerald-200/80 text-emerald-800"
        >
          {message.type === 'success' ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600 flex-shrink-0" />
          ) : (
            <AlertCircle className="h-5 w-5 text-rose-600 flex-shrink-0" />
          )}
          <span>{message.text}</span>
          <button onClick={() => setMessage(null)} className="ml-auto p-1 hover:bg-slate-100 rounded-lg text-slate-400">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Stats Summary Bar */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-6">
        <div className="bg-white p-3.5 md:p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Tổng dịch vụ</span>
            <span className="text-lg md:text-2xl font-black text-slate-800 mt-1 block">{totalCount}</span>
          </div>
          <div className="p-2 md:p-3 bg-slate-50 rounded-xl text-slate-500 shrink-0">
            <Wrench className="h-5 w-5 md:h-6 md:w-6" />
          </div>
        </div>
        <div className="bg-white p-3.5 md:p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[9px] md:text-[10px] font-bold text-[#4EA8DE] uppercase tracking-widest block">Đang kích hoạt</span>
            <span className="text-lg md:text-2xl font-black text-[#4EA8DE] mt-1 block">{activeCount}</span>
          </div>
          <div className="p-2 md:p-3 bg-sky-50 rounded-xl text-[#4EA8DE] shrink-0">
            <CheckCircle2 className="h-5 w-5 md:h-6 md:w-6" />
          </div>
        </div>
        <div className="bg-white p-3.5 md:p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between col-span-2 md:col-span-1">
          <div>
            <span className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Tạm ngưng / Tắt</span>
            <span className="text-lg md:text-2xl font-black text-slate-500 mt-1 block">{inactiveCount}</span>
          </div>
          <div className="p-2 md:p-3 bg-slate-100 rounded-xl text-slate-400 shrink-0">
            <X className="h-5 w-5 md:h-6 md:w-6" />
          </div>
        </div>
      </div>

      {/* Services Cards Grid - 4 Columns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {loading ? (
          <div className="col-span-4 text-center py-12 text-slate-400">Đang tải danh sách dịch vụ...</div>
        ) : services.length > 0 ? (
          services.map(s => (
            <div
              key={s.id}
              className={`bg-white rounded-3xl border transition-all duration-300 flex flex-col justify-between overflow-hidden p-6 h-60 relative group ${
                s.status === 'active' ? 'border-slate-200/85 hover:border-[#4EA8DE] shadow-sm' : 'border-slate-200/50 bg-slate-50/50 opacity-75'
              }`}
            >
              <div>
                {/* Card Top: Icon & Toggle Switch */}
                <div className="flex justify-between items-start mb-4">
                  <div className={`p-3 rounded-2xl ${s.status === 'active' ? 'bg-slate-50' : 'bg-slate-200/40'}`}>
                    {renderServiceIcon(s.icon)}
                  </div>
                  
                  {/* Status Toggle Switch */}
                  <button
                    onClick={() => handleToggleStatus(s)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                      s.status === 'active' ? 'bg-[#4EA8DE]' : 'bg-slate-200'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        s.status === 'active' ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Service Details */}
                <div>
                  <h4 className="text-lg font-bold text-slate-900 group-hover:text-[#1D3557] transition-colors">{s.name}</h4>
                  <p className="text-xs text-slate-400 mt-1 line-clamp-2">{s.description || 'Không có mô tả chi tiết'}</p>
                </div>
              </div>

              {/* Card Footer: Price & Edit button */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-between mt-4">
                <div>
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">Đơn giá</span>
                  <span className="text-base font-black text-slate-800 font-mono">
                    {Number(s.price).toLocaleString('vi-VN')}đ
                    <span className="text-xs font-semibold text-slate-500 font-sans"> / {s.unit}</span>
                  </span>
                </div>
                
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleOpenEditModal(s)}
                    className="p-2 text-slate-400 hover:text-[#4EA8DE] rounded-xl hover:bg-slate-50 transition-colors"
                    title="Chỉnh sửa dịch vụ"
                  >
                    <Edit2 className="h-4.5 w-4.5" />
                  </button>
                  <button
                    onClick={() => handleDeleteService(s.id, s.name)}
                    className="p-2 text-slate-400 hover:text-rose-500 rounded-xl hover:bg-rose-50 transition-colors"
                    title="Xóa dịch vụ"
                  >
                    <Trash2 className="h-4.5 w-4.5" />
                  </button>
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="col-span-4 text-center py-12 text-slate-400 bg-slate-50/50 rounded-3xl border border-dashed border-slate-200">
            Chưa cấu hình dịch vụ nào. Hãy nhấp vào "Thêm dịch vụ mới".
          </div>
        )}
      </div>

      {/* CREATE/EDIT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-backdrop-in">
          <div className="bg-white rounded-3xl w-full max-w-md max-h-[90vh] flex flex-col shadow-xl border border-slate-100 overflow-hidden animate-content-in">
            {/* Header */}
            <div className="bg-[#1D3557] px-6 py-4 flex items-center justify-between text-white shrink-0">
              <h3 className="font-bold text-lg">{editingService ? 'Chỉnh sửa dịch vụ' : 'Thêm dịch vụ mới'}</h3>
              <button onClick={() => setIsModalOpen(false)} className="p-1 text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition-colors">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveService} className="p-6 space-y-4 overflow-y-auto flex-1">
              {formError && (
                <div className="p-3 bg-rose-50 text-rose-800 text-xs font-semibold rounded-xl border border-rose-100 text-center">
                  {formError}
                </div>
              )}

              {/* Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Tên dịch vụ</label>
                <input
                  type="text"
                  required
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  placeholder="Ví dụ: Điện, Nước, Xe..."
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-semibold"
                />
              </div>

              {/* Price & Unit */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Đơn giá (VND)</label>
                  <input
                    type="number"
                    required
                    value={servicePrice}
                    onChange={(e) => setServicePrice(Number(e.target.value))}
                    placeholder="0"
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Đơn vị tính</label>
                  <input
                    type="text"
                    required
                    value={serviceUnit}
                    onChange={(e) => setServiceUnit(e.target.value)}
                    placeholder="kWh, m3, tháng, xe..."
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-semibold"
                  />
                </div>
              </div>

              {/* Icon Choice & Status */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Biểu tượng (Icon)</label>
                  <select
                    value={serviceIcon}
                    onChange={(e) => setServiceIcon(e.target.value)}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-semibold"
                  >
                    <option value="Zap">Zap (Điện)</option>
                    <option value="Droplet">Droplet (Nước)</option>
                    <option value="Wifi">Wifi (Mạng)</option>
                    <option value="Trash2">Trash2 (Rác/Vệ sinh)</option>
                    <option value="Shield">Shield (Bảo vệ)</option>
                    <option value="Car">Car (Gửi xe)</option>
                    <option value="Wrench">Wrench (Khác)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Trạng thái ban đầu</label>
                  <select
                    value={serviceStatus}
                    onChange={(e) => setServiceStatus(e.target.value)}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800 font-semibold"
                  >
                    <option value="active">Kích hoạt</option>
                    <option value="inactive">Tắt / Tạm ngưng</option>
                  </select>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Mô tả dịch vụ</label>
                <textarea
                  value={serviceDesc}
                  onChange={(e) => setServiceDesc(e.target.value)}
                  placeholder="Mô tả ngắn về dịch vụ và cách tính phí..."
                  rows={3}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800"
                />
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 text-sm font-semibold transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl text-sm font-semibold transition-all flex items-center gap-1.5"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Lưu lại
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-[#1C1B1F]/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-[28px] max-w-md w-full p-6 border border-slate-100 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              {confirmModal.type === 'success' ? (
                <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-2xl">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
              ) : confirmModal.type === 'error' ? (
                <div className="p-2.5 bg-rose-50 text-rose-600 rounded-2xl">
                  <X className="h-6 w-6" />
                </div>
              ) : (
                <div className="p-2.5 bg-amber-50 text-amber-600 rounded-2xl">
                  <AlertCircle className="h-6 w-6 text-amber-500" />
                </div>
              )}
              <h3 className="font-extrabold text-lg text-[#1C1B1F]">{confirmModal.title}</h3>
            </div>
            <p className="text-sm text-[#49454F] font-medium leading-relaxed whitespace-pre-line">{confirmModal.message}</p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              {confirmModal.showCancel !== false && (
                <button
                  type="button"
                  onClick={() => setConfirmModal({ ...confirmModal, isOpen: false })}
                  className="px-5 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl text-xs font-semibold"
                >
                  Hủy bỏ
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setConfirmModal({ ...confirmModal, isOpen: false })
                  confirmModal.onConfirm()
                }}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold shadow-sm ${
                  confirmModal.type === 'success'
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : confirmModal.type === 'error' || confirmModal.type === 'danger'
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-[#1D3557] hover:bg-[#1D3557]/90 text-white'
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
