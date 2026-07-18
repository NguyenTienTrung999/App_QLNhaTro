import React, { useState, useEffect } from 'react'
import { FileText, Calculator } from 'lucide-react'
import { InvoicesView } from './InvoicesView'
import { BillingCalculatorView } from './BillingCalculatorView'

interface DebtsManagementViewProps {
  preselectedTenantId?: string | null
  onClearPreselected?: () => void
  preselectedInvoiceId?: string | null
  onClearInvoice?: () => void
}

export const DebtsManagementView: React.FC<DebtsManagementViewProps> = ({
  preselectedTenantId,
  onClearPreselected,
  preselectedInvoiceId,
  onClearInvoice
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
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-lg md:text-3xl font-extrabold text-[#1D3557] tracking-tight">
            {subTab === 'list' ? 'Danh sách Hóa đơn & Công nợ' : 'Lập hóa đơn mới'}
          </h2>
          <p className="text-[10px] md:text-sm text-slate-500 mt-0.5 leading-relaxed">
            {subTab === 'list' 
              ? 'Hệ thống lưu trữ hóa đơn phân tầng: Nóng (Hiện hành), Ấm (Lịch sử), Lạnh (Lưu trữ nén)' 
              : 'Tính toán tiền phòng, điện nước và lập hóa đơn mới cho khách thuê'}
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex bg-[#F3F4FD] p-1 rounded-xl text-xs font-bold w-full sm:w-auto border border-[#E1E2EC]/40 shrink-0">
          <button
            onClick={() => {
              setSubTab('list')
              onClearPreselected?.()
            }}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg transition-all ${
              subTab === 'list'
                ? 'bg-[#1D3557] text-white shadow-sm'
                : 'text-[#49454F] hover:text-[#1C1B1F]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span className="text-[10px] md:text-xs">Danh sách Công nợ</span>
          </button>
          <button
            onClick={() => setSubTab('create')}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg transition-all ${
              subTab === 'create'
                ? 'bg-[#1D3557] text-white shadow-sm'
                : 'text-[#49454F] hover:text-[#1C1B1F]'
            }`}
          >
            <Calculator className="h-3.5 w-3.5" />
            <span className="text-[10px] md:text-xs">Lập hóa đơn</span>
          </button>
        </div>
      </div>

      {/* Render sub view */}
      <div className="animate-fadeIn">
        {subTab === 'list' ? (
          <InvoicesView preselectedInvoiceId={preselectedInvoiceId} onClearInvoice={onClearInvoice} />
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
