import { useEffect, useMemo, useState } from 'react'
import { ArrowUpDown, BookOpen, Download, Loader2, Printer, X } from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { Pagination, DEFAULT_PAGE_SIZE } from '@/components/ui/Pagination'
import { CashStatusBadge } from '@/components/ui/StatusBadge'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import { exportStudentLedgerWorkbook } from '@/lib/excelExport'
import {
  formatDateKeyShort,
  formatMonthKey,
  formatRupiah,
  formatTimeWib,
  getTransactionDateKey,
} from '@/lib/format'
import type { Student, Transaction } from '@/types/savings'

interface StudentLedgerDialogProps {
  student: Student | null
  compact?: boolean
  onClose: () => void
  onPrintReceipt?: (tx: Transaction) => void
}

interface LedgerRow {
  tx: Transaction
  dateKey: string
  monthKey: string
  runningBalance: number
  isOpening: boolean
}

export function StudentLedgerDialog({
  student,
  compact = false,
  onClose,
  onPrintReceipt,
}: StudentLedgerDialogProps) {
  const { state } = useSavings()
  const { notify } = useToast()

  const [monthFilter, setMonthFilter] = useState<string>('Semua')
  const [typeFilter, setTypeFilter] = useState<'Semua' | 'Setor' | 'Tarik'>('Semua')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(1)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    if (student) {
      setMonthFilter('Semua')
      setTypeFilter('Semua')
      setSortOrder('asc')
      setPage(1)
    }
  }, [student?.id])

  // Always resolve the latest live student object from context so edits/new tx update immediately
  const liveStudent = useMemo(
    () => (student ? state.students.find((s) => s.id === student.id) ?? student : null),
    [student, state.students],
  )

  const ledgerData = useMemo(() => {
    if (!liveStudent) {
      return {
        chronological: [] as LedgerRow[],
        months: [] as { monthKey: string; deposit: number; withdrawal: number; count: number }[],
        openingBalance: 0,
        periodDeposits: 0,
        totalDeposits: 0,
        totalWithdrawals: 0,
      }
    }

    const rawTxs = state.transactions.filter((tx) => tx.studentId === liveStudent.id)
    // Chronological order (oldest -> newest) to compute true running balance from the very beginning
    rawTxs.sort((a, b) => {
      const da = getTransactionDateKey(a)
      const db = getTransactionDateKey(b)
      if (da !== db) return da < db ? -1 : 1
      if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1
      return a.id < b.id ? -1 : 1
    })

    let running = 0
    let openingBalance = 0
    let periodDeposits = 0
    let totalDeposits = 0
    let totalWithdrawals = 0
    const monthMap = new Map<string, { monthKey: string; deposit: number; withdrawal: number; count: number }>()
    const chronological: LedgerRow[] = new Array(rawTxs.length)

    for (let i = 0; i < rawTxs.length; i++) {
      const tx = rawTxs[i]
      const dateKey = getTransactionDateKey(tx)
      const monthKey = dateKey.slice(0, 7)
      const isOpening = monthKey === '2026-07' && /saldo awal|tabungan sebelumnya/i.test(tx.note ?? '')

      if (tx.type === 'Setor') {
        running += tx.amount
        totalDeposits += tx.amount
        if (isOpening) openingBalance += tx.amount
        else periodDeposits += tx.amount
      } else {
        running -= tx.amount
        totalWithdrawals += tx.amount
      }

      const m = monthMap.get(monthKey) ?? { monthKey, deposit: 0, withdrawal: 0, count: 0 }
      if (tx.type === 'Setor') m.deposit += tx.amount
      else m.withdrawal += tx.amount
      m.count += 1
      monthMap.set(monthKey, m)

      chronological[i] = {
        tx,
        dateKey,
        monthKey,
        runningBalance: running,
        isOpening,
      }
    }

    const months = Array.from(monthMap.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey))

    return {
      chronological,
      months,
      openingBalance,
      periodDeposits,
      totalDeposits,
      totalWithdrawals,
    }
  }, [liveStudent, state.transactions])

  const filteredRows = useMemo(() => {
    const base = ledgerData.chronological.filter((row) => {
      if (monthFilter !== 'Semua' && row.monthKey !== monthFilter) return false
      if (typeFilter !== 'Semua' && row.tx.type !== typeFilter) return false
      return true
    })
    return sortOrder === 'desc' ? [...base].reverse() : base
  }, [ledgerData.chronological, monthFilter, typeFilter, sortOrder])

  const filteredTotals = useMemo(() => {
    let deposit = 0
    let withdrawal = 0
    for (const row of filteredRows) {
      if (row.tx.type === 'Setor') deposit += row.tx.amount
      else withdrawal += row.tx.amount
    }
    return { deposit, withdrawal }
  }, [filteredRows])

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / DEFAULT_PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedRows = filteredRows.slice(
    (safePage - 1) * DEFAULT_PAGE_SIZE,
    safePage * DEFAULT_PAGE_SIZE,
  )

  const handleExportExcel = async () => {
    if (!liveStudent || exporting) return
    setExporting(true)
    try {
      const res = await exportStudentLedgerWorkbook(liveStudent, state)
      notify({
        message: 'Buku tabungan berhasil diekspor (Excel)',
        description: `${liveStudent.name} — ${res.txCount} transaksi (${res.filename}).`,
        tone: 'success',
      })
    } catch {
      notify({
        message: 'Gagal mengekspor buku tabungan',
        tone: 'error',
      })
    } finally {
      setExporting(false)
    }
  }

  return (
    <NativeDialog
      open={Boolean(liveStudent)}
      onClose={onClose}
      labelledBy="student-ledger-title"
      className="dialog-modal w-[calc(100%-1rem)] max-w-4xl sm:w-[calc(100%-2rem)]"
    >
      {liveStudent && (
        <div className="print-surface flex max-h-[92dvh] flex-col overflow-hidden rounded-lg border border-outline bg-surface-card text-on-surface shadow-[var(--shadow-overlay)]">
          {/* Header */}
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-outline px-4 py-3.5 sm:px-5">
            <div className="flex min-w-0 items-start gap-3">
              <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-outline bg-surface text-on-surface">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h1 id="student-ledger-title" className="break-words text-[1rem] font-semibold tracking-[-0.015em] sm:truncate">
                  Buku Tabungan — {liveStudent.name}
                </h1>
                <p className="mt-0.5 text-[0.75rem] text-on-surface-muted tabular-nums">
                  NIS <span className="font-mono">{liveStudent.nis}</span> • Kelas{' '}
                  <span className="font-mono font-medium text-on-surface">{liveStudent.className}</span>
                  {' • '}
                  {liveStudent.active ? 'Aktif' : 'Alumni'}
                  {liveStudent.parentName && liveStudent.parentName !== 'Wali Murid' ? ` • ${liveStudent.parentName}` : ''}
                </p>
              </div>
            </div>

            <div className="no-print flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={exporting}
                onClick={handleExportExcel}
                aria-label="Export Excel buku tabungan"
                className="press-scale inline-flex h-8 items-center gap-1.5 rounded-sm border border-outline bg-surface-card px-2.5 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted disabled:cursor-wait disabled:opacity-65"
              >
                {exporting ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span className="hidden whitespace-nowrap sm:inline">
                  {exporting ? 'Menyiapkan…' : 'Export Excel'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="press-scale inline-flex h-8 items-center gap-1.5 rounded-sm border border-outline bg-surface-card px-2.5 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Cetak</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup buku tabungan siswa"
                className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-outline text-on-surface-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2 sm:grid-cols-4">
              <div className="flex min-w-0 flex-col justify-between gap-1 rounded-md border border-outline bg-surface p-3">
                <p className="text-[0.75rem] text-on-surface-muted">Saldo Akhir</p>
                <p
                  className={`break-words text-[0.9375rem] font-bold leading-[1.2] tabular-nums sm:text-[1.0625rem] ${
                    liveStudent.balance < 0 ? 'text-on-withdrawal-subtle' : 'text-on-surface'
                  }`}
                >
                  {formatRupiah(liveStudent.balance)}
                </p>
              </div>
              <div className="flex min-w-0 flex-col justify-between gap-1 rounded-md border border-outline bg-surface p-3">
                <p className="text-[0.75rem] text-on-surface-muted">Saldo Awal</p>
                <p className="break-words text-[0.9375rem] font-bold leading-[1.2] text-on-surface tabular-nums sm:text-[1.0625rem]">
                  {formatRupiah(ledgerData.openingBalance)}
                </p>
              </div>
              <div className="flex min-w-0 flex-col justify-between gap-1 rounded-md border border-outline bg-surface p-3">
                <p className="text-[0.75rem] text-on-surface-muted">Setoran Berjalan</p>
                <p className="break-words text-[0.9375rem] font-bold leading-[1.2] text-on-deposit-subtle tabular-nums sm:text-[1.0625rem]">
                  {formatRupiah(ledgerData.periodDeposits, { signed: true })}
                </p>
              </div>
              <div className="flex min-w-0 flex-col justify-between gap-1 rounded-md border border-outline bg-surface p-3">
                <p className="text-[0.75rem] text-on-surface-muted">Total Penarikan</p>
                <p className="break-words text-[0.9375rem] font-bold leading-[1.2] text-on-withdrawal-subtle tabular-nums sm:text-[1.0625rem]">
                  {formatRupiah(-ledgerData.totalWithdrawals, { signed: true })}
                </p>
              </div>
            </div>

            {/* Monthly Tracking Strip */}
            {ledgerData.months.length > 0 && (
              <div className="no-print mt-3.5">
                <p className="mb-1.5 text-[0.75rem] font-medium text-on-surface-muted">
                  Ringkasan per Bulan (klik untuk filter)
                </p>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  <button
                    type="button"
                    aria-pressed={monthFilter === 'Semua'}
                    onClick={() => {
                      setMonthFilter('Semua')
                      setPage(1)
                    }}
                    className={`shrink-0 rounded-sm border px-2.5 py-1.5 text-left text-[0.75rem] transition-colors ${
                      monthFilter === 'Semua'
                        ? 'border-primary bg-primary text-on-primary'
                        : 'border-outline bg-surface-card text-on-surface hover:bg-surface-muted'
                    }`}
                  >
                    <p className="font-semibold">Semua Bulan</p>
                    <p
                      className={`tabular-nums ${
                        monthFilter === 'Semua' ? 'text-on-primary/80' : 'text-muted'
                      }`}
                    >
                      {ledgerData.chronological.length} transaksi
                    </p>
                  </button>
                  {ledgerData.months.map((m) => {
                    const selected = monthFilter === m.monthKey
                    return (
                      <button
                        key={m.monthKey}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          setMonthFilter(m.monthKey)
                          setPage(1)
                        }}
                        className={`shrink-0 rounded-sm border px-2.5 py-1.5 text-left text-[0.75rem] transition-colors ${
                          selected
                            ? 'border-primary bg-primary text-on-primary'
                            : 'border-outline bg-surface-card text-on-surface hover:bg-surface-muted'
                        }`}
                      >
                        <p className="font-semibold">
                          {formatMonthKey(m.monthKey, { annotateOpening: true })}
                        </p>
                        <p
                          className={`tabular-nums ${
                            selected ? 'text-on-primary/85' : 'text-on-deposit-subtle'
                          }`}
                        >
                          {m.count}x • {formatRupiah(m.deposit - m.withdrawal, { signed: true })}
                        </p>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Ledger Table */}
            <div className="mt-3.5 overflow-hidden rounded-md border border-outline bg-surface-card">
              <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-outline px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-2 text-[0.75rem]">
                  <span className="font-semibold text-on-surface tabular-nums">
                    {filteredRows.length} mutasi
                  </span>
                  {filteredTotals.deposit > 0 && (
                    <span className="font-medium text-on-deposit-subtle tabular-nums">
                      Setor {formatRupiah(filteredTotals.deposit, { signed: true })}
                    </span>
                  )}
                  {filteredTotals.withdrawal > 0 && (
                    <span className="font-medium text-on-withdrawal-subtle tabular-nums">
                      Tarik {formatRupiah(-filteredTotals.withdrawal, { signed: true })}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div
                    role="group"
                    aria-label="Filter tipe mutasi"
                    className="inline-flex items-center rounded-sm border border-outline bg-surface p-0.5"
                  >
                    {(['Semua', 'Setor', 'Tarik'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={typeFilter === t}
                        onClick={() => {
                          setTypeFilter(t)
                          setPage(1)
                        }}
                        className={`rounded-xs px-2 py-0.5 text-[0.75rem] transition-colors ${
                          typeFilter === t
                            ? 'border border-outline bg-surface-card font-semibold text-on-surface'
                            : 'border border-transparent font-medium text-on-surface-muted hover:text-on-surface'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))
                      setPage(1)
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-sm border border-outline bg-surface-card px-2 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
                  >
                    <ArrowUpDown className="h-3 w-3 text-muted" aria-hidden="true" />
                    <span>{sortOrder === 'asc' ? 'Awal → Kini' : 'Terbaru → Awal'}</span>
                  </button>
                </div>
              </div>

              <div tabIndex={0} role="region" aria-label="Mutasi buku tabungan siswa" className="table-scroll-region">
                {pagedRows.length === 0 ? (
                  <p className="px-4 py-10 text-center text-[0.8125rem] text-muted">
                    Belum ada mutasi tabungan pada filter yang dipilih.
                  </p>
                ) : (
                  <table className="responsive-table responsive-table--stackable">
                    <thead>
                      <tr className="text-[0.75rem] font-medium text-on-surface-muted">
                        <th scope="col" className="whitespace-nowrap px-3.5 py-2 text-start font-medium">Tanggal</th>
                        <th scope="col" className="px-3.5 py-2 text-start font-medium">Keterangan</th>
                        <th scope="col" className="whitespace-nowrap px-3.5 py-2 text-end font-medium">Setor</th>
                        <th scope="col" className="whitespace-nowrap px-3.5 py-2 text-end font-medium">Tarik</th>
                        <th scope="col" className="whitespace-nowrap px-3.5 py-2 text-end font-medium">Saldo Berjalan</th>
                        {onPrintReceipt && (
                          <th scope="col" className="no-print whitespace-nowrap px-3.5 py-2 text-end font-medium">Struk</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {pagedRows.map((row) => (
                        <tr key={row.tx.id}>
                          <td
                            data-label="Tanggal"
                            className="whitespace-nowrap px-3.5 py-2 text-[0.75rem] tabular-nums"
                          >
                            <div className="flex flex-col leading-[1.3]">
                              <span className="font-medium text-on-surface">
                                {formatDateKeyShort(row.dateKey)}
                              </span>
                              <span className="text-muted">{formatTimeWib(row.tx.createdAt)}</span>
                            </div>
                          </td>
                          <td data-stack-hide-label="true" className="px-3.5 py-2 text-[0.75rem]">
                            <p className="font-medium text-on-surface">
                              {row.tx.note ?? (row.tx.type === 'Setor' ? 'Setoran tunai' : 'Penarikan dana')}
                              {row.tx.edited && (
                                <span className="ml-1.5 rounded-xs bg-audit-subtle px-1.5 py-0.5 text-[0.75rem] font-medium text-on-audit-subtle">
                                  Diedit
                                </span>
                              )}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-muted">
                              <span className="font-mono">{row.tx.receiptNo}</span>
                              <span>•</span>
                              <span>{row.tx.actorName}</span>
                              {row.tx.status === 'Menunggu' && <CashStatusBadge status={row.tx.status} />}
                            </div>
                          </td>
                          <td
                            data-label="Setor"
                            data-stack-align="end"
                            className="whitespace-nowrap px-3.5 py-2 text-end text-[0.8125rem] font-medium text-on-deposit-subtle tabular-nums"
                          >
                            {row.tx.type === 'Setor' ? formatRupiah(row.tx.amount, { signed: true }) : '—'}
                          </td>
                          <td
                            data-label="Tarik"
                            data-stack-align="end"
                            className="whitespace-nowrap px-3.5 py-2 text-end text-[0.8125rem] font-medium text-on-withdrawal-subtle tabular-nums"
                          >
                            {row.tx.type === 'Tarik' ? formatRupiah(-row.tx.amount, { signed: true }) : '—'}
                          </td>
                          <td
                            data-label="Saldo"
                            data-stack-align="end"
                            className={`whitespace-nowrap px-3.5 py-2 text-end text-[0.8125rem] font-semibold tabular-nums ${
                              row.runningBalance < 0 ? 'text-on-withdrawal-subtle' : 'text-on-surface'
                            }`}
                          >
                            {formatRupiah(row.runningBalance)}
                          </td>
                          {onPrintReceipt && (
                            <td
                              data-stack-hide-label="true"
                              data-stack-span="full"
                              className="no-print whitespace-nowrap px-3.5 py-2 text-end"
                            >
                              <button
                                type="button"
                                onClick={() => onPrintReceipt(row.tx)}
                                className="inline-flex items-center gap-1 rounded-xs px-2 py-1 text-[0.75rem] font-medium text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
                              >
                                <Printer className="h-3 w-3" aria-hidden="true" />
                                <span>Struk</span>
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <Pagination
                currentPage={safePage}
                totalItems={filteredRows.length}
                pageSize={DEFAULT_PAGE_SIZE}
                onPageChange={setPage}
                itemLabel="mutasi"
                compact={compact}
                className="no-print"
              />
            </div>
          </div>
        </div>
      )}
    </NativeDialog>
  )
}
