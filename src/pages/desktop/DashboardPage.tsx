import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Wallet, ArrowDownLeft, ArrowUpRight, Clock } from 'lucide-react'
import { TrendChart } from '@/components/ui/TrendChart'
import { TransactionTable } from '@/components/ui/TransactionTable'
import { EditTransactionSheet } from '@/components/ui/EditTransactionSheet'
import { useAuth } from '@/context/AuthContext'
import { useSavings } from '@/context/SavingsContext'
import { formatRupiah, formatTimeWib } from '@/lib/format'
import type { Transaction } from '@/types/savings'

interface DashboardPageProps {
  onPrintReceipt: (tx: Transaction) => void
}

export function DashboardPage({ onPrintReceipt }: DashboardPageProps) {
  const { profile } = useAuth()
  const actorName = profile?.displayName ?? 'Admin Tata Usaha'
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

      {/* Row 1: 4-Column KPI Grid with Subgrid Baseline Alignment */}
      <section aria-label="Ringkasan Keuangan Hari Ini" className="kpi-grid">
        {/* KPI 1 */}
        <article className="kpi-card">
          <header className="kpi-card__header">
            <h2 className="text-[0.75rem] font-medium leading-[1.35] text-on-surface-muted">
              Total Saldo Aktif Sekolah
            </h2>
            <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          </header>
          <p className="kpi-card__value text-on-surface">
            {formatRupiah(totalSchoolBalance)}
          </p>
          <p className="kpi-card__meta font-medium text-on-surface-muted tabular-nums">
            {activeStudentCount} siswa aktif · {state.classes.length} kelas
          </p>
        </article>

        {/* KPI 2 */}
        <article className="kpi-card">
          <header className="kpi-card__header">
            <h2 className="text-[0.75rem] font-medium leading-[1.35] text-on-surface-muted">
              Setoran Hari Ini
            </h2>
            <ArrowDownLeft className="mt-0.5 h-4 w-4 shrink-0 text-on-deposit-subtle" aria-hidden="true" />
          </header>
          <p className="kpi-card__value text-on-deposit-subtle">
            {formatRupiah(todayDeposits, { signed: true })}
          </p>
          <p className="kpi-card__meta text-on-surface-muted tabular-nums">
            {activeClassCountToday} kelas aktif hari ini
          </p>
        </article>

        {/* KPI 3 */}
        <article className="kpi-card">
          <header className="kpi-card__header">
            <h2 className="text-[0.75rem] font-medium leading-[1.35] text-on-surface-muted">
              Penarikan Hari Ini
            </h2>
            <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-on-withdrawal-subtle" aria-hidden="true" />
          </header>
          <p className="kpi-card__value text-on-withdrawal-subtle">
            {formatRupiah(-todayWithdrawals, { signed: true })}
          </p>
          <p className="kpi-card__meta text-on-surface-muted tabular-nums">
            {todayWithdrawalCount} transaksi hari ini
          </p>
        </article>

        {/* KPI 4 */}
        <article className="kpi-card">
          <header className="kpi-card__header">
            <h2 className="text-[0.75rem] font-medium leading-[1.35] text-on-surface-muted">
              Kas Fisik Belum Verifikasi
            </h2>
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-on-audit-subtle" aria-hidden="true" />
          </header>
          <p className="kpi-card__value text-on-surface">
            {formatRupiah(pendingCashAmount)}
          </p>
          <div className="kpi-card__meta">
            <Link
              to="/rekonsiliasi"
              className="link-underline inline-flex w-fit items-center font-semibold text-on-surface hover:underline"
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

        <article className="flex h-full min-w-0 flex-col justify-between gap-3 rounded-md border border-outline bg-surface-card p-4 xl:col-span-4">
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
              <p className="flex flex-1 items-center justify-center py-8 text-center text-[0.75rem] text-muted">
                Belum ada koreksi atau penghapusan transaksi.
              </p>
            ) : (
              latestAudits.map((log) => (
              <div key={log.id} className="flex flex-col gap-1.5 py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span className="text-[0.75rem] font-semibold text-on-surface">
                      {log.actorName}
                    </span>
                    <span className="class-badge">{log.className}</span>
                  </div>
                  <span className="shrink-0 whitespace-nowrap text-[0.75rem] text-muted tabular-nums">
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
