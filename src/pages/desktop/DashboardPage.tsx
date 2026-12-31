import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  PlusCircle,
  FileCheck2,
  TrendingUp,
  ChevronRight,
  PencilLine,
  Trash2,
} from 'lucide-react'
import { TrendChart } from '@/components/ui/TrendChart'
import { TransactionTable } from '@/components/ui/TransactionTable'
import { EditTransactionSheet } from '@/components/ui/EditTransactionSheet'
import { useAuth } from '@/context/AuthContext'
import { useSavings } from '@/context/SavingsContext'
import { formatRupiah, formatTimeWib } from '@/lib/format'
import type { Transaction, TransactionType } from '@/types/savings'

interface DashboardPageProps {
  onOpenNewTx?: (type: TransactionType) => void
  onPrintReceipt: (tx: Transaction) => void
}

export function DashboardPage({ onOpenNewTx, onPrintReceipt }: DashboardPageProps) {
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
  const totalClassCount = state.classes.length
  const participationPct =
    totalClassCount > 0 ? Math.min(100, Math.round((activeClassCountToday / totalClassCount) * 100)) : 0

  return (
    <>
      {/* Page Intro & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[1.5rem] font-bold tracking-tight text-slate-900">
            Ringkasan Keuangan Sekolah
          </h1>
          <p className="mt-0.5 text-[0.875rem] text-slate-500">
            Pantau arus setoran, penarikan, rekonsiliasi kas, dan log audit secara real-time.
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          {onOpenNewTx && (
            <button
              type="button"
              onClick={() => onOpenNewTx('Setor')}
              className="press-scale inline-flex h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#4c0519] px-5 text-[0.8125rem] font-bold text-white shadow-lg shadow-rose-900/15 transition-all hover:bg-[#3d0414] sm:flex-none"
            >
              <PlusCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Input Setoran Baru</span>
            </button>
          )}
          <Link
            to="/rekonsiliasi"
            className="press-scale inline-flex h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-5 text-[0.8125rem] font-bold text-slate-700 transition-all hover:bg-slate-50 sm:flex-none"
          >
            <FileCheck2 className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            <span>Rekonsiliasi Kas</span>
          </Link>
        </div>
      </div>

      {/* Row 1: 4-Column KPI Grid with Subgrid Alignment & Featured Burgundy Card */}
      <section aria-label="Ringkasan Keuangan Hari Ini" className="kpi-grid">
        {/* KPI 1 — Featured Burgundy Card */}
        <article className="kpi-card kpi-card--featured relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-10 -right-10 h-32 w-32 rounded-full bg-rose-400/15 blur-2xl"
          />
          <header className="kpi-card__header relative z-10">
            <h2 className="text-[0.6875rem] font-bold uppercase tracking-widest text-rose-200/80">
              Total Saldo Aktif Sekolah
            </h2>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
              <Wallet className="h-4 w-4" aria-hidden="true" />
            </div>
          </header>
          <p className="kpi-card__value relative z-10 text-white">
            {formatRupiah(totalSchoolBalance)}
          </p>
          <div className="kpi-card__meta relative z-10 flex flex-col gap-2">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-rose-300 transition-all duration-300"
                style={{ width: `${participationPct}%` }}
              />
            </div>
            <p className="font-medium text-rose-100/85 tabular-nums">
              {activeStudentCount} siswa aktif · {totalClassCount} kelas
            </p>
          </div>
        </article>

        {/* KPI 2 */}
        <article className="kpi-card">
          <header className="kpi-card__header">
            <h2 className="text-[0.6875rem] font-bold uppercase tracking-widest text-slate-400">
              Setoran Hari Ini
            </h2>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
            </div>
          </header>
          <p className="kpi-card__value text-on-deposit-subtle">
            {formatRupiah(todayDeposits, { signed: true })}
          </p>
          <p className="kpi-card__meta inline-flex items-center gap-1.5 font-semibold text-emerald-600 tabular-nums">
            <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{activeClassCountToday} kelas aktif hari ini</span>
          </p>
        </article>

        {/* KPI 3 */}
        <article className="kpi-card">
          <header className="kpi-card__header">
            <h2 className="text-[0.6875rem] font-bold uppercase tracking-widest text-slate-400">
              Penarikan Hari Ini
            </h2>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </div>
          </header>
          <p className="kpi-card__value text-on-withdrawal-subtle">
            {formatRupiah(-todayWithdrawals, { signed: true })}
          </p>
          <p className="kpi-card__meta font-semibold text-slate-500 tabular-nums">
            {todayWithdrawalCount} transaksi hari ini
          </p>
        </article>

        {/* KPI 4 */}
        <article className="kpi-card">
          <header className="kpi-card__header">
            <h2 className="text-[0.6875rem] font-bold uppercase tracking-widest text-slate-400">
              Kas Belum Verifikasi
            </h2>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </div>
          </header>
          <p className="kpi-card__value text-slate-900">
            {formatRupiah(pendingCashAmount)}
          </p>
          <div className="kpi-card__meta">
            <Link
              to="/rekonsiliasi"
              className={`link-underline inline-flex w-fit items-center gap-1 font-bold hover:underline ${
                pendingTransactions.length > 0 ? 'text-amber-700' : 'text-emerald-600'
              }`}
            >
              <span>
                {pendingTransactions.length > 0
                  ? `Verifikasi (${pendingTransactions.length} item)`
                  : 'Semua kas terverifikasi'}
              </span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </Link>
          </div>
        </article>
      </section>

      {/* Row 2: 2-Column Asymmetric Split (8 cols / 4 cols) */}
      <section aria-label="Grafik Tren dan Audit Trail" className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-8">
          <TrendChart />
        </div>

        <article className="card-shadow flex h-full min-w-0 flex-col justify-between gap-5 rounded-[32px] border border-slate-100 bg-white p-6 xl:col-span-4">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-[0.6875rem] font-bold uppercase tracking-widest text-slate-400">
              Pantauan Log Edit Terbaru
            </h2>
            {unreadAuditCount > 0 ? (
              <span className="inline-flex shrink-0 items-center rounded-lg bg-rose-50 px-2.5 py-1 text-[0.6875rem] font-bold text-rose-600 tabular-nums">
                {unreadAuditCount} Baru
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center rounded-lg bg-emerald-50 px-2.5 py-1 text-[0.6875rem] font-bold text-emerald-600">
                Ditinjau
              </span>
            )}
          </header>

          <div className="flex flex-1 flex-col gap-3.5">
            {latestAudits.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 py-10 text-center">
                <p className="text-[0.8125rem] font-medium text-slate-500">
                  Belum ada koreksi atau penghapusan transaksi.
                </p>
              </div>
            ) : (
              latestAudits.map((log) => {
                const isDelete = log.action === 'delete'
                return (
                  <div
                    key={log.id}
                    className="flex flex-col gap-2 rounded-2xl border border-slate-100 bg-[#F9F9FB] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            isDelete ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-600'
                          }`}
                        >
                          {isDelete ? (
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <PencilLine className="h-4 w-4" aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[0.8125rem] font-bold text-slate-900">
                            {log.actorName}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span className="text-[0.6875rem] font-semibold text-slate-500">
                              Kelas {log.className}
                            </span>
                            <span className="text-slate-300" aria-hidden="true">
                              •
                            </span>
                            <span className="whitespace-nowrap text-[0.6875rem] text-slate-400 tabular-nums">
                              {formatTimeWib(log.createdAt)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pl-[2.875rem] text-[0.8125rem] tabular-nums">
                      {isDelete ? (
                        <>
                          <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[0.6875rem] font-bold text-rose-600">
                            Dihapus
                          </span>
                          <span className="text-slate-400 line-through">
                            {formatRupiah(log.previousAmount)}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-slate-400 line-through">
                            {formatRupiah(log.previousAmount)}
                          </span>
                          <span className="text-slate-400" aria-hidden="true">
                            →
                          </span>
                          <span className="font-bold text-slate-900">
                            {formatRupiah(log.newAmount)}
                          </span>
                        </>
                      )}
                    </div>

                    <p className="pl-[2.875rem] text-[0.75rem] text-slate-500">
                      Alasan: {log.reason}
                    </p>
                  </div>
                )
              })
            )}
          </div>

          <Link
            to="/log-audit"
            className="flex w-full items-center justify-center rounded-xl bg-slate-50 py-3 text-[0.75rem] font-bold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            Lihat Semua Log Edit &amp; Audit
          </Link>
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
