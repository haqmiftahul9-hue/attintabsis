import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Wallet, ArrowDownLeft, ArrowUpRight, Clock } from 'lucide-react'
import { TrendChart } from '@/components/ui/TrendChart'
import { TransactionTable } from '@/components/ui/TransactionTable'
import { EditTransactionSheet } from '@/components/ui/EditTransactionSheet'
import { useSavings } from '@/context/SavingsContext'
import { formatRupiah, formatTimeWib } from '@/lib/format'
import type { Transaction } from '@/types/savings'

interface DashboardPageProps {
  onPrintReceipt: (tx: Transaction) => void
}

export function DashboardPage({ onPrintReceipt }: DashboardPageProps) {
  const {
    state,
    totalSchoolBalance,
    todayDeposits,
    todayWithdrawals,
    todayWithdrawalCount,
    activeClassCountToday,
    pendingCashAmount,
    pendingTransactions,
    unreadAuditCount,
  } = useSavings()

  const [editingTx, setEditingTx] = useState<Transaction | null>(null)
  const latestAudits = state.auditLogs.slice(0, 3)
  const activeStudentCount = state.students.filter((s) => s.active).length

  return (
    <>
      <h1 className="sr-only-clean">Dashboard Tabungan Siswa</h1>

      {/* Row 1: 4-Column KPI Grid */}
      <section aria-label="Ringkasan Keuangan Hari Ini" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* KPI 1 */}
        <article className="flex h-full flex-col justify-between gap-3 rounded-md border border-outline bg-surface-card p-4">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-[0.75rem] font-medium text-on-surface-muted">Total Saldo Aktif Sekolah</h2>
            <Wallet className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          </header>
          <div className="flex flex-col gap-1">
            <p className="text-[1.5rem] font-bold leading-[1.2] tracking-[-0.025em] text-on-surface tabular-nums">
              {formatRupiah(totalSchoolBalance)}
            </p>
            <p className="text-[0.75rem] font-medium text-on-surface-muted tabular-nums">
              {activeStudentCount} siswa aktif • {state.classes.length} kelas
            </p>
          </div>
        </article>

        {/* KPI 2 */}
        <article className="flex h-full flex-col justify-between gap-3 rounded-md border border-outline bg-surface-card p-4">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-[0.75rem] font-medium text-on-surface-muted">Setoran Hari Ini</h2>
            <ArrowDownLeft className="h-4 w-4 shrink-0 text-on-deposit-subtle" aria-hidden="true" />
          </header>
          <div className="flex flex-col gap-1">
            <p className="text-[1.5rem] font-bold leading-[1.2] tracking-[-0.025em] text-on-deposit-subtle tabular-nums">
              {formatRupiah(todayDeposits, { signed: true })}
            </p>
            <p className="text-[0.75rem] text-on-surface-muted tabular-nums">
              {activeClassCountToday} kelas aktif hari ini
            </p>
          </div>
        </article>

        {/* KPI 3 */}
        <article className="flex h-full flex-col justify-between gap-3 rounded-md border border-outline bg-surface-card p-4">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-[0.75rem] font-medium text-on-surface-muted">Penarikan Hari Ini</h2>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-on-withdrawal-subtle" aria-hidden="true" />
          </header>
          <div className="flex flex-col gap-1">
            <p className="text-[1.5rem] font-bold leading-[1.2] tracking-[-0.025em] text-on-withdrawal-subtle tabular-nums">
              {formatRupiah(-todayWithdrawals, { signed: true })}
            </p>
            <p className="text-[0.75rem] text-on-surface-muted tabular-nums">
              {todayWithdrawalCount} transaksi hari ini
            </p>
          </div>
        </article>

        {/* KPI 4 */}
        <article className="flex h-full flex-col justify-between gap-3 rounded-md border border-outline bg-surface-card p-4">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-[0.75rem] font-medium text-on-surface-muted">Kas Fisik Belum Verifikasi</h2>
            <Clock className="h-4 w-4 shrink-0 text-on-audit-subtle" aria-hidden="true" />
          </header>
          <div className="flex flex-col gap-1">
            <p className="text-[1.5rem] font-bold leading-[1.2] tracking-[-0.025em] text-on-surface tabular-nums">
              {formatRupiah(pendingCashAmount)}
            </p>
            <Link
              to="/rekonsiliasi"
              className="link-underline inline-flex w-fit items-center text-[0.75rem] font-semibold text-on-surface hover:underline"
            >
              {pendingTransactions.length > 0
                ? `Verifikasi (${pendingTransactions.length} item)`
                : 'Semua kas terverifikasi'}
            </Link>
          </div>
        </article>
      </section>

      {/* Row 2: 2-Column Asymmetric Split (8 cols / 4 cols) */}
      <section aria-label="Grafik Tren dan Audit Trail" className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-8">
          <TrendChart />
        </div>

        <article className="flex h-full flex-col justify-between gap-3 rounded-md border border-outline bg-surface-card p-4 xl:col-span-4">
          <header className="flex items-center justify-between gap-2 border-b border-outline pb-2.5">
            <h2 className="text-[0.875rem] font-semibold tracking-[-0.01em] text-on-surface">
              Pantauan Log Edit Terbaru
            </h2>
            {unreadAuditCount > 0 ? (
              <span className="inline-flex shrink-0 items-center rounded-xs bg-audit-subtle px-2 py-0.5 text-[0.75rem] font-medium text-on-audit-subtle tabular-nums">
                {unreadAuditCount} Baru
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center rounded-xs bg-surface-muted px-2 py-0.5 text-[0.75rem] font-medium text-on-surface-muted">
                Ditinjau
              </span>
            )}
          </header>

          <div className="flex flex-1 flex-col divide-y divide-outline">
            {latestAudits.length === 0 ? (
              <p className="py-6 text-center text-[0.75rem] text-muted">
                Belum ada koreksi atau penghapusan transaksi.
              </p>
            ) : (
              latestAudits.map((log) => (
              <div key={log.id} className="flex flex-col gap-1.5 py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[0.75rem] font-semibold text-on-surface">
                    {log.actorName}{' '}
                    <span className="ml-1 rounded-xs bg-surface-muted px-1.5 py-0.5 font-mono text-[0.75rem] font-normal text-on-surface-muted">
                      {log.className}
                    </span>
                  </span>
                  <span className="shrink-0 text-[0.75rem] text-muted tabular-nums">
                    {formatTimeWib(log.createdAt)}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[0.8125rem] tabular-nums">
                  {log.action === 'delete' ? (
                    <>
                      <span className="rounded-xs bg-withdrawal-subtle px-1.5 py-0.5 text-[0.75rem] font-medium text-on-withdrawal-subtle">
                        Dihapus
                      </span>
                      <span className="text-muted line-through">{formatRupiah(log.previousAmount)}</span>
                    </>
                  ) : (
                    <>
                      <span className="text-muted line-through">{formatRupiah(log.previousAmount)}</span>
                      <span className="text-muted" aria-hidden="true">
                        →
                      </span>
                      <span className="font-semibold text-on-surface">{formatRupiah(log.newAmount)}</span>
                    </>
                  )}
                </div>
                <p className="text-[0.75rem] text-on-surface-muted">
                  Alasan: {log.reason}
                </p>
              </div>
            ))
            )}
          </div>

          <footer className="flex items-center justify-between border-t border-outline pt-2.5">
            <span className="text-[0.75rem] text-muted">Tercatat otomatis</span>
            <Link
              to="/log-audit"
              className="link-underline text-[0.75rem] font-semibold text-on-surface hover:underline"
            >
              Lihat semua log
            </Link>
          </footer>
        </article>
      </section>

      {/* Row 3: Full-Width Real-time Transactions Table */}
      <TransactionTable
        title="Rekap & Transaksi Terbaru"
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
