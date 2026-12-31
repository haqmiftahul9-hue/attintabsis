import { ArrowDownLeft, ArrowUpRight, PencilLine, CheckCircle2, Clock } from 'lucide-react'
import type { TransactionStatus, TransactionType } from '@/types/savings'

export function TransactionTypeBadge({ type, edited }: { type: TransactionType; edited?: boolean }) {
  if (edited) {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-audit-subtle px-2.5 py-1 text-[0.6875rem] font-bold leading-[1.1] text-on-audit-subtle">
        <PencilLine className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>{type} · Diedit</span>
      </span>
    )
  }

  if (type === 'Setor') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-deposit-subtle px-2.5 py-1 text-[0.6875rem] font-bold leading-[1.1] text-on-deposit-subtle">
        <ArrowDownLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>Setor</span>
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-withdrawal-subtle px-2.5 py-1 text-[0.6875rem] font-bold leading-[1.1] text-on-withdrawal-subtle">
      <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>Tarik</span>
    </span>
  )
}

export function CashStatusBadge({ status }: { status: TransactionStatus }) {
  if (status === 'Diterima') {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-1 text-[0.6875rem] font-bold leading-[1.1] text-emerald-700">
        <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600" aria-hidden="true" />
        <span>Diterima</span>
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-1 text-[0.6875rem] font-bold leading-[1.1] text-amber-700">
      <Clock className="h-3 w-3 shrink-0 text-amber-600" aria-hidden="true" />
      <span>Menunggu</span>
    </span>
  )
}
