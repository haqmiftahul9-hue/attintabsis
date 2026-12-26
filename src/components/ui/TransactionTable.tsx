import { useId, useMemo, useState } from 'react'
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
  pageSize = DEFAULT_PAGE_SIZE,
  actorName = 'Ibu Ratna',
  actorRole = 'Admin TU',
  onEdit,
  onPrintReceipt,
}: TransactionTableProps) {
  const { state, verifyTransaction } = useSavings()
  const { notify } = useToast()
  const headingId = useId()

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

  return (
    <section
      aria-labelledby={headingId}
      className="overflow-hidden rounded-md border border-outline bg-surface-card"
    >
      {/* Toolbar */}
      <search className="flex flex-wrap items-center justify-between gap-3 border-b border-outline px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id={headingId} className="text-[0.875rem] font-semibold tracking-[-0.01em] text-on-surface">
            {title}
          </h2>
          <span className="rounded-full border border-outline bg-surface px-2 py-0.5 text-[0.75rem] font-medium text-on-surface-muted tabular-nums">
            {totalMatchingCount} transaksi
          </span>
          {(filteredTotals.deposit > 0 || filteredTotals.withdrawal > 0) && (
            <span className="inline-flex flex-wrap items-center gap-2 text-[0.75rem] font-semibold tabular-nums">
              {filteredTotals.deposit > 0 && (
                <span className="text-on-deposit-subtle">
                  {formatRupiah(filteredTotals.deposit, { signed: true })}
                </span>
              )}
              {filteredTotals.withdrawal > 0 && (
                <span className="text-on-withdrawal-subtle">
                  {formatRupiah(-filteredTotals.withdrawal, { signed: true })}
                </span>
              )}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Search Input */}
          <label className="relative flex h-8 w-full items-center rounded-sm border border-outline bg-surface px-2.5 focus-within:border-primary focus-within:bg-surface-card focus-within:ring-1 focus-within:ring-primary sm:w-56">
            <Search className="mr-1.5 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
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
              className="w-full border-0 bg-transparent p-0 text-base text-on-surface placeholder:text-muted focus:outline-none sm:text-[0.75rem]"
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
            className="h-8 rounded-sm border border-outline bg-surface-card px-2.5 text-[0.75rem] font-medium text-on-surface focus:border-primary focus:outline-none"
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
            className="h-8 rounded-sm border border-outline bg-surface-card px-2.5 text-[0.75rem] font-medium text-on-surface focus:border-primary focus:outline-none"
          >
            <option value="Semua">Semua Bulan</option>
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatMonthKey(ym, { annotateOpening: true })}
              </option>
            ))}
          </select>

          {/* Date Filter */}
          <div className="flex items-center gap-1">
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
              className="h-8 rounded-sm border border-outline bg-surface-card px-2 text-[0.75rem] font-medium text-on-surface tabular-nums focus:border-primary focus:outline-none"
            />
            {(dateFilter || monthFilter !== 'Semua') && (
              <button
                type="button"
                onClick={() => {
                  setMonthFilter('Semua')
                  setDateFilter('')
                  setPage(1)
                }}
                className="h-8 rounded-sm border border-outline bg-surface-card px-2 text-[0.75rem] font-medium text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
              >
                Reset
              </button>
            )}
          </div>

          {showStatusFilter && (
            <select
              aria-label="Filter status kas fisik"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'Semua' | 'Diterima' | 'Menunggu')
                setPage(1)
              }}
              className="h-8 rounded-sm border border-outline bg-surface-card px-2.5 text-[0.75rem] font-medium text-on-surface focus:border-primary focus:outline-none"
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
            className="inline-flex items-center rounded-md border border-outline bg-surface p-0.5"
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
                  className={`rounded-xs px-2.5 py-1 text-[0.75rem] leading-[1.2] transition-colors ${
                    active
                      ? 'border border-outline bg-surface-card font-semibold text-on-surface'
                      : 'border border-transparent font-medium text-on-surface-muted hover:text-on-surface'
                  }`}
                >
                  {t}
                </button>
              )
            })}
          </div>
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
              <tr className="border-b border-outline bg-surface text-[0.75rem] font-medium text-on-surface-muted">
                <th
                  scope="col"
                  aria-sort={sortBy === 'time' ? (sortDir === 'desc' ? 'descending' : 'ascending') : 'none'}
                  className="px-4 py-2.5 text-start font-medium"
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('time')}
                    className="inline-flex items-center gap-1 text-on-surface-muted hover:text-on-surface"
                  >
                    <span>Tanggal &amp; Waktu</span>
                    <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" className="px-4 py-2.5 text-start font-medium">
                  Siswa &amp; Kelas
                </th>
                <th scope="col" className="px-4 py-2.5 text-start font-medium">
                  Tipe
                </th>
                <th
                  scope="col"
                  aria-sort={sortBy === 'amount' ? (sortDir === 'desc' ? 'descending' : 'ascending') : 'none'}
                  className="px-4 py-2.5 text-end font-medium"
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('amount')}
                    className="inline-flex items-center gap-1 text-on-surface-muted hover:text-on-surface"
                  >
                    <span>Nominal</span>
                    <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" className="px-4 py-2.5 text-start font-medium">
                  Penginput
                </th>
                <th scope="col" className="px-4 py-2.5 text-start font-medium">
                  Status Kas Fisik
                </th>
                <th scope="col" className="px-4 py-2.5 text-end font-medium">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {pagedRows.map((tx) => {
                const txDate = getTransactionDateKey(tx)
                return (
                  <tr key={tx.id} className="transition-colors duration-100 hover:bg-surface">
                    <td
                      data-label="Tanggal"
                      className="whitespace-nowrap px-4 py-2.5 text-[0.75rem] tabular-nums"
                    >
                      <div className="flex flex-col leading-[1.3]">
                        <span className={tx.isToday ? 'font-medium text-on-surface' : 'font-semibold text-on-audit-subtle'}>
                          {formatDateKeyShort(txDate)}
                        </span>
                        <span className="text-muted">{formatTimeWib(tx.createdAt)}</span>
                      </div>
                    </td>
                    <td data-stack-hide-label="true" className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const found = state.students.find((s) => s.id === tx.studentId)
                            if (found) setLedgerStudent(found)
                          }}
                          className="link-underline text-start text-[0.8125rem] font-medium text-on-surface hover:underline"
                        >
                          {tx.studentName}
                        </button>
                        <span className="rounded-xs bg-surface-muted px-1.5 py-0.5 font-mono text-[0.75rem] leading-none text-on-surface-muted">
                          {tx.className}
                        </span>
                      </div>
                    </td>
                    <td data-stack-hide-label="true" data-stack-align="end" className="px-4 py-2.5">
                      <TransactionTypeBadge type={tx.type} edited={tx.edited} />
                    </td>
                    <td
                      data-label="Nominal"
                      data-stack-align="end"
                      className="whitespace-nowrap px-4 py-2.5 text-end tabular-nums"
                    >
                      <span
                        className={`text-[0.8125rem] font-semibold ${
                          tx.type === 'Setor' ? 'text-on-deposit-subtle' : 'text-on-withdrawal-subtle'
                        }`}
                      >
                        {formatRupiah(tx.type === 'Setor' ? tx.amount : -tx.amount, { signed: true })}
                      </span>
                    </td>
                    <td
                      data-label="Penginput"
                      className="whitespace-nowrap px-4 py-2.5 text-[0.75rem] text-on-surface-muted"
                    >
                      {tx.actorName} ({tx.actorRole})
                    </td>
                    <td data-label="Kas Fisik" className="whitespace-nowrap px-4 py-2.5">
                      <CashStatusBadge status={tx.status} />
                    </td>
                    <td
                      data-stack-hide-label="true"
                      data-stack-span="full"
                      className="whitespace-nowrap px-4 py-2.5 text-end"
                    >
                      <div className="inline-flex items-center gap-1">
                        {tx.status === 'Menunggu' && (
                          <button
                            type="button"
                            onClick={() => {
                              verifyTransaction(tx.id)
                              notify({
                                message: 'Kas fisik diverifikasi',
                                description: `${tx.studentName} (${formatRupiah(tx.amount)})`,
                                tone: 'success',
                              })
                            }}
                            className="inline-flex items-center gap-1 rounded-xs px-2 py-1 text-[0.75rem] font-medium text-on-deposit-subtle transition-colors hover:bg-deposit-subtle"
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>Terima</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEdit(tx)}
                          className="inline-flex items-center gap-1 rounded-xs px-2 py-1 text-[0.75rem] font-medium text-on-surface-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
                        >
                          <PencilLine className="h-3 w-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrintReceipt(tx)}
                          className="inline-flex items-center gap-1 rounded-xs px-2 py-1 text-[0.75rem] font-medium text-on-surface transition-colors hover:bg-surface-muted"
                        >
                          <Printer className="h-3 w-3" aria-hidden="true" />
                          <span>Struk</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTx(tx)}
                          aria-label={`Hapus transaksi ${tx.studentName}`}
                          className="inline-flex items-center gap-1 rounded-xs px-2 py-1 text-[0.75rem] font-medium text-on-withdrawal-subtle transition-colors hover:bg-withdrawal-subtle"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>Hapus</span>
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
        onPageChange={setPage}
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
