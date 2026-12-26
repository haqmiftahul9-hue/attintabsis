import { useState } from 'react'
import { Plus } from 'lucide-react'
import { TransactionTable } from '@/components/ui/TransactionTable'
import { EditTransactionSheet } from '@/components/ui/EditTransactionSheet'
import { useSavings } from '@/context/SavingsContext'
import { formatRupiah } from '@/lib/format'
import type { Transaction, TransactionType } from '@/types/savings'

interface TransactionsPageProps {
  onOpenNewTx: (type: TransactionType) => void
  onPrintReceipt: (tx: Transaction) => void
}

export function TransactionsPage({ onOpenNewTx, onPrintReceipt }: TransactionsPageProps) {
  const { state, todayDeposits, todayWithdrawals, pendingTransactions } = useSavings()
  const [editingTx, setEditingTx] = useState<Transaction | null>(null)

  const editedCount = state.transactions.filter((t) => t.edited).length

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.125rem] font-semibold tracking-[-0.02em] text-on-surface">
            Transaksi Harian
          </h1>
          <p className="mt-0.5 text-[0.8125rem] text-on-surface-muted">
            Seluruh arus setoran dan penarikan siswa beserta status verifikasi kas fisik.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenNewTx('Setor')}
            className="press-scale inline-flex h-9 items-center gap-1.5 rounded-sm border border-outline bg-surface-card px-3 text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Input Setoran
          </button>
          <button
            type="button"
            onClick={() => onOpenNewTx('Tarik')}
            className="press-scale inline-flex h-9 items-center gap-1.5 rounded-sm bg-primary px-3 text-[0.8125rem] font-semibold text-on-primary hover:bg-primary-hover"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Penarikan Dana
          </button>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-md border border-outline bg-surface-card p-3.5">
          <p className="text-[0.75rem] text-on-surface-muted">Masuk Hari Ini</p>
          <p className="mt-1 text-[1.125rem] font-bold text-on-deposit-subtle tabular-nums">
            {formatRupiah(todayDeposits, { signed: true })}
          </p>
        </div>
        <div className="rounded-md border border-outline bg-surface-card p-3.5">
          <p className="text-[0.75rem] text-on-surface-muted">Keluar Hari Ini</p>
          <p className="mt-1 text-[1.125rem] font-bold text-on-withdrawal-subtle tabular-nums">
            {formatRupiah(-todayWithdrawals, { signed: true })}
          </p>
        </div>
        <div className="rounded-md border border-outline bg-surface-card p-3.5">
          <p className="text-[0.75rem] text-on-surface-muted">Menunggu Verifikasi</p>
          <p className="mt-1 text-[1.125rem] font-bold text-on-surface tabular-nums">
            {pendingTransactions.length} transaksi
          </p>
        </div>
        <div className="rounded-md border border-outline bg-surface-card p-3.5">
          <p className="text-[0.75rem] text-on-surface-muted">Riwayat Dikoreksi</p>
          <p className="mt-1 text-[1.125rem] font-bold text-on-audit-subtle tabular-nums">
            {editedCount} transaksi
          </p>
        </div>
      </section>

      <TransactionTable
        title="Daftar Transaksi"
        showStatusFilter
        onEdit={(tx) => setEditingTx(tx)}
        onPrintReceipt={onPrintReceipt}
      />

      <EditTransactionSheet
        transaction={editingTx}
        variant="modal"
        actorName="Ibu Ratna"
        actorRole="Admin TU"
        onClose={() => setEditingTx(null)}
      />
    </>
  )
}
