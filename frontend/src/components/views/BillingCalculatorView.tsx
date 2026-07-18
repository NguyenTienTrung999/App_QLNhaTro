import React, { useEffect, useState } from 'react'
import { CheckCircle2, AlertCircle, Calculator } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { proxyQuery } from '../../lib/proxyClient'

interface Room {
  id: string
  name: string
  rent_price: number
  zone_id: string
}

interface ActiveContract {
  id: string
  room_id: string
  tenant_id: string
  deposit: number
  rooms: Room
  tenants: {
    id: string
    full_name: string
  }
}

interface Props {
  preselectedTenantId?: string | null
  onClearPreselected?: () => void
}

export const BillingCalculatorView: React.FC<Props> = ({ preselectedTenantId, onClearPreselected }) => {
  const [contracts, setContracts] = useState<ActiveContract[]>([])
  const [selectedContract, setSelectedContract] = useState<ActiveContract | null>(null)
  
  // Zones & filtering state
  const [zones, setZones] = useState<any[]>([])
  const [selectedZoneId, setSelectedZoneId] = useState<string>('all')

  // Services state
  interface Service {
    id: string
    name: string
    price: number
    type: string
    status: string
  }
  const [allServices, setAllServices] = useState<Service[]>([])
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([])

  // Readings
  const [elecPrev, setElecPrev] = useState(0)
  const [elecCurr, setElecCurr] = useState(0)
  const [waterPrev, setWaterPrev] = useState(0)
  const [waterCurr, setWaterCurr] = useState(0)
  const [oldDebt, setOldDebt] = useState(0)

  // UI state
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Fetch zones on mount
  useEffect(() => {
    async function loadZones() {
      try {
        const { data } = await supabase.from('zones').select('*').eq('status', 'active')
        setZones(data || [])
      } catch (err) {
        console.error('Error loading zones:', err)
      }
    }
    loadZones()
    window.addEventListener('refresh-active-view', loadZones)
    return () => window.removeEventListener('refresh-active-view', loadZones)
  }, [])

  // Fetch all active services on mount
  useEffect(() => {
    async function loadServices() {
      try {
        const { data } = await supabase
          .from('services')
          .select('*')
          .eq('status', 'active')
        
        if (data) {
          const loaded: Service[] = data.map(s => ({
            id: s.id,
            name: s.name,
            price: Number(s.price),
            type: s.type || 'fixed',
            status: s.status
          }))
          setAllServices(loaded)
          
          // Auto-select other services by default (except Electricity and Water)
          const defaultSelected = loaded
            .filter(s => {
              const n = s.name.toLowerCase()
              return !n.includes('điện') && !n.includes('nước')
            })
            .map(s => s.id)
          setSelectedServiceIds(defaultSelected)
        }
      } catch (err) {
        console.error('Error loading services:', err)
      }
    }
    loadServices()
    window.addEventListener('refresh-active-view', loadServices)
    return () => window.removeEventListener('refresh-active-view', loadServices)
  }, [])

  // Fetch active contracts
  useEffect(() => {
    async function loadOccupiedRooms() {
      try {
        const { data } = await supabase
          .from('contracts')
          .select('*, rooms(*), tenants(*)')
          .eq('status', 'active')
        
        if (data) {
          const loadedContracts = data as any[]
          setContracts(loadedContracts)
          
          let initialContract = loadedContracts[0]
          if (preselectedTenantId) {
            const matched = loadedContracts.find(c => c.tenant_id === preselectedTenantId)
            if (matched) {
              initialContract = matched
            }
          }
          
          if (initialContract) {
            handleSelectContract(initialContract)
          }
          
          if (preselectedTenantId) {
            onClearPreselected?.()
          }
        }
      } catch (error) {
        console.error('Error loading occupied rooms:', error)
      }
    }
    loadOccupiedRooms()
    window.addEventListener('refresh-active-view', loadOccupiedRooms)
    return () => window.removeEventListener('refresh-active-view', loadOccupiedRooms)
  }, [])

  // Filter contracts based on selected zone
  const filteredContracts = selectedZoneId === 'all'
    ? contracts
    : contracts.filter(c => c.rooms?.zone_id === selectedZoneId)

  // Sync selected contract when zone filtering changes
  useEffect(() => {
    if (selectedZoneId !== 'all' && selectedContract) {
      if (selectedContract.rooms?.zone_id !== selectedZoneId) {
        const firstFiltered = filteredContracts[0]
        if (firstFiltered) {
          handleSelectContract(firstFiltered)
        } else {
          setSelectedContract(null)
        }
      }
    }
  }, [selectedZoneId, contracts])

  useEffect(() => {
    if (preselectedTenantId && contracts.length > 0) {
      const matched = contracts.find(c => c.tenant_id === preselectedTenantId)
      if (matched) {
        handleSelectContract(matched)
        onClearPreselected?.()
      }
    }
  }, [preselectedTenantId, contracts])

  const handleSelectContract = async (contract: ActiveContract) => {
    setSelectedContract(contract)
    setMessage(null)
    
    // Fetch last invoice readings to autofill previous readings and fetch unpaid balance
    try {
      const { data: lastInvoice } = await supabase
        .from('invoices')
        .select('*')
        .eq('room_id', contract.room_id)
        .order('billing_month', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (lastInvoice) {
        setElecPrev(Number(lastInvoice.electricity_curr))
        setElecCurr(Number(lastInvoice.electricity_curr))
        setWaterPrev(Number(lastInvoice.water_curr))
        setWaterCurr(Number(lastInvoice.water_curr))
        
        // Calculate remaining debt
        const unpaid = Math.max(0, Number(lastInvoice.total_amount || 0) - Number(lastInvoice.amount_paid || 0))
        setOldDebt(unpaid)
      } else {
        setElecPrev(0)
        setElecCurr(0)
        setWaterPrev(0)
        setWaterCurr(0)
        setOldDebt(0)
      }
    } catch (e) {
      console.error(e)
    }
  }

  // Live calculations
  const baseRent = selectedContract?.rooms?.rent_price || 0

  // Find electricity and water prices from dynamic services list
  const activeElecService = allServices.find(s => s.name.toLowerCase().includes('điện'))
  const elecPrice = activeElecService ? activeElecService.price : 3500

  const activeWaterService = allServices.find(s => s.name.toLowerCase().includes('nước'))
  const waterPrice = activeWaterService ? activeWaterService.price : 15000

  const elecQty = Math.max(0, elecCurr - elecPrev)
  const elecCost = elecQty * elecPrice
  
  const waterQty = Math.max(0, waterCurr - waterPrev)
  const waterCost = waterQty * waterPrice

  // Filter selected services (excluding water and electricity)
  const selectedServices = allServices.filter(s => 
    selectedServiceIds.includes(s.id) &&
    !s.name.toLowerCase().includes('điện') &&
    !s.name.toLowerCase().includes('nước')
  )

  // Map to database fields: internet_price and cleaning_price
  const internetService = selectedServices.find(s => s.name.toLowerCase().includes('internet') || s.name.toLowerCase().includes('wifi'))
  const internetPrice = internetService ? internetService.price : 0

  const otherServices = selectedServices.filter(s => !s.name.toLowerCase().includes('internet') && !s.name.toLowerCase().includes('wifi'))
  const cleaningPrice = otherServices.reduce((sum, s) => sum + s.price, 0)

  const otherCost = internetPrice + cleaningPrice
  const totalAmount = baseRent + elecCost + waterCost + otherCost + oldDebt

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedContract) return
    
    setSubmitting(true)
    setMessage(null)

    const date = new Date()
    const billingMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`

    try {
      const { error } = await supabase.from('invoices').insert({
        room_id: selectedContract.room_id,
        tenant_id: selectedContract.tenant_id,
        billing_month: billingMonth,
        electricity_prev: elecPrev,
        electricity_curr: elecCurr,
        electricity_price: elecPrice,
        water_prev: waterPrev,
        water_curr: waterCurr,
        water_price: waterPrice,
        internet_price: internetPrice,
        cleaning_price: cleaningPrice,
        base_rent: baseRent,
        old_debt: oldDebt,
        total_amount: totalAmount,
        amount_paid: 0.00,
        status: 'unpaid'
      })

      if (error) throw error

      // Tạo thông báo cho người thuê (dùng proxy API thay vì service key)
      try {
        const sessionData = localStorage.getItem('ql_nhatro_session')
        const ownerId = sessionData ? (JSON.parse(sessionData).user?.id || null) : null
        console.log('[notifications] ownerId=%s', ownerId)
        if (ownerId) {
          const result = await proxyQuery('notifications').insert({
            id: crypto.randomUUID(),
            owner_id: ownerId,
            title: `Hóa đơn tháng ${billingMonth}`,
            message: `Phòng ${selectedContract.rooms.name} - Số tiền: ${totalAmount.toLocaleString()}đ`,
            type: 'payment',
          })
          console.log('[notifications] insert result:', result)
        }
      } catch (notifErr) {
        console.warn('Không thể tạo thông báo hóa đơn:', notifErr)
      }

      setMessage({
        type: 'success',
        text: `Hóa đơn Phòng ${selectedContract.rooms.name} tháng ${billingMonth} đã được tạo và lưu thành công!`
      })
      window.dispatchEvent(new Event('refresh-active-view'))
    } catch (err: any) {
      setMessage({
        type: 'error',
        text: `Lỗi lập hóa đơn: ${err.message}`
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      {message && (
        <div
          className={`p-4 rounded-xl flex items-center gap-3 border text-sm ${
            message.type === 'success'
              ? 'bg-emerald-50 border-emerald-200/80 text-emerald-800'
              : 'bg-rose-50 border-rose-200/80 text-rose-800'
          }`}
        >
          {message.type === 'success' ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600 flex-shrink-0" />
          ) : (
            <AlertCircle className="h-5 w-5 text-rose-600 flex-shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* Main Billing Form Grid */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column Input fields card */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-[0_10px_30px_rgba(0,0,0,0.02)] space-y-6">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Calculator className="h-5 w-5 text-[#4EA8DE]" />
              Nhập chỉ số kỳ này
            </h3>

            {/* Zone and Room Selection */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Chọn Khu Vực</label>
                <select
                  value={selectedZoneId}
                  onChange={(e) => setSelectedZoneId(e.target.value)}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] focus:ring-1 focus:ring-[#4EA8DE] bg-slate-50/30 font-semibold"
                >
                  <option value="all">Tất cả các khu</option>
                  {zones.map(z => (
                    <option key={z.id} value={z.id}>{z.name}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Chọn Phòng Đang Thuê</label>
                <select
                  value={selectedContract?.id || ''}
                  onChange={(e) => {
                    const contract = contracts.find(c => c.id === e.target.value)
                    if (contract) handleSelectContract(contract)
                  }}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#4EA8DE] focus:ring-1 focus:ring-[#4EA8DE] bg-slate-50/30 font-semibold"
                >
                  <option value="" disabled>-- Chọn phòng trọ --</option>
                  {filteredContracts.map(c => (
                    <option key={c.id} value={c.id}>Phòng {c.rooms.name} - {c.tenants.full_name}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Electricity Fields Group */}
            <div className="border-t border-slate-100 pt-6 space-y-4">
              <h4 className="font-bold text-slate-800 text-sm">Chỉ số Điện</h4>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs text-slate-400">Chỉ số Điện cũ (kWh)</label>
                  <input
                    type="number"
                    disabled
                    value={elecPrev}
                    className="w-full px-4 py-2 border border-slate-200 rounded-lg text-sm bg-slate-50 text-slate-400 font-mono"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs text-slate-500 font-semibold">Chỉ số Điện mới (kWh)</label>
                  <input
                    type="number"
                    value={elecCurr}
                    onChange={(e) => setElecCurr(Number(e.target.value))}
                    min={elecPrev}
                    className="w-full px-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#4EA8DE] focus:ring-1 focus:ring-[#4EA8DE] font-mono font-medium"
                  />
                </div>
              </div>
              <div className="flex justify-between text-xs font-medium text-slate-500 bg-slate-50 p-3 rounded-lg">
                <span>Tiêu thụ: <strong className="font-semibold text-slate-700 font-mono">{elecQty} kWh</strong></span>
                <span>Thành tiền: <strong className="font-semibold text-[#1D3557] font-mono">{elecCost.toLocaleString('vi-VN')}đ</strong></span>
              </div>
            </div>

            {/* Water Fields Group */}
            <div className="border-t border-slate-100 pt-6 space-y-4">
              <h4 className="font-bold text-slate-800 text-sm">Chỉ số Nước</h4>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs text-slate-400">Chỉ số Nước cũ (m3)</label>
                  <input
                    type="number"
                    disabled
                    value={waterPrev}
                    className="w-full px-4 py-2 border border-slate-200 rounded-lg text-sm bg-slate-50 text-slate-400 font-mono"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs text-slate-500 font-semibold">Chỉ số Nước mới (m3)</label>
                  <input
                    type="number"
                    value={waterCurr}
                    onChange={(e) => setWaterCurr(Number(e.target.value))}
                    min={waterPrev}
                    className="w-full px-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#4EA8DE] focus:ring-1 focus:ring-[#4EA8DE] font-mono font-medium"
                  />
                </div>
              </div>
              <div className="flex justify-between text-xs font-medium text-slate-500 bg-slate-50 p-3 rounded-lg">
                <span>Tiêu thụ: <strong className="font-semibold text-slate-700 font-mono">{waterQty} m3</strong></span>
                <span>Thành tiền: <strong className="font-semibold text-[#1D3557] font-mono">{waterCost.toLocaleString('vi-VN')}đ</strong></span>
              </div>
            </div>

            {/* Dynamic Services Selector Group */}
            <div className="border-t border-slate-100 pt-6 space-y-4">
              <h4 className="font-bold text-slate-800 text-sm">Các dịch vụ kèm theo</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {allServices
                  .filter(s => !s.name.toLowerCase().includes('điện') && !s.name.toLowerCase().includes('nước'))
                  .map(s => {
                    const isChecked = selectedServiceIds.includes(s.id)
                    return (
                      <label 
                        key={s.id} 
                        className={`flex items-center gap-3 p-3.5 border rounded-xl cursor-pointer transition-all duration-200 ${
                          isChecked 
                            ? 'bg-[#4EA8DE]/5 border-[#4EA8DE] text-[#1D3557]' 
                            : 'border-slate-200 hover:bg-slate-50/50 text-slate-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedServiceIds(prev => [...prev, s.id])
                            } else {
                              setSelectedServiceIds(prev => prev.filter(id => id !== s.id))
                            }
                          }}
                          className="rounded text-[#4EA8DE] focus:ring-[#4EA8DE] h-4 w-4"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold truncate">{s.name}</p>
                          <p className="text-[10px] text-slate-400 font-mono mt-0.5">{s.price.toLocaleString('vi-VN')}đ {s.type === 'member' ? '/người' : '/phòng'}</p>
                        </div>
                      </label>
                    )
                  })}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column Summary card */}
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-[0_10px_30px_rgba(0,0,0,0.02)] space-y-6 sticky top-8">
            <div>
              <h4 className="font-semibold text-xs text-slate-400 uppercase tracking-wider">Khách Thuê</h4>
              <p className="text-lg font-bold text-slate-900 mt-1">{selectedContract?.tenants?.full_name || 'N/A'}</p>
              <p className="text-xs text-slate-500 mt-0.5 font-semibold">Phòng {selectedContract?.rooms?.name || 'N/A'}</p>
            </div>

            {/* Calculations Breakdown */}
            <div className="space-y-3 pt-4 border-t border-slate-100 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Tiền phòng cơ bản</span>
                <span className="font-mono font-medium text-slate-800">{baseRent.toLocaleString('vi-VN')}đ</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tiền điện ({elecQty} kWh)</span>
                <span className="font-mono font-medium text-slate-800">{elecCost.toLocaleString('vi-VN')}đ</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tiền nước ({waterQty} m3)</span>
                <span className="font-mono font-medium text-slate-800">{waterCost.toLocaleString('vi-VN')}đ</span>
              </div>

              {/* Selected Dynamic Services list */}
              {selectedServices.map(s => (
                <div key={s.id} className="flex justify-between">
                  <span className="text-slate-500">{s.name}</span>
                  <span className="font-mono font-medium text-slate-800">{s.price.toLocaleString('vi-VN')}đ</span>
                </div>
              ))}

              {oldDebt > 0 && (
                <div className="flex justify-between p-2 bg-amber-50 rounded-lg text-amber-800 border border-amber-150/30 text-xs">
                  <span className="font-bold">Nợ cũ cộng dồn</span>
                  <span className="font-mono font-bold text-amber-800">+{oldDebt.toLocaleString('vi-VN')}đ</span>
                </div>
              )}

              {/* Total Calculation */}
              <div className="flex justify-between pt-4 border-t border-slate-200/80">
                <span className="font-bold text-slate-900">Tổng cộng cần thu</span>
                <span className="font-bold text-xl text-[#1D3557] font-mono">{totalAmount.toLocaleString('vi-VN')}đ</span>
              </div>
            </div>

            {/* Action buttons */}
            <div className="space-y-2 pt-4 border-t border-slate-100">
              <button
                type="submit"
                disabled={submitting || !selectedContract}
                className="w-full py-3 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl font-bold text-sm transition-all duration-200 flex items-center justify-center disabled:bg-slate-200 disabled:text-slate-400"
              >
                {submitting ? 'Đang lưu hóa đơn...' : 'Phát hành & Gửi Zalo/SMS'}
              </button>
              <button type="button" className="w-full py-2.5 border border-slate-200 text-slate-600 rounded-xl text-sm font-semibold hover:bg-slate-50 transition-colors">
                Lưu bản nháp
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}
