import { ArrowDownLeft, ArrowUpRight, PencilLine, CheckCircle2, Clock } from 'lucide-react'
import type { TransactionStatus, TransactionType } from '@/types/savings'

export function TransactionTypeBadge({ type, edited }: { type: TransactionType; edited?: boolean }) {
  if (edited) {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-xs bg-audit-subtle px-2 py-0.5 text-[0.75rem] font-medium leading-[1.2] text-on-audit-subtle">
        <PencilLine className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>{type} · Diedit</span>
      </span>
    )
  }

  if (type === 'Setor') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-xs bg-deposit-subtle px-2 py-0.5 text-[0.75rem] font-medium leading-[1.2] text-on-deposit-subtle">
        <ArrowDownLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>Setor</span>
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-xs bg-withdrawal-subtle px-2 py-0.5 text-[0.75rem] font-medium leading-[1.2] text-on-withdrawal-subtle">
      <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>Tarik</span>
    </span>
  )
}

export function CashStatusBadge({ status }: { status: TransactionStatus }) {
  if (status === 'Diterima') {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-outline bg-surface px-2 py-0.5 text-[0.75rem] font-medium leading-[1.2] text-on-deposit-subtle">
        <CheckCircle2 className="h-3 w-3 shrink-0 text-deposit" aria-hidden="true" />
        <span>Diterima</span>
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-outline bg-surface px-2 py-0.5 text-[0.75rem] font-medium leading-[1.2] text-on-audit-subtle">
      <Clock className="h-3 w-3 shrink-0 text-audit" aria-hidden="true" />
      <span>Menunggu</span>
    </span>
  )
}
