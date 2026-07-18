import React, { useState } from 'react'
import { Bell, Trash2, RotateCcw, Eye, CheckCircle2, Clock, AlertCircle, PlusCircle, Edit3 } from 'lucide-react'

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

interface NotificationsViewProps {
  notifications: AppNotification[]
  setNotifications: React.Dispatch<React.SetStateAction<AppNotification[]>>
  onUndo: (notif: AppNotification) => Promise<void>
  onNavigate: (tab: string) => void
  onViewInvoice?: (invoiceId: string) => void
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  setNotifications,
  onUndo,
  onViewInvoice
}) => {
  const [searchTerm, setSearchTerm] = useState('')
  const [filterType, setFilterType] = useState('all')

  const getDiffDescription = (oldData: any, newData: any) => {
    if (!oldData || !newData) return ''
    const changes: string[] = []
    
    const fieldLabels: Record<string, string> = {
      name: 'Tên',
      description: 'Mô tả',
      status: 'Trạng thái',
      rent_price: 'Giá thuê',
      base_rent: 'Giá thuê gốc',
      deposit: 'Tiền cọc',
      full_name: 'Họ tên',
      phone: 'Số điện thoại',
      email: 'Email',
      citizen_id: 'CCCD',
      start_date: 'Ngày bắt đầu',
      end_date: 'Ngày kết thúc',
      image_url: 'Ảnh',
      electricity_price: 'Giá điện',
      water_price: 'Giá nước',
      zone_id: 'Khu vực ID',
      room_id: 'Phòng ID',
      tenant_id: 'Khách thuê ID'
    }

    const formatVal = (key: string, val: any) => {
      if (val === null || val === undefined || val === '') return 'trống'
      if (key.includes('price') || key === 'deposit' || key === 'base_rent' || key === 'rent_price') {
        return `${Number(val).toLocaleString('vi-VN')}đ`
      }
      if (val === 'available') return 'Trống'
      if (val === 'occupied') return 'Đang thuê'
      if (val === 'maintenance') return 'Đang sửa'
      return String(val)
    }

    Object.keys(newData).forEach(key => {
      if (key === 'updated_at' || key === 'created_at' || key === 'id') return
      if (oldData[key] !== undefined && oldData[key] !== newData[key]) {
        const label = fieldLabels[key] || key
        changes.push(`[${label}] thay đổi từ "${formatVal(key, oldData[key])}" sang "${formatVal(key, newData[key])}"`)
      }
    })

    return changes.join(', ')
  }

  const getDetailedDescription = (notif: AppNotification) => {
    if (notif.type === 'mutation' && notif.mutationInfo) {
      const { action, table, oldData, newData } = notif.mutationInfo
      let tableStr = ''
      
      switch (table) {
        case 'zones': tableStr = 'Khu vực'; break
        case 'rooms': tableStr = 'Phòng trọ'; break
        case 'tenants': tableStr = 'Khách thuê'; break
        case 'contracts': tableStr = 'Hợp đồng'; break
      }

      const formatObject = (obj: any) => {
        if (!obj) return ''
        const nameVal = obj.name || obj.full_name || ''
        const descStr = nameVal ? `"${nameVal}"` : ''
        
        if (table === 'rooms' && obj.rent_price) {
          return `${descStr} (Giá thuê: ${Number(obj.rent_price).toLocaleString('vi-VN')}đ, Trạng thái: ${obj.status})`
        }
        if (table === 'tenants' && obj.phone) {
          return `${descStr} (SĐT: ${obj.phone}, CCCD: ${obj.citizen_id || 'N/A'})`
        }
        if (table === 'contracts') {
          return `Hợp đồng phòng ${obj.room_id || ''} - đặt cọc: ${Number(obj.deposit).toLocaleString('vi-VN')}đ`
        }
        return descStr
      }

      if (action === 'insert') {
        return `Thêm mới ${tableStr} ${formatObject(newData)}.`
      } else if (action === 'delete') {
        return `Xóa ${tableStr} ${formatObject(oldData)}.`
      } else if (action === 'update') {
        const diff = getDiffDescription(oldData, newData)
        return `Cập nhật ${tableStr} ${formatObject(newData)}: ${diff || 'Không có thay đổi giá trị thuộc tính.'}`
      }
    }
    return notif.message
  }

  const filteredNotifs = notifications.filter(notif => {
    const matchesSearch = notif.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          notif.message.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          getDetailedDescription(notif).toLowerCase().includes(searchTerm.toLowerCase())
    const matchesType = filterType === 'all' || notif.type === filterType
    return matchesSearch && matchesType
  })

  return (
    <div className="space-y-6 md:space-y-8">
      {/* View Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#E1E2EC] pb-4 md:pb-6">
        <div className="flex items-center gap-2">
          <Bell className="h-6 w-6 text-[#4EA8DE] shrink-0" />
          <h2 className="text-xl md:text-3xl font-extrabold text-[#1D3557] tracking-tight">
            Lịch sử & Thông báo
          </h2>
        </div>
        <button
          onClick={() => setNotifications([])}
          className="flex items-center justify-center gap-1.5 px-3 py-2 border border-rose-250 text-rose-600 rounded-xl text-xs md:text-sm font-bold hover:bg-rose-50 transition-colors w-full md:w-auto"
        >
          <Trash2 className="h-4 w-4 shrink-0" />
          <span>Xóa nhật ký</span>
        </button>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col sm:flex-row gap-3 bg-white p-3 md:p-4 rounded-xl border border-slate-200/80 shadow-sm items-stretch">
        <div className="relative flex-1">
          <input
            type="text"
            placeholder="Tìm kiếm nội dung..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-4 pr-4 py-2 border border-slate-200/80 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] focus:ring-1 focus:ring-[#4EA8DE] bg-slate-50/30 text-slate-800"
          />
        </div>
        
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] font-semibold text-slate-700 bg-slate-50/30"
        >
          <option value="all">Tất cả hoạt động</option>
          <option value="mutation">Thay đổi dữ liệu</option>
          <option value="payment">Thu tiền phòng</option>
          <option value="invoice_due">Hóa đơn sắp hết hạn</option>
          <option value="invoice_overdue">Hóa đơn quá hạn</option>
        </select>
      </div>

      {/* Main List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_10px_30px_rgba(0,0,0,0.02)] overflow-hidden">
        {filteredNotifs.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {filteredNotifs.map(notif => {
              const dateObj = new Date(notif.timestamp)
              const timeStr = dateObj.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
              const dateStr = dateObj.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
              
              return (
                <div key={notif.id} className="p-4 md:p-6 hover:bg-slate-50/30 transition-colors flex items-start gap-3 md:gap-4">
                  {/* Category Icons */}
                  <div className={`p-2.5 md:p-3 rounded-2xl shrink-0 ${
                    notif.type === 'invoice_overdue' 
                      ? 'bg-rose-50 text-rose-600' 
                      : notif.type === 'invoice_due' 
                      ? 'bg-orange-50 text-orange-600' 
                      : notif.type === 'payment'
                      ? 'bg-emerald-50 text-emerald-600'
                      : notif.mutationInfo?.action === 'insert'
                      ? 'bg-emerald-50 text-emerald-600'
                      : notif.mutationInfo?.action === 'delete'
                      ? 'bg-rose-50 text-rose-600'
                      : 'bg-indigo-50 text-indigo-600'
                  }`}>
                    {notif.type === 'invoice_overdue' && <AlertCircle className="h-5 w-5 md:h-6 md:w-6" />}
                    {notif.type === 'invoice_due' && <Clock className="h-5 w-5 md:h-6 md:w-6" />}
                    {notif.type === 'payment' && <CheckCircle2 className="h-5 w-5 md:h-6 md:w-6" />}
                    {notif.type === 'mutation' && notif.mutationInfo?.action === 'insert' && <PlusCircle className="h-5 w-5 md:h-6 md:w-6" />}
                    {notif.type === 'mutation' && notif.mutationInfo?.action === 'update' && <Edit3 className="h-5 w-5 md:h-6 md:w-6" />}
                    {notif.type === 'mutation' && notif.mutationInfo?.action === 'delete' && <Trash2 className="h-5 w-5 md:h-6 md:w-6" />}
                  </div>

                  {/* Text Content */}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-4">
                      <h4 className="font-bold text-slate-900 text-sm md:text-base truncate">{notif.title}</h4>
                      <span className="text-[10px] text-slate-400 font-mono font-medium">
                        {timeStr} - {dateStr}
                      </span>
                    </div>
                    
                    <p className="text-xs md:text-sm text-slate-600 leading-relaxed font-medium break-words">
                      {getDetailedDescription(notif)}
                    </p>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-3 pt-2">
                      {notif.invoiceId && (
                        <button
                          onClick={() => notif.invoiceId && onViewInvoice?.(notif.invoiceId)}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white text-xs rounded-lg font-bold transition-colors"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Xem chi tiết hóa đơn
                        </button>
                      )}
                      
                      {notif.mutationInfo && (
                        <button
                          onClick={() => onUndo(notif)}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 border border-[#4EA8DE] hover:bg-[#4EA8DE]/5 text-[#4EA8DE] text-xs rounded-lg font-bold transition-colors"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Hoàn tác hành động
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="p-16 text-center text-slate-400">
            <Bell className="h-12 w-12 mx-auto text-slate-300 mb-3" />
            <p className="text-sm font-semibold">Không tìm thấy thông báo hoặc hoạt động nào phù hợp.</p>
          </div>
        )}
      </div>
    </div>
  )
}
