import React, { useState, useEffect } from 'react'
import { X, Loader2, Upload, ImageIcon } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'

interface ZoneFormModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  mode?: 'create' | 'edit'
  editingZoneId?: string | null
}

export const ZoneFormModal: React.FC<ZoneFormModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  mode = 'create',
  editingZoneId = null
}) => {
  const [zoneName, setZoneName] = useState('')
  const [zoneDesc, setZoneDesc] = useState('')
  const [zoneImageUrl, setZoneImageUrl] = useState('')
  const [zoneStatus, setZoneStatus] = useState('active')
  const [zoneAddress, setZoneAddress] = useState('')
  const [zoneManagerPhone, setZoneManagerPhone] = useState('')
  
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
    if (isOpen) {
      if (mode === 'edit' && editingZoneId) {
        loadZoneData(editingZoneId)
      } else {
        setZoneName('')
        setZoneDesc('')
        setZoneImageUrl('https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80')
        setZoneStatus('active')
        setZoneAddress('')
        setZoneManagerPhone('')
        setFormError('')
      }
    }
  }, [isOpen, mode, editingZoneId])

  async function loadZoneData(id: string) {
    try {
      const { data, error } = await supabase.from('zones').select('*').eq('id', id).single()
      if (error) throw error
      if (data) {
        setZoneName(data.name || '')
        setZoneDesc(data.description || '')
        setZoneImageUrl(data.image_url || '')
        setZoneStatus(data.status || 'active')
        setZoneAddress(data.address || '')
        setZoneManagerPhone(data.manager_phone || '')
      }
    } catch (err: any) {
      setFormError(err.message || 'Lỗi khi tải dữ liệu khu vực')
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
        setZoneImageUrl(reader.result)
      }
    }
    reader.onerror = () => {
      setFormError('Lỗi đọc file ảnh.')
    }
    reader.readAsDataURL(file)
  }

  const handleSaveZone = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!zoneName.trim()) {
      setFormError('Vui lòng nhập tên khu vực!')
      return
    }

    setSubmitting(true)
    setFormError('')

    try {
      let query = supabase.from('zones').select('id').eq('name', zoneName.trim())
      if (mode === 'edit' && editingZoneId) {
        query = query.neq('id', editingZoneId)
      }
      const { data: duplicateData, error: duplicateError } = await query
      if (duplicateError) throw duplicateError
      if (duplicateData && duplicateData.length > 0) {
        setFormError('Tên khu vực này đã tồn tại! Vui lòng đặt tên khác.')
        setSubmitting(false)
        return
      }

      const payload = {
        name: zoneName,
        description: zoneDesc,
        image_url: zoneImageUrl || null,
        status: zoneStatus,
        address: zoneAddress || null,
        manager_phone: zoneManagerPhone || null
      }

      if (mode === 'create') {
        const { error } = await supabase.from('zones').insert(payload)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('zones')
          .update(payload)
          .eq('id', editingZoneId)
        if (error) throw error
      }

      onSuccess()
      onClose()
    } catch (err: any) {
      setFormError(err.message || 'Lỗi khi lưu khu vực')
    } finally {
      setSubmitting(false)
    }
  }

  if (!shouldRender) return null

  return (
    <div className={`fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-all duration-150 ${isClosing ? 'opacity-0' : 'animate-backdrop-in'}`}>
      <div className={`bg-white rounded-3xl w-full max-w-md shadow-[0_25px_60px_rgba(0,0,0,0.15)] border border-slate-100 overflow-hidden transition-all duration-150 ${isClosing ? 'scale-95 opacity-0' : 'animate-content-in'}`}>
        <div className="bg-[#1D3557] px-6 py-4 flex items-center justify-between text-white">
          <h3 className="font-bold text-lg">{mode === 'create' ? 'Thêm khu vực mới' : 'Chỉnh sửa khu vực'}</h3>
          <button type="button" onClick={onClose} className="p-1 text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSaveZone} className="p-6 space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 text-rose-800 text-xs font-semibold rounded-xl border border-rose-100 text-center">
              {formError}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Tên khu vực</label>
            <input
              type="text"
              required
              value={zoneName}
              onChange={(e) => setZoneName(e.target.value)}
              placeholder="Khu nhà A, Tòa nhà C..."
              className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Hình ảnh khu vực</label>
            <div className="h-28 w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-50 relative flex items-center justify-center">
              {zoneImageUrl ? (
                <>
                  <img src={zoneImageUrl} alt="Preview" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setZoneImageUrl('')}
                    className="absolute top-2 right-2 p-1 bg-rose-600/90 text-white rounded-lg hover:bg-rose-600 transition-colors"
                    title="Xóa ảnh"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </>
              ) : (
                <div className="text-center text-slate-400 text-xs flex flex-col items-center gap-1">
                  <ImageIcon className="h-6 w-6 text-slate-300" />
                  Chưa chọn ảnh khu vực
                </div>
              )}
            </div>

            <div className="relative">
              <input
                type="file"
                id="zone-file-upload-modal"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <label
                htmlFor="zone-file-upload-modal"
                className="w-full py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <Upload className="h-3.5 w-3.5 text-slate-400" />
                Tải ảnh lên từ máy tính (Dưới 1MB)
              </label>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Địa chỉ</label>
            <input
              type="text"
              value={zoneAddress}
              onChange={(e) => setZoneAddress(e.target.value)}
              placeholder="Số 12, ngõ 34, đường ABC..."
              className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">SĐT Quản lý (Không bắt buộc)</label>
            <input
              type="text"
              value={zoneManagerPhone}
              onChange={(e) => setZoneManagerPhone(e.target.value)}
              placeholder="09xx xxx xxx"
              className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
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
