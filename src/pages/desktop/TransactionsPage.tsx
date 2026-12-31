import { useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Clock, PencilLine, Plus } from 'lucide-react'
import { TransactionTable } from '@/components/ui/TransactionTable'
import { EditTransactionSheet } from '@/components/ui/EditTransactionSheet'
import { useAuth } from '@/context/AuthContext'
import { useSavings } from '@/context/SavingsContext'
import { formatRupiah } from '@/lib/format'
import type { Transaction, TransactionType } from '@/types/savings'

interface TransactionsPageProps {
  onOpenNewTx: (type: TransactionType) => void
  onPrintReceipt: (tx: Transaction) => void
}

export function TransactionsPage({ onOpenNewTx, onPrintReceipt }: TransactionsPageProps) {
  const { profile } = useAuth()
  const actorName = profile?.displayName ?? 'Admin Tata Usaha'
  const { state, todayDeposits, todayWithdrawals, pendingTransactions } = useSavings()
  const [editingTx, setEditingTx] = useState<Transaction | null>(null)

  const editedCount = state.transactions.filter((t) => t.edited).length

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[1.5rem] font-bold tracking-tight text-slate-900">
            Transaksi Harian
          </h1>
          <p className="mt-0.5 text-[0.875rem] text-slate-500">
            Seluruh arus setoran dan penarikan siswa beserta status verifikasi kas fisik.
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          <button
            type="button"
            onClick={() => onOpenNewTx('Setor')}
            className="press-scale inline-flex h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-4 text-[0.8125rem] font-bold text-slate-700 hover:bg-slate-50 sm:flex-none"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            Input Setoran
          </button>
          <button
            type="button"
            onClick={() => onOpenNewTx('Tarik')}
            className="press-scale inline-flex h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#4c0519] px-5 text-[0.8125rem] font-bold text-white shadow-lg shadow-rose-900/15 hover:bg-[#3d0414] sm:flex-none"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            Penarikan Dana
          </button>
        </div>
      </header>

      <section aria-label="Ringkasan transaksi" className="kpi-grid--compact">
        <article className="kpi-card--compact">
          <header className="kpi-card__header">
            <h2 className="text-[0.75rem] font-medium leading-[1.35] text-on-surface-muted">Masuk Hari Ini</h2>
            <ArrowDownLeft className="mt-0.5 h-3.5 w-3.5 shrink-0 text-on-deposit-subtle" aria-hidden="true" />
          </header>
          <p className="kpi-card__value text-on-deposit-subtle">
            {formatRupiah(todayDeposits, { signed: true })}
          </p>
        </article>
        <article className="kpi-card--compact">
          <header className="kpi-card__header">
            <h2 className="text-[0.75rem] font-medium leading-[1.35] text-on-surface-muted">Keluar Hari Ini</h2>
            <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-on-withdrawal-subtle" aria-hidden="true" />
          </header>
          <p className="kpi-card__value text-on-withdrawal-subtle">
            {formatRupiah(-todayWithdrawals, { signed: true })}
          </p>
        </article>
        <article className="kpi-card--compact">
          <header className="kpi-card__header">
            <h2 className="text-[0.75rem] font-medium leading-[1.35] text-on-surface-muted">Menunggu Verifikasi</h2>
            <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
          </header>
          <p className="kpi-card__value text-on-surface">
            {pendingTransactions.length} transaksi
          </p>
        </article>
        <article className="kpi-card--compact">
          <header className="kpi-card__header">
            <h2 className="text-[0.75rem] font-medium leading-[1.35] text-on-surface-muted">Riwayat Dikoreksi</h2>
            <PencilLine className="mt-0.5 h-3.5 w-3.5 shrink-0 text-on-audit-subtle" aria-hidden="true" />
          </header>
          <p className="kpi-card__value text-on-audit-subtle">
            {editedCount} transaksi
          </p>
        </article>
      </section>

      <TransactionTable
        title="Daftar Transaksi"
        showStatusFilter
        actorName={actorName}
        onEdit={(tx) => setEditingTx(tx)}
        onPrintReceipt={onPrintReceipt}
      />

      <EditTransactionSheet
        transaction={editingTx}
        variant="modal"
        actorName={actorName}
        actorRole="Admin TU"
        onClose={() => setEditingTx(null)}
      />
    </>
  )
}
