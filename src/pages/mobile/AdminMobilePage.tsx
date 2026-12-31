import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Monitor,
  LayoutGrid,
  Plus,
  Download,
  Check,
  ChevronRight,
  Trash2,
  Search,
  Loader2,
  LogOut,
  AlertCircle,
  RefreshCw,
} from 'lucide-react'
import { TransactionModal } from '@/components/ui/TransactionModal'
import { EditTransactionSheet } from '@/components/ui/EditTransactionSheet'
import { DeleteTransactionDialog } from '@/components/ui/DeleteTransactionDialog'
import { ReceiptDialog } from '@/components/ui/ReceiptDialog'
import { StudentLedgerDialog } from '@/components/ui/StudentLedgerDialog'
import { Pagination, DEFAULT_PAGE_SIZE } from '@/components/ui/Pagination'
import { CashStatusBadge, TransactionTypeBadge } from '@/components/ui/StatusBadge'
import { useAuth } from '@/context/AuthContext'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import { ADMIN_MOBILE_MORE_GROUPS, ADMIN_MOBILE_PRIMARY_ITEMS } from '@/lib/adminNav'
import { exportAllTransactionsWorkbook } from '@/lib/excelExport'
import {
  formatDateKeyShort,
  formatMonthKey,
  formatRelativeTime,
  formatRupiah,
  formatTimeWib,
  getTransactionDateKey,
} from '@/lib/format'
import type { Student, Transaction, TransactionType } from '@/types/savings'

type AdminTab = 'beranda' | 'transaksi' | 'log-edit' | 'lainnya'

export function AdminMobilePage() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  const actorName = profile?.displayName ?? 'Admin Tata Usaha'
  const {
    state,
    loading,
    error,
    refresh,
    totalSchoolBalance,
    todayDeposits,
    todayWithdrawals,
    unreadAuditCount,
    acknowledgeAudit,
    verifyTransaction,
  } = useSavings()
  const { notify } = useToast()

  const handleLogout = async () => {
    await signOut()
    notify({
      message: profile ? 'Berhasil keluar dari akun' : 'Menuju halaman login',
      tone: 'info',
    })
    navigate('/login', { replace: true })
  }

  const [tab, setTab] = useState<AdminTab>('beranda')
  const [txSearch, setTxSearch] = useState('')
  const [classFilter, setClassFilter] = useState<string>('Semua')
  const [monthFilter, setMonthFilter] = useState<string>('Semua')
  const [dateFilter, setDateFilter] = useState<string>('')
  const [txPage, setTxPage] = useState(1)
  const [auditPage, setAuditPage] = useState(1)
  const [txModal, setTxModal] = useState<{ open: boolean; type: TransactionType }>({
    open: false,
    type: 'Setor',
  })
  const [editingTx, setEditingTx] = useState<Transaction | null>(null)
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null)
  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null)
  const [ledgerStudent, setLedgerStudent] = useState<Student | null>(null)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    document.title = 'Portal Tata Usaha — Mode Mobile'
  }, [])

  const recentFeed = state.transactions.slice(0, 4)

  const availableMonths = useMemo(() => {
    const months = new Set<string>()
    for (const tx of state.transactions) {
      months.add(getTransactionDateKey(tx).slice(0, 7))
    }
    return Array.from(months).sort((a, b) => b.localeCompare(a))
  }, [state.transactions])

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase()
    return state.transactions.filter((tx) => {
      const txDate = getTransactionDateKey(tx)
      if (classFilter !== 'Semua' && tx.className !== classFilter) return false
      if (monthFilter !== 'Semua' && !txDate.startsWith(monthFilter)) return false
      if (dateFilter && txDate !== dateFilter) return false
      if (
        q &&
        !tx.studentName.toLowerCase().includes(q) &&
        !tx.studentNis.toLowerCase().includes(q) &&
        !tx.receiptNo.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [state.transactions, classFilter, monthFilter, dateFilter, txSearch])

  const totalTxPages = Math.max(1, Math.ceil(filteredTransactions.length / DEFAULT_PAGE_SIZE))
  const safeTxPage = Math.min(txPage, totalTxPages)
  const pagedTransactions = filteredTransactions.slice(
    (safeTxPage - 1) * DEFAULT_PAGE_SIZE,
    safeTxPage * DEFAULT_PAGE_SIZE,
  )

  const totalAuditPages = Math.max(1, Math.ceil(state.auditLogs.length / DEFAULT_PAGE_SIZE))
  const safeAuditPage = Math.min(auditPage, totalAuditPages)
  const pagedAudits = state.auditLogs.slice(
    (safeAuditPage - 1) * DEFAULT_PAGE_SIZE,
    safeAuditPage * DEFAULT_PAGE_SIZE,
  )

  const handleExportExcel = async () => {
    if (exporting) return
    setExporting(true)
    try {
      const res = await exportAllTransactionsWorkbook(state)
      notify({
        message: 'File Excel (.xlsx) berhasil diunduh',
        description: `${res.filename} (${res.txCount} transaksi).`,
        tone: 'success',
      })
    } catch {
      notify({
        message: 'Gagal mengekspor Excel',
        tone: 'error',
      })
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="min-h-dvh w-full bg-surface-muted sm:py-6">
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-between bg-surface-muted sm:min-h-[52rem] sm:overflow-hidden sm:rounded-lg sm:border sm:border-outline sm:bg-surface">
        {/* TOP HEADER */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-outline bg-surface-card px-4 py-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="truncate text-[0.875rem] font-semibold tracking-[-0.01em] text-on-surface">
              Portal Tata Usaha
            </h1>
            <div className="flex items-center gap-1.5">
              <span
                className={`inline-block h-2 w-2 rounded-full ${error ? 'bg-withdrawal' : loading ? 'bg-audit' : 'bg-deposit'}`}
                aria-hidden="true"
              />
              <span
                className={`text-[0.75rem] font-medium ${error ? 'text-on-withdrawal-subtle' : loading ? 'text-on-audit-subtle' : 'text-on-deposit-subtle'}`}
              >
                {error ? 'Gangguan Koneksi' : loading ? 'Memuat Data…' : 'Sinkronisasi Aktif'}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              to="/"
              aria-label="Buka Portal Desktop"
              title="Buka Portal Desktop"
              className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-outline bg-surface-card text-on-surface-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
            >
              <Monitor className="h-4 w-4" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label="Keluar dari akun"
              title="Keluar"
              className="press-scale inline-flex h-8 items-center justify-center gap-1.5 rounded-sm border border-outline bg-surface-card px-2 text-[0.75rem] font-medium text-on-withdrawal-subtle transition-colors hover:border-withdrawal-border hover:bg-withdrawal-subtle min-[360px]:px-2.5"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden min-[360px]:inline">Keluar</span>
            </button>
          </div>
        </header>

        {/* MAIN CONTENT */}
        <main key={tab} className="view-enter flex flex-1 flex-col gap-3.5 px-4 py-3.5">
          {error && (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-md border border-withdrawal-border bg-withdrawal-subtle px-3.5 py-2.5 text-[0.75rem] text-on-withdrawal-subtle"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>{error}</p>
              </div>
              <button
                type="button"
                onClick={() => void refresh()}
                className="inline-flex h-8 w-fit items-center gap-1.5 rounded-sm border border-withdrawal-border bg-surface-card px-2.5 font-medium text-on-surface"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Coba Lagi</span>
              </button>
            </div>
          )}

          {loading ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2.5 rounded-md border border-outline bg-surface-card px-6 py-16 text-on-surface-muted">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              <p role="status" className="text-[0.8125rem] font-medium">
                Memuat data dari Supabase…
              </p>
            </div>
          ) : (
            <>
          {tab === 'beranda' && (
            <>
              {/* Global School Cash Bento Grid */}
              <section aria-label="Kas Tabungan Sekolah" className="flex flex-col gap-2.5">
                <article className="flex flex-col gap-1 rounded-md border border-outline bg-surface-card p-3.5">
                  <span className="text-[0.75rem] font-medium text-on-surface-muted">
                    Total Kas Tabungan Sekolah
                  </span>
                  <p className="text-[1.5rem] font-bold leading-[1.2] tracking-[-0.025em] text-on-surface tabular-nums">
                    {formatRupiah(totalSchoolBalance)}
                  </p>
                </article>

                <div className="grid grid-cols-2 items-stretch gap-2.5">
                  <article className="flex h-full flex-col gap-1 rounded-md border border-outline bg-surface-card p-3">
                    <span className="text-[0.75rem] text-on-surface-muted">Masuk Hari Ini</span>
                    <p className="text-[0.875rem] font-semibold text-on-deposit-subtle tabular-nums">
                      {formatRupiah(todayDeposits, { signed: true })}
                    </p>
                  </article>

                  <article className="flex h-full flex-col gap-1 rounded-md border border-outline bg-surface-card p-3">
                    <span className="text-[0.75rem] text-on-surface-muted">Penarikan Hari Ini</span>
                    <p className="text-[0.875rem] font-semibold text-on-withdrawal-subtle tabular-nums">
                      {formatRupiah(-todayWithdrawals, { signed: true })}
                    </p>
                  </article>
                </div>
              </section>

              {/* Quick Actions */}
              <section aria-label="Aksi Cepat Admin" className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setTxModal({ open: true, type: 'Setor' })}
                  className="press-scale inline-flex h-10 items-center justify-center gap-1.5 rounded-sm border border-outline bg-surface-card px-3 text-[0.75rem] font-semibold text-on-surface hover:bg-surface"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Input Setoran
                </button>
                <button
                  type="button"
                  onClick={() => setTxModal({ open: true, type: 'Tarik' })}
                  className="press-scale inline-flex h-10 items-center justify-center rounded-sm bg-primary px-3 text-[0.75rem] font-semibold text-on-primary hover:bg-primary-hover"
                >
                  Tarik Tabungan
                </button>
              </section>

              {/* Realtime Transaction Feed */}
              <section aria-label="Aktivitas Terbaru" className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-[0.875rem] font-semibold text-on-surface">Aktivitas Terbaru</h2>
                  <button
                    type="button"
                    onClick={() => setTab('transaksi')}
                    className="text-[0.75rem] font-medium text-on-surface-muted hover:text-on-surface"
                  >
                    Lihat semua
                  </button>
                </div>

                <div className="divide-y divide-outline overflow-hidden rounded-md border border-outline bg-surface-card">
                  {recentFeed.length === 0 ? (
                    <p className="px-3.5 py-6 text-center text-[0.75rem] text-muted">
                      Belum ada transaksi tercatat.
                    </p>
                  ) : (
                    recentFeed.map((tx) => (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => (tx.edited ? setEditingTx(tx) : setReceiptTx(tx))}
                        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-start transition-colors hover:bg-surface"
                      >
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <span className="truncate text-[0.8125rem] font-medium text-on-surface">
                            {tx.edited
                              ? `Edit Nominal | ${tx.actorName} (${tx.className})`
                              : tx.type === 'Tarik'
                                ? `Penarikan | ${tx.actorName}`
                                : `Kelas ${tx.className} | ${tx.actorName}`}
                          </span>
                          {tx.edited && tx.originalAmount ? (
                            <span className="text-[0.75rem] text-on-surface-muted tabular-nums">
                              {formatRupiah(tx.originalAmount)} → {formatRupiah(tx.amount)}
                            </span>
                          ) : (
                            <span
                              className={`truncate text-[0.75rem] font-medium tabular-nums ${
                                tx.type === 'Setor' ? 'text-on-deposit-subtle' : 'text-on-withdrawal-subtle'
                              }`}
                            >
                              {formatRupiah(tx.type === 'Setor' ? tx.amount : -tx.amount, { signed: true })} ({tx.studentName})
                            </span>
                          )}
                        </div>
                        {tx.edited ? (
                          <span className="inline-flex shrink-0 items-center rounded-xs bg-audit-subtle px-2 py-0.5 text-[0.75rem] font-medium text-on-audit-subtle">
                            Diedit
                          </span>
                        ) : (
                          <span className="shrink-0 text-[0.75rem] text-muted tabular-nums">
                            {tx.isToday ? formatRelativeTime(tx.createdAt) : formatDateKeyShort(getTransactionDateKey(tx))}
                          </span>
                        )}
                      </button>
                    ))
                  )}
                </div>
              </section>
            </>
          )}

          {tab === 'transaksi' && (
            <section aria-label="Daftar transaksi" className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[0.875rem] font-semibold text-on-surface">Transaksi Harian</h2>
                <button
                  type="button"
                  onClick={() => setTxModal({ open: true, type: 'Setor' })}
                  className="inline-flex items-center gap-1 rounded-sm bg-primary px-2.5 py-1 text-[0.75rem] font-semibold text-on-primary"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  Tambah
                </button>
              </div>

              <label className="flex items-center rounded-sm border border-outline bg-surface-card px-2.5 py-2 focus-within:border-primary">
                <Search className="mr-2 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={txSearch}
                  onChange={(e) => {
                    setTxSearch(e.target.value)
                    setTxPage(1)
                  }}
                  placeholder="Cari nama, NIS, atau no. struk…"
                  aria-label="Cari transaksi"
                  className="w-full border-0 bg-transparent p-0 text-base text-on-surface placeholder:text-muted focus:outline-none sm:text-[0.75rem]"
                />
              </label>

              {/* Filter per Kelas, Bulan & Tanggal */}
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Filter transaksi per kelas"
                  value={classFilter}
                  onChange={(e) => {
                    setClassFilter(e.target.value)
                    setTxPage(1)
                  }}
                  className="h-9 rounded-sm border border-outline bg-surface-card px-2.5 text-[0.75rem] font-medium text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="Semua">Semua Kelas</option>
                  {state.classes.map((c) => (
                    <option key={c.id} value={c.name}>
                      Kelas {c.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter transaksi per bulan"
                  value={monthFilter}
                  onChange={(e) => {
                    const nextMonth = e.target.value
                    setMonthFilter(nextMonth)
                    if (nextMonth !== 'Semua' && dateFilter && !dateFilter.startsWith(nextMonth)) {
                      setDateFilter('')
                    }
                    setTxPage(1)
                  }}
                  className="h-9 rounded-sm border border-outline bg-surface-card px-2.5 text-[0.75rem] font-medium text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="Semua">Semua Bulan</option>
                  {availableMonths.map((ym) => (
                    <option key={ym} value={ym}>
                      {formatMonthKey(ym, { annotateOpening: true })}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="date"
                aria-label="Filter tanggal menabung"
                value={dateFilter}
                onChange={(e) => {
                  const nextDate = e.target.value
                  setDateFilter(nextDate)
                  if (nextDate && monthFilter !== 'Semua' && !nextDate.startsWith(monthFilter)) {
                    setMonthFilter(nextDate.slice(0, 7))
                  }
                  setTxPage(1)
                }}
                className="h-9 w-full rounded-sm border border-outline bg-surface-card px-2 text-[0.75rem] font-medium text-on-surface tabular-nums focus:border-primary focus:outline-none"
              />

              {(classFilter !== 'Semua' || monthFilter !== 'Semua' || dateFilter || txSearch) && (
                <div className="flex items-center justify-between text-[0.75rem] text-on-surface-muted">
                  <span className="truncate">
                    Ditemukan <strong className="font-semibold text-on-surface tabular-nums">{filteredTransactions.length}</strong> transaksi
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTxSearch('')
                      setClassFilter('Semua')
                      setMonthFilter('Semua')
                      setDateFilter('')
                      setTxPage(1)
                    }}
                    className="shrink-0 font-medium text-on-surface underline"
                  >
                    Reset
                  </button>
                </div>
              )}

              <div className="overflow-hidden rounded-md border border-outline bg-surface-card">
                {pagedTransactions.length === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <p className="text-[0.8125rem] font-medium text-on-surface">
                      Tidak ada transaksi sesuai filter
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setTxSearch('')
                        setClassFilter('Semua')
                        setMonthFilter('Semua')
                        setDateFilter('')
                        setTxPage(1)
                      }}
                      className="mt-2 rounded-sm border border-outline bg-surface px-3 py-1.5 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
                    >
                      Reset filter
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-outline">
                    {pagedTransactions.map((tx) => {
                      const txDate = getTransactionDateKey(tx)
                      return (
                        <div key={tx.id} className="flex flex-col gap-2 px-3.5 py-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => {
                                  const found = state.students.find((s) => s.id === tx.studentId)
                                  if (found) setLedgerStudent(found)
                                }}
                                className="flex max-w-full items-center gap-1.5 text-start text-[0.8125rem] font-semibold text-on-surface hover:underline"
                              >
                                <span className="truncate">{tx.studentName}</span>
                                <span className="class-badge">{tx.className}</span>
                              </button>
                              <p className="mt-0.5 text-[0.75rem] text-on-surface-muted tabular-nums">
                                <span className={tx.isToday ? '' : 'font-semibold text-on-audit-subtle'}>
                                  {formatDateKeyShort(txDate)}
                                </span>
                                {' | '}
                                {formatTimeWib(tx.createdAt)} | {tx.actorName}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 text-[0.8125rem] font-bold tabular-nums ${
                                tx.type === 'Setor' ? 'text-on-deposit-subtle' : 'text-on-withdrawal-subtle'
                              }`}
                            >
                              {formatRupiah(tx.type === 'Setor' ? tx.amount : -tx.amount, { signed: true })}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <TransactionTypeBadge type={tx.type} edited={tx.edited} />
                              <CashStatusBadge status={tx.status} />
                            </div>
                            <div className="flex items-center gap-1">
                              {tx.status === 'Menunggu' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await verifyTransaction(tx.id)
                                    if (!res.ok) {
                                      notify({ message: res.error, tone: 'error' })
                                      return
                                    }
                                    notify({ message: 'Kas fisik diverifikasi', tone: 'success' })
                                  }}
                                  className="inline-flex items-center gap-1 rounded-xs px-2 py-1 text-[0.75rem] font-medium text-on-deposit-subtle hover:bg-deposit-subtle"
                                >
                                  <Check className="h-3 w-3" aria-hidden="true" />
                                  Terima
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setEditingTx(tx)}
                                className="rounded-xs px-2 py-1 text-[0.75rem] font-medium text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setReceiptTx(tx)}
                                className="rounded-xs px-2 py-1 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
                              >
                                Struk
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingTx(tx)}
                                aria-label={`Hapus transaksi ${tx.studentName}`}
                                className="inline-flex items-center rounded-xs px-2 py-1 text-[0.75rem] font-medium text-on-withdrawal-subtle hover:bg-withdrawal-subtle"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}

                <Pagination
                  currentPage={safeTxPage}
                  totalItems={filteredTransactions.length}
                  pageSize={DEFAULT_PAGE_SIZE}
                  onPageChange={setTxPage}
                  itemLabel="transaksi"
                  compact
                />
              </div>
            </section>
          )}

          {tab === 'log-edit' && (
            <section aria-label="Log perubahan nominal" className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-[0.875rem] font-semibold text-on-surface">Log Edit &amp; Audit</h2>
                <span className="text-[0.75rem] text-muted tabular-nums">{unreadAuditCount} baru</span>
              </div>

              <div className="overflow-hidden rounded-md border border-outline bg-surface-card">
                {pagedAudits.length === 0 ? (
                  <p className="px-4 py-8 text-center text-[0.8125rem] text-muted">
                    Belum ada riwayat perubahan atau penghapusan.
                  </p>
                ) : (
                  <div className="divide-y divide-outline">
                    {pagedAudits.map((log) => {
                      const isDelete = log.action === 'delete'
                      return (
                        <article key={log.id} className="flex flex-col gap-1.5 p-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[0.8125rem] font-semibold text-on-surface">
                              {log.actorName} ({log.className})
                            </span>
                            <span className="text-[0.75rem] text-muted tabular-nums">
                              {formatTimeWib(log.createdAt)}
                            </span>
                          </div>
                          <p className="text-[0.75rem] text-on-surface-muted">{log.studentName}</p>
                          <p className="text-[0.8125rem] tabular-nums">
                            {isDelete ? (
                              <>
                                <span className="mr-1.5 rounded-xs bg-withdrawal-subtle px-1.5 py-0.5 text-[0.75rem] font-medium text-on-withdrawal-subtle">
                                  Dihapus
                                </span>
                                <span className="text-muted line-through">{formatRupiah(log.previousAmount)}</span>
                              </>
                            ) : (
                              <>
                                <span className="text-muted line-through">{formatRupiah(log.previousAmount)}</span>{' '}
                                <span className="text-muted">→</span>{' '}
                                <span className="font-semibold text-on-surface">{formatRupiah(log.newAmount)}</span>
                              </>
                            )}
                          </p>
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <span className="text-[0.75rem] text-on-surface-muted">Alasan: {log.reason}</span>
                            {!log.acknowledged && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await acknowledgeAudit(log.id)
                                  if (!res.ok) {
                                    notify({ message: res.error, tone: 'error' })
                                    return
                                  }
                                  notify({ message: 'Log ditandai ditinjau', tone: 'info' })
                                }}
                                className="shrink-0 rounded-xs border border-outline px-2 py-1 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
                              >
                                Tinjau
                              </button>
                            )}
                          </div>
                        </article>
                      )
                    })}
                  </div>
                )}

                <Pagination
                  currentPage={safeAuditPage}
                  totalItems={state.auditLogs.length}
                  pageSize={DEFAULT_PAGE_SIZE}
                  onPageChange={setAuditPage}
                  itemLabel="log"
                  compact
                />
              </div>
            </section>
          )}

          {tab === 'lainnya' && (
            <div className="flex flex-col gap-3.5">
              {/* Prominent Desktop Portal Entry Card */}
              <section
                aria-label="Akses Portal Desktop"
                className="flex flex-col gap-3 rounded-md border border-primary-hover bg-on-secondary p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <h2 className="text-[0.875rem] font-semibold text-on-primary">Portal Desktop Tata Usaha</h2>
                    <p className="text-[0.75rem] leading-[1.45] text-outline">
                      Kelola rekap penuh, export Excel/PDF, kenaikan kelas &amp; master data.
                    </p>
                  </div>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-muted/50 bg-primary text-on-primary">
                    <Monitor className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>

                <Link
                  to="/"
                  className="press-scale inline-flex h-9 w-full items-center justify-center rounded-sm bg-surface-card px-3 text-[0.75rem] font-semibold text-on-surface hover:bg-surface-muted"
                >
                  Masuk Portal Desktop
                </Link>
              </section>

              {ADMIN_MOBILE_MORE_GROUPS.map((group) => (
                <div key={group.title} className="flex flex-col gap-1.5">
                  <h2 className="px-1 text-[0.75rem] font-medium uppercase tracking-[0.06em] text-muted">
                    {group.title}
                  </h2>
                  <ul className="divide-y divide-outline overflow-hidden rounded-md border border-outline bg-surface-card">
                    {group.items.map((item) => {
                      const Icon = item.icon
                      return (
                        <li key={item.to}>
                          <Link
                            to={item.to}
                            className="flex items-center justify-between px-3.5 py-3 text-[0.8125rem] font-medium text-on-surface hover:bg-surface"
                          >
                            <span className="flex items-center gap-2.5">
                              <Icon className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
                              {item.label}
                            </span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}

              <div className="flex flex-col gap-1.5">
                <h2 className="px-1 text-[0.75rem] font-medium uppercase tracking-[0.06em] text-muted">
                  SISTEM
                </h2>
                <ul className="divide-y divide-outline overflow-hidden rounded-md border border-outline bg-surface-card">
                  <li>
                    <button
                      type="button"
                      disabled={exporting}
                      onClick={handleExportExcel}
                      className="flex w-full items-center justify-between px-3.5 py-3 text-start text-[0.8125rem] font-medium text-on-surface hover:bg-surface disabled:cursor-wait disabled:opacity-65"
                    >
                      <span className="flex items-center gap-2.5">
                        {exporting ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted" aria-hidden="true" />
                        ) : (
                          <Download className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
                        )}
                        {exporting ? 'Menyiapkan Excel…' : 'Export Transaksi (Excel)'}
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="flex w-full items-center justify-between px-3.5 py-3 text-start text-[0.8125rem] font-medium text-on-withdrawal-subtle transition-colors hover:bg-withdrawal-subtle"
                    >
                      <span className="flex items-center gap-2.5">
                        <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        Keluar dari Akun
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </button>
                  </li>
                </ul>
              </div>
            </div>
          )}
            </>
          )}
        </main>

        {/* BOTTOM NAVIGATION BAR */}
        <nav
          aria-label="Navigasi Admin TU"
          className="sticky bottom-0 z-20 grid grid-cols-4 border-t border-outline bg-surface-card px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        >
          {[
            ...ADMIN_MOBILE_PRIMARY_ITEMS.map((item) => ({
              id: item.mobileTabId,
              label: item.shortLabel ?? item.label,
              icon: item.icon,
              badge: item.hasAuditBadge ? unreadAuditCount : 0,
            })),
            { id: 'lainnya' as const, label: 'Lainnya', icon: LayoutGrid, badge: 0 },
          ].map((item) => {
            const Icon = item.icon
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setTab(item.id)}
                className={`relative flex min-h-[2.75rem] flex-col items-center justify-center gap-0.5 rounded-sm transition-colors ${
                  active ? 'font-semibold text-on-surface' : 'font-medium text-muted hover:text-on-surface'
                }`}
              >
                <span className="relative">
                  <Icon className="h-4 w-4" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
                  {item.badge > 0 && (
                    <span className="absolute -top-1 -right-2 inline-flex h-3.5 min-w-[0.875rem] items-center justify-center rounded-full bg-audit px-1 text-[0.625rem] font-bold leading-none text-on-primary tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span className="text-[0.75rem] leading-[1.2]">{item.label}</span>
              </button>
            )
          })}
        </nav>
      </div>

      <TransactionModal
        open={txModal.open}
        defaultType={txModal.type}
        actorName={actorName}
        actorRole="Admin TU"
        onClose={() => setTxModal((prev) => ({ ...prev, open: false }))}
      />

      <EditTransactionSheet
        transaction={editingTx}
        variant="sheet"
        actorName={actorName}
        actorRole="Admin TU"
        onClose={() => setEditingTx(null)}
      />

      <DeleteTransactionDialog
        transaction={deletingTx}
        actorName={actorName}
        actorRole="Admin TU"
        onClose={() => setDeletingTx(null)}
      />

      <ReceiptDialog transaction={receiptTx} onClose={() => setReceiptTx(null)} />

      <StudentLedgerDialog
        student={ledgerStudent}
        compact
        onClose={() => setLedgerStudent(null)}
        onPrintReceipt={(tx) => {
          setLedgerStudent(null)
          setReceiptTx(tx)
        }}
      />
    </div>
  )
}
