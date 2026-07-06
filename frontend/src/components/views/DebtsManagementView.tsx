import React, { useState, useEffect } from 'react'
import { FileText, Calculator } from 'lucide-react'
import { InvoicesView } from './InvoicesView'
import { BillingCalculatorView } from './BillingCalculatorView'

interface DebtsManagementViewProps {
  preselectedTenantId?: string | null
  onClearPreselected?: () => void
}

export const DebtsManagementView: React.FC<DebtsManagementViewProps> = ({
  preselectedTenantId,
  onClearPreselected
}) => {
  const [subTab, setSubTab] = useState<'list' | 'create'>('list')

  useEffect(() => {
    if (preselectedTenantId) {
      setSubTab('create')
    }
  }, [preselectedTenantId])

  return (
    <div className="space-y-6">
      {/* Header Row: Title & Sub-Tab Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <h2 className="text-3xl font-extrabold text-[#1D3557] tracking-tight">
            {subTab === 'list' ? 'Danh sách Hóa đơn & Công nợ' : 'Lập hóa đơn mới'}
          </h2>
          <p className="text-slate-500 mt-1">
            {subTab === 'list' 
              ? 'Hệ thống lưu trữ hóa đơn phân tầng: Nóng (Hiện hành), Ấm (Lịch sử), Lạnh (Lưu trữ nén)' 
              : 'Tính toán tiền phòng, điện nước và lập hóa đơn mới cho khách thuê'}
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex bg-[#F3F4FD] p-1 rounded-2xl text-xs font-bold w-full sm:w-auto inline-flex border border-[#E1E2EC]/40 shrink-0">
          <button
            onClick={() => {
              setSubTab('list')
              onClearPreselected?.()
            }}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl transition-all ${
              subTab === 'list'
                ? 'bg-[#1D3557] text-white shadow-sm'
                : 'text-[#49454F] hover:text-[#1C1B1F]'
            }`}
          >
            <FileText className="h-4 w-4" />
            Danh sách hóa đơn & Công nợ
          </button>
          <button
            onClick={() => setSubTab('create')}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl transition-all ${
              subTab === 'create'
                ? 'bg-[#1D3557] text-white shadow-sm'
                : 'text-[#49454F] hover:text-[#1C1B1F]'
            }`}
          >
            <Calculator className="h-4 w-4" />
            Lập hóa đơn mới
          </button>
        </div>
      </div>

      {/* Render sub view */}
      <div className="animate-fadeIn">
        {subTab === 'list' ? (
          <InvoicesView />
        ) : (
          <BillingCalculatorView
            preselectedTenantId={preselectedTenantId}
            onClearPreselected={onClearPreselected}
          />
        )}
      </div>
    </div>
  )
}
