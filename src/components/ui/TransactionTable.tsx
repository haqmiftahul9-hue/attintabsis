import { useId, useMemo, useRef, useState } from 'react'
import { Search, ArrowUpDown, Printer, PencilLine, Check, Trash2 } from 'lucide-react'
import { CashStatusBadge, TransactionTypeBadge } from '@/components/ui/StatusBadge'
import { Pagination, DEFAULT_PAGE_SIZE } from '@/components/ui/Pagination'
import { DeleteTransactionDialog } from '@/components/ui/DeleteTransactionDialog'
import { StudentLedgerDialog } from '@/components/ui/StudentLedgerDialog'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import {
  formatDateKeyShort,
  formatMonthKey,
  formatRupiah,
  formatTimeWib,
  getTransactionDateKey,
} from '@/lib/format'
import type { CashFilterType, Student, Transaction } from '@/types/savings'

interface TransactionTableProps {
  title?: string
  onlyToday?: boolean
  defaultType?: CashFilterType
  showStatusFilter?: boolean
  compact?: boolean
  pageSize?: number
  actorName?: string
  actorRole?: 'Admin TU' | 'Wali Kelas'
  onEdit: (tx: Transaction) => void
  onPrintReceipt: (tx: Transaction) => void
}

const FILTER_TYPES: CashFilterType[] = ['Semua', 'Setor', 'Tarik', 'Diedit']

export function TransactionTable({
  title = 'Rekap & Transaksi Real-time',
  onlyToday = false,
  defaultType = 'Semua',
  showStatusFilter = false,
  compact = false,
  pageSize = DEFAULT_PAGE_SIZE,
  actorName = 'Admin Tata Usaha',
  actorRole = 'Admin TU',
  onEdit,
  onPrintReceipt,
}: TransactionTableProps) {
  const { state, verifyTransaction } = useSavings()
  const { notify } = useToast()
  const headingId = useId()
  const sectionRef = useRef<HTMLElement>(null)

  const [search, setSearch] = useState('')
  const [classFilter, setClassFilter] = useState('Semua')
  const [monthFilter, setMonthFilter] = useState('Semua')
  const [dateFilter, setDateFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState<CashFilterType>(defaultType)
  const [statusFilter, setStatusFilter] = useState<'Semua' | 'Diterima' | 'Menunggu'>('Semua')
  const [sortBy, setSortBy] = useState<'time' | 'amount'>('time')
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc')
  const [page, setPage] = useState(1)
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null)
  const [ledgerStudent, setLedgerStudent] = useState<Student | null>(null)

  const availableMonths = useMemo(() => {
    const months = new Set<string>()
    for (const tx of state.transactions) {
      months.add(getTransactionDateKey(tx).slice(0, 7))
    }
    return Array.from(months).sort((a, b) => b.localeCompare(a))
  }, [state.transactions])

  const matchingList = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.transactions.filter((tx) => {
      const txDate = getTransactionDateKey(tx)
      if (onlyToday && !dateFilter && monthFilter === 'Semua' && !tx.isToday) return false
      if (monthFilter !== 'Semua' && !txDate.startsWith(monthFilter)) return false
      if (dateFilter && txDate !== dateFilter) return false
      if (classFilter !== 'Semua' && tx.className !== classFilter) return false
      if (statusFilter !== 'Semua' && tx.status !== statusFilter) return false
      if (typeFilter === 'Diedit' && !tx.edited) return false
      if (typeFilter === 'Setor' && tx.type !== 'Setor') return false
      if (typeFilter === 'Tarik' && tx.type !== 'Tarik') return false
      if (
        q &&
        !tx.studentName.toLowerCase().includes(q) &&
        !tx.studentNis.toLowerCase().includes(q) &&
        !tx.className.toLowerCase().includes(q) &&
        !tx.receiptNo.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [state.transactions, onlyToday, monthFilter, dateFilter, classFilter, statusFilter, typeFilter, search])

  const filteredTotals = useMemo(() => {
    let deposit = 0
    let withdrawal = 0
    for (const tx of matchingList) {
      if (tx.type === 'Setor') deposit += tx.amount
      else withdrawal += tx.amount
    }
    return { deposit, withdrawal }
  }, [matchingList])

  const sortedList = useMemo(() => {
    return [...matchingList].sort((a, b) => {
      const mul = sortDir === 'desc' ? -1 : 1
      if (sortBy === 'amount') return (a.amount - b.amount) * mul
      if (a.createdAt < b.createdAt) return -1 * mul
      if (a.createdAt > b.createdAt) return 1 * mul
      return 0
    })
  }, [matchingList, sortBy, sortDir])

  const totalMatchingCount = sortedList.length
  const totalPages = Math.max(1, Math.ceil(totalMatchingCount / pageSize))
  const safePage = Math.min(page, totalPages)
  const pagedRows = sortedList.slice((safePage - 1) * pageSize, safePage * pageSize)

  const toggleSort = (col: 'time' | 'amount') => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))
    } else {
      setSortBy(col)
      setSortDir('desc')
    }
    setPage(1)
  }

  const resetFilters = () => {
    setSearch('')
    setClassFilter('Semua')
    setMonthFilter('Semua')
    setDateFilter('')
    setTypeFilter('Semua')
    setStatusFilter('Semua')
    setPage(1)
  }

  const hasActiveFilter =
    Boolean(search.trim()) ||
    classFilter !== 'Semua' ||
    monthFilter !== 'Semua' ||
    Boolean(dateFilter) ||
    typeFilter !== defaultType ||
    statusFilter !== 'Semua'

  return (
    <section
      ref={sectionRef}
      aria-labelledby={headingId}
      className="card-shadow scroll-mt-24 overflow-hidden rounded-[32px] border border-slate-100 bg-white"
    >
      {/* Toolbar: structured 2-row header so controls never leave awkward orphans */}
      <search className="flex flex-col gap-3.5 border-b border-slate-100 px-5 py-5 sm:px-7">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id={headingId} className="text-[1.0625rem] font-bold tracking-tight text-slate-900">
              {title}
            </h2>
            <span className="whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-0.5 text-[0.6875rem] font-bold text-slate-600 tabular-nums">
              {totalMatchingCount} transaksi
            </span>
          </div>

          {(filteredTotals.deposit > 0 || filteredTotals.withdrawal > 0) && (
            <div className="inline-flex flex-wrap items-center gap-3 text-[0.75rem] font-bold tabular-nums">
              {filteredTotals.deposit > 0 && (
                <span className="whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">
                  {formatRupiah(filteredTotals.deposit, { signed: true })}
                </span>
              )}
              {filteredTotals.withdrawal > 0 && (
                <span className="whitespace-nowrap rounded-full bg-rose-50 px-2.5 py-1 text-rose-700">
                  {formatRupiah(-filteredTotals.withdrawal, { signed: true })}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          {/* Search Input */}
          <label className="relative col-span-2 flex h-10 w-full min-w-0 items-center rounded-xl border border-slate-200 bg-[#F9F9FB] px-3 transition-colors focus-within:border-rose-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-rose-50 sm:h-9 sm:w-auto sm:min-w-[11rem] sm:max-w-[15rem] sm:flex-1">
            <Search className="mr-2 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              name="tableSearch"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Cari nama atau NIS…"
              aria-label="Cari nama siswa atau NIS dalam tabel"
              className="w-full min-w-0 border-0 bg-transparent p-0 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none sm:text-[0.75rem]"
            />
          </label>

          {/* Class Dropdown */}
          <select
            aria-label="Filter kelas"
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value)
              setPage(1)
            }}
            className="h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-[#F9F9FB] px-3 text-base font-semibold text-slate-700 focus:border-rose-400 focus:bg-white focus:outline-none sm:h-9 sm:w-auto sm:text-[0.75rem]"
          >
            <option value="Semua">Semua Kelas</option>
            {state.classes.map((c) => (
              <option key={c.id} value={c.name}>
                Kelas {c.name}
              </option>
            ))}
          </select>

          {/* Month Dropdown */}
          <select
            aria-label="Filter bulan transaksi"
            value={monthFilter}
            onChange={(e) => {
              const nextMonth = e.target.value
              setMonthFilter(nextMonth)
              if (nextMonth !== 'Semua' && dateFilter && !dateFilter.startsWith(nextMonth)) {
                setDateFilter('')
              }
              setPage(1)
            }}
            className="h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-[#F9F9FB] px-3 text-base font-semibold text-slate-700 focus:border-rose-400 focus:bg-white focus:outline-none sm:h-9 sm:w-auto sm:text-[0.75rem]"
          >
            <option value="Semua">Semua Bulan</option>
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatMonthKey(ym, { annotateOpening: true })}
              </option>
            ))}
          </select>

          {/* Date Filter */}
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
              setPage(1)
            }}
            className={`h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-[#F9F9FB] px-3 text-base font-semibold text-slate-700 tabular-nums focus:border-rose-400 focus:bg-white focus:outline-none sm:h-9 sm:w-auto sm:text-[0.75rem] ${
              showStatusFilter ? '' : 'col-span-2 sm:col-span-1'
            }`}
          />

          {showStatusFilter && (
            <select
              aria-label="Filter status kas fisik"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'Semua' | 'Diterima' | 'Menunggu')
                setPage(1)
              }}
              className="h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-[#F9F9FB] px-3 text-base font-semibold text-slate-700 focus:border-rose-400 focus:bg-white focus:outline-none sm:h-9 sm:w-auto sm:text-[0.75rem]"
            >
              <option value="Semua">Semua Status</option>
              <option value="Diterima">Diterima</option>
              <option value="Menunggu">Menunggu</option>
            </select>
          )}

          {/* Type Filter Group */}
          <div
            role="group"
            aria-label="Filter tipe transaksi"
            className="col-span-2 grid w-full grid-cols-4 items-center rounded-xl border border-slate-100 bg-[#F9F9FB] p-1 sm:ms-auto sm:inline-flex sm:w-auto sm:shrink-0"
          >
            {FILTER_TYPES.map((t) => {
              const active = typeFilter === t
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setTypeFilter(t)
                    setPage(1)
                  }}
                  className={`min-h-8 rounded-lg px-2.5 py-1 text-[0.75rem] leading-[1.2] whitespace-nowrap transition-all sm:min-h-0 sm:px-3 ${
                    active
                      ? 'bg-[#4c0519] font-bold text-white shadow-sm'
                      : 'font-semibold text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {t}
                </button>
              )
            })}
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="col-span-2 h-10 w-full shrink-0 rounded-xl border border-slate-200 bg-white px-3 text-[0.75rem] font-bold text-slate-600 hover:bg-slate-50 hover:text-slate-900 sm:h-9 sm:w-auto"
            >
              Reset
            </button>
          )}
        </div>
      </search>

      {/* Responsive Table Region */}
      <div
        tabIndex={0}
        role="region"
        aria-labelledby={headingId}
        className="table-scroll-region"
      >
        {pagedRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
            <p className="text-[0.875rem] font-semibold text-on-surface">
              Tidak ada transaksi yang sesuai filter
            </p>
            <p className="text-[0.75rem] text-on-surface-muted">
              Coba ubah kata kunci pencarian atau pilih kelas lain.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-2 rounded-sm border border-outline bg-surface-card px-3 py-1.5 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
            >
              Reset filter
            </button>
          </div>
        ) : (
          <table className="responsive-table responsive-table--stackable">
            <thead>
              <tr className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400">
                <th
                  scope="col"
                  aria-sort={sortBy === 'time' ? (sortDir === 'desc' ? 'descending' : 'ascending') : 'none'}
                  className="whitespace-nowrap px-3.5 py-3.5 ps-5 text-start font-bold sm:ps-7"
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('time')}
                    className="inline-flex items-center gap-1 whitespace-nowrap uppercase tracking-wider text-slate-400 hover:text-slate-700"
                  >
                    <span>Tanggal</span>
                    <ArrowUpDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" className="px-3.5 py-3.5 text-start font-bold">
                  Siswa
                </th>
                <th scope="col" className="whitespace-nowrap px-3.5 py-3.5 text-start font-bold">
                  Kelas
                </th>
                {!compact && (
                  <th scope="col" className="whitespace-nowrap px-3.5 py-3.5 text-start font-bold">
                    Tipe
                  </th>
                )}
                <th
                  scope="col"
                  aria-sort={sortBy === 'amount' ? (sortDir === 'desc' ? 'descending' : 'ascending') : 'none'}
                  className="whitespace-nowrap px-3.5 py-3.5 text-end font-bold"
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('amount')}
                    className="inline-flex items-center gap-1 whitespace-nowrap uppercase tracking-wider text-slate-400 hover:text-slate-700"
                  >
                    <span>Nominal</span>
                    <ArrowUpDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </button>
                </th>
                {!compact && (
                  <th scope="col" className="whitespace-nowrap px-3.5 py-3.5 text-start font-bold">
                    Penginput
                  </th>
                )}
                {!compact && (
                  <th scope="col" className="whitespace-nowrap px-3.5 py-3.5 text-start font-bold">
                    Status Kas
                  </th>
                )}
                <th scope="col" className="whitespace-nowrap px-3.5 py-3.5 pe-5 text-end font-bold sm:pe-7">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {pagedRows.map((tx) => {
                const txDate = getTransactionDateKey(tx)
                return (
                  <tr key={tx.id}>
                    <td
                      data-label="Tanggal"
                      data-stack-span="full"
                      data-stack-inline="true"
                      className="whitespace-nowrap px-3 py-2.5 ps-4 text-[0.75rem] tabular-nums"
                    >
                      <div className="flex flex-col leading-[1.35]">
                        <span className={tx.isToday ? 'font-medium text-on-surface' : 'font-semibold text-on-audit-subtle'}>
                          {formatDateKeyShort(txDate)}
                        </span>
                        <span className="text-muted">{formatTimeWib(tx.createdAt)}</span>
                      </div>
                    </td>
                    <td data-stack-hide-label="true" className="min-w-[10.5rem] max-w-[18rem] px-3 py-2.5">
                      <div className="flex min-w-0 flex-col leading-[1.35]">
                        <button
                          type="button"
                          title={tx.studentName}
                          onClick={() => {
                            const found = state.students.find((s) => s.id === tx.studentId)
                            if (found) setLedgerStudent(found)
                          }}
                          className="link-underline block w-fit max-w-full truncate text-start text-[0.8125rem] font-medium text-on-surface hover:underline"
                        >
                          {tx.studentName}
                        </button>
                        <span className="font-mono text-[0.75rem] text-muted tabular-nums">
                          NIS {tx.studentNis}
                        </span>
                      </div>
                    </td>
                    <td data-stack-hide-label="true" data-stack-align="end" className="whitespace-nowrap px-3 py-2.5">
                      <span className="class-badge">{tx.className}</span>
                    </td>
                    {!compact && (
                      <td data-stack-hide-label="true" className="whitespace-nowrap px-3 py-2.5">
                        <TransactionTypeBadge type={tx.type} edited={tx.edited} />
                      </td>
                    )}
                    <td
                      data-label={compact ? 'Nominal' : undefined}
                      data-stack-hide-label={compact ? undefined : 'true'}
                      data-stack-align="end"
                      className="whitespace-nowrap px-3 py-2.5 text-end tabular-nums"
                    >
                      <span
                        className={`text-[0.8125rem] font-semibold ${
                          tx.type === 'Setor' ? 'text-on-deposit-subtle' : 'text-on-withdrawal-subtle'
                        }`}
                      >
                        {formatRupiah(tx.type === 'Setor' ? tx.amount : -tx.amount, { signed: true })}
                      </span>
                    </td>
                    {!compact && (
                      <td
                        data-label="Penginput"
                        data-stack-inline="true"
                        className="whitespace-nowrap px-3 py-2.5 text-[0.75rem]"
                      >
                        <div className="flex flex-col leading-[1.35]">
                          <span className="font-medium text-on-surface">{tx.actorName}</span>
                          <span className="text-muted">{tx.actorRole}</span>
                        </div>
                      </td>
                    )}
                    {!compact && (
                      <td data-stack-hide-label="true" data-stack-align="end" className="whitespace-nowrap px-3 py-2.5">
                        <CashStatusBadge status={tx.status} />
                      </td>
                    )}
                    <td
                      data-stack-hide-label="true"
                      data-stack-span="full"
                      className="whitespace-nowrap px-3 py-2.5 pe-4 text-end"
                    >
                      <div className="inline-flex flex-wrap items-center justify-end gap-1">
                        {tx.status === 'Menunggu' && (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await verifyTransaction(tx.id)
                              if (!res.ok) {
                                notify({ message: res.error, tone: 'error' })
                                return
                              }
                              notify({
                                message: 'Kas fisik diverifikasi',
                                description: `${tx.studentName} (${formatRupiah(tx.amount)})`,
                                tone: 'success',
                              })
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-xs border border-deposit-border bg-deposit-subtle px-2.5 text-[0.75rem] font-medium text-on-deposit-subtle transition-colors hover:bg-deposit-subtle/75 sm:h-7 sm:px-2"
                          >
                            <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>Terima</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEdit(tx)}
                          title="Edit transaksi"
                          aria-label={`Edit transaksi ${tx.studentName}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-xs border border-transparent text-on-surface-muted transition-colors hover:border-outline hover:bg-surface-muted hover:text-on-surface sm:h-7 sm:w-7"
                        >
                          <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrintReceipt(tx)}
                          title="Cetak struk"
                          aria-label={`Cetak struk ${tx.studentName}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-xs border border-transparent text-on-surface-muted transition-colors hover:border-outline hover:bg-surface-muted hover:text-on-surface sm:h-7 sm:w-7"
                        >
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTx(tx)}
                          title="Hapus transaksi"
                          aria-label={`Hapus transaksi ${tx.studentName}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-xs border border-transparent text-on-withdrawal-subtle transition-colors hover:border-withdrawal-border hover:bg-withdrawal-subtle sm:h-7 sm:w-7"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      <Pagination
        currentPage={safePage}
        totalItems={totalMatchingCount}
        pageSize={pageSize}
        onPageChange={(nextPage) => {
          setPage(nextPage)
          sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }}
        itemLabel="transaksi"
      />

      <DeleteTransactionDialog
        transaction={deletingTx}
        actorName={actorName}
        actorRole={actorRole}
        onClose={() => setDeletingTx(null)}
      />

      <StudentLedgerDialog
        student={ledgerStudent}
        onClose={() => setLedgerStudent(null)}
        onPrintReceipt={(tx) => {
          setLedgerStudent(null)
          onPrintReceipt(tx)
        }}
      />
    </section>
  )
}
