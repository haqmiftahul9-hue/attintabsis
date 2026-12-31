import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowDownUp,
  Download,
  Landmark,
  Loader2,
  PencilLine,
  Plus,
  Scale,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react'
import { BankDepositFormDialog } from '@/components/ui/BankDepositFormDialog'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { Pagination, DEFAULT_PAGE_SIZE } from '@/components/ui/Pagination'
import { useAuth } from '@/context/AuthContext'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import { exportBankDepositsWorkbook } from '@/lib/excelExport'
import { formatDateKeyShort, formatMonthKey, formatRupiah, getTransactionDateKey } from '@/lib/format'
import type { BankDeposit } from '@/types/savings'

export function BankDepositsPage() {
  const { profile } = useAuth()
  const actorName = profile?.displayName ?? 'Admin Tata Usaha'
  const { state, totalSchoolBalance, totalBankDeposited, deleteBankDeposit } = useSavings()
  const { notify } = useToast()

  const [monthFilter, setMonthFilter] = useState<string>('Semua')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [formState, setFormState] = useState<{
    open: boolean
    mode: 'create' | 'edit'
    deposit: BankDeposit | null
    defaultMonthKey?: string
    defaultAmount?: number
  }>({ open: false, mode: 'create', deposit: null })
  const [deletingDeposit, setDeletingDeposit] = useState<BankDeposit | null>(null)
  const [exporting, setExporting] = useState(false)

  const monthlyReconciliation = useMemo(() => {
    const map = new Map<
      string,
      {
        monthKey: string
        studentDeposits: number
        studentWithdrawals: number
        bankDeposited: number
        bankDepositCount: number
      }
    >()

    const ensure = (monthKey: string) => {
      let item = map.get(monthKey)
      if (!item) {
        item = {
          monthKey,
          studentDeposits: 0,
          studentWithdrawals: 0,
          bankDeposited: 0,
          bankDepositCount: 0,
        }
        map.set(monthKey, item)
      }
      return item
    }

    for (const tx of state.transactions) {
      const ym = getTransactionDateKey(tx).slice(0, 7)
      const row = ensure(ym)
      if (tx.type === 'Setor') row.studentDeposits += tx.amount
      else row.studentWithdrawals += tx.amount
    }

    for (const bd of state.bankDeposits) {
      const row = ensure(bd.monthKey)
      row.bankDeposited += bd.amount
      row.bankDepositCount += 1
    }

    return Array.from(map.values())
      .map((row) => {
        const netCash = row.studentDeposits - row.studentWithdrawals
        const diff = netCash - row.bankDeposited
        return { ...row, netCash, diff }
      })
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey))
  }, [state.transactions, state.bankDeposits])

  const runningSummary = useMemo(() => {
    let activePeriodNet = 0
    let openingTotal = 0
    for (const row of monthlyReconciliation) {
      if (row.monthKey === '2026-07') openingTotal += row.netCash
      else activePeriodNet += row.netCash
    }
    const totalCashAll = openingTotal + activePeriodNet
    const diffActiveVsBank = activePeriodNet - totalBankDeposited
    return { activePeriodNet, openingTotal, totalCashAll, diffActiveVsBank }
  }, [monthlyReconciliation, totalBankDeposited])

  const filteredDeposits = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.bankDeposits
      .filter((bd) => {
        if (monthFilter !== 'Semua' && bd.monthKey !== monthFilter) return false
        if (
          q &&
          !bd.bankName.toLowerCase().includes(q) &&
          !(bd.referenceNo ?? '').toLowerCase().includes(q) &&
          !(bd.accountNumber ?? '').toLowerCase().includes(q) &&
          !(bd.note ?? '').toLowerCase().includes(q) &&
          !bd.actorName.toLowerCase().includes(q)
        ) {
          return false
        }
        return true
      })
      .sort((a, b) => {
        if (a.depositDate !== b.depositDate) return b.depositDate.localeCompare(a.depositDate)
        return b.createdAt.localeCompare(a.createdAt)
      })
  }, [state.bankDeposits, monthFilter, search])

  const totalPages = Math.max(1, Math.ceil(filteredDeposits.length / DEFAULT_PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedDeposits = filteredDeposits.slice(
    (safePage - 1) * DEFAULT_PAGE_SIZE,
    safePage * DEFAULT_PAGE_SIZE,
  )

  const handleExportExcel = async () => {
    if (exporting) return
    setExporting(true)
    try {
      const res = await exportBankDepositsWorkbook(state)
      notify({
        message: 'Rekap setor bank berhasil diekspor (Excel)',
        description: `${res.filename} (2 sheet: Rekap Bulanan & Riwayat).`,
        tone: 'success',
      })
    } catch {
      notify({
        message: 'Gagal mengekspor Excel setor bank',
        tone: 'error',
      })
    } finally {
      setExporting(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deletingDeposit) return
    const res = await deleteBankDeposit(deletingDeposit.id)
    if (!res.ok) {
      notify({ message: res.error, tone: 'error' })
      return
    }
    notify({
      message: 'Catatan setoran bank dihapus',
      description: `${formatMonthKey(deletingDeposit.monthKey)} (${formatRupiah(deletingDeposit.amount)}).`,
      tone: 'info',
    })
    setDeletingDeposit(null)
  }

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[1.5rem] font-bold tracking-tight text-slate-900">
            Setor Tabungan ke Bank
          </h1>
          <p className="mt-0.5 text-[0.875rem] text-slate-500">
            Catat dan pantau penyetoran uang tunai (cash) tabungan siswa ke bank setiap bulan.
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportExcel}
            className="press-scale inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-sm border border-outline bg-surface-card px-3 text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted disabled:cursor-wait disabled:opacity-65 sm:flex-none"
          >
            {exporting ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            {exporting ? 'Menyiapkan…' : 'Export Excel'}
          </button>
          <button
            type="button"
            onClick={() =>
              setFormState({
                open: true,
                mode: 'create',
                deposit: null,
              })
            }
            className="press-scale inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-sm bg-primary px-3.5 text-[0.8125rem] font-semibold text-on-primary hover:bg-primary-hover sm:flex-none"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            Catat Setor Bank
          </button>
        </div>
      </header>

      {/* Summary KPIs — Subgrid aligns headers, numbers, and footnotes precisely */}
      <section aria-label="Ringkasan setoran ke bank" className="kpi-grid">
        <article className="kpi-card">
          <header className="kpi-card__header">
            <h2 className="text-[0.75rem] font-medium leading-[1.35] text-on-surface-muted">
              Total Disetor ke Bank
            </h2>
            <Landmark className="mt-0.5 h-4 w-4 shrink-0 text-on-deposit-subtle" aria-hidden="true" />
          </header>
          <p className="kpi-card__value text-on-deposit-subtle">
            {formatRupiah(totalBankDeposited)}
          </p>
          <p className="kpi-card__meta text-muted tabular-nums">
            {state.bankDeposits.length} kali penyetoran tercatat
          </p>
        </article>

        <article className="kpi-card">
          <header className="kpi-card__header">
            <h2 className="text-[0.75rem] font-medium leading-[1.35] text-on-surface-muted">
              Arus Bersih Berjalan
            </h2>
            <ArrowDownUp className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          </header>
          <p className="kpi-card__value text-on-surface">
            {formatRupiah(runningSummary.activePeriodNet)}
          </p>
          <p className="kpi-card__meta text-muted tabular-nums">
            Agu 2026–kini (di luar saldo awal)
          </p>
        </article>

        <article className="kpi-card">
          <header className="kpi-card__header">
            <h2 className="text-[0.75rem] font-medium leading-[1.35] text-on-surface-muted">
              Selisih Kas vs Bank
            </h2>
            <Scale
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                runningSummary.diffActiveVsBank > 0
                  ? 'text-on-audit-subtle'
                  : 'text-on-deposit-subtle'
              }`}
              aria-hidden="true"
            />
          </header>
          <p
            className={`kpi-card__value ${
              runningSummary.diffActiveVsBank > 0
                ? 'text-on-audit-subtle'
                : 'text-on-deposit-subtle'
            }`}
          >
            {formatRupiah(runningSummary.diffActiveVsBank)}
          </p>
          <p className="kpi-card__meta text-muted">
            {runningSummary.diffActiveVsBank > 0
              ? 'Kas berjalan belum semua disetor'
              : runningSummary.diffActiveVsBank === 0
                ? 'Sesuai arus kas berjalan'
                : 'Termasuk saldo awal / lebih setor'}
          </p>
        </article>

        <article className="kpi-card">
          <header className="kpi-card__header">
            <h2 className="text-[0.75rem] font-medium leading-[1.35] text-on-surface-muted">
              Total Saldo Aktif Siswa
            </h2>
            <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          </header>
          <p className="kpi-card__value text-on-surface">
            {formatRupiah(totalSchoolBalance)}
          </p>
          <p className="kpi-card__meta text-muted tabular-nums">
            Saldo awal {formatRupiah(runningSummary.openingTotal)}
          </p>
        </article>
      </section>

      {/* Table 1: Monthly Tracking Matrix */}
      <section className="card-shadow overflow-hidden rounded-[32px] border border-slate-100 bg-white">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-outline px-4 py-3">
          <div>
            <h2 className="text-[0.875rem] font-semibold text-on-surface">
              Rekap Setoran Bank per Bulan
            </h2>
            <p className="text-[0.75rem] text-on-surface-muted">
              Bandingkan arus kas bersih tabungan siswa dengan uang tunai yang sudah disetor ke bank tiap bulan.
            </p>
          </div>
        </header>

        <div tabIndex={0} role="region" aria-label="Rekap setoran bank per bulan" className="table-scroll-region">
          <table className="responsive-table responsive-table--stackable">
            <thead>
              <tr className="text-[0.75rem] font-medium text-on-surface-muted">
                <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 ps-4 text-start font-medium">Bulan</th>
                <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-end font-medium">Setoran Siswa</th>
                <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-end font-medium">Penarikan Siswa</th>
                <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-end font-medium">Arus Bersih</th>
                <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-end font-medium">Disetor Bank</th>
                <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-end font-medium">Status / Selisih</th>
                <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 pe-4 text-end font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {monthlyReconciliation.map((row) => {
                const statusBadge =
                  row.bankDeposited === 0 && row.netCash > 0 ? (
                    <span className="inline-flex items-center whitespace-nowrap rounded-xs bg-audit-subtle px-2 py-0.5 text-[0.75rem] font-medium text-on-audit-subtle tabular-nums">
                      Belum setor
                    </span>
                  ) : row.diff === 0 ? (
                    <span className="inline-flex items-center whitespace-nowrap rounded-xs bg-deposit-subtle px-2 py-0.5 text-[0.75rem] font-medium text-on-deposit-subtle">
                      Sesuai (Lunas)
                    </span>
                  ) : row.diff > 0 ? (
                    <span className="inline-flex items-center whitespace-nowrap rounded-xs bg-audit-subtle px-2 py-0.5 text-[0.75rem] font-medium text-on-audit-subtle tabular-nums">
                      Sisa {formatRupiah(row.diff)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center whitespace-nowrap rounded-xs bg-surface-muted px-2 py-0.5 text-[0.75rem] font-medium text-on-surface tabular-nums">
                      Lebih {formatRupiah(Math.abs(row.diff))}
                    </span>
                  )

                return (
                  <tr key={row.monthKey}>
                    <td data-stack-hide-label="true" data-stack-span="full" className="whitespace-nowrap px-3.5 py-2.5 ps-4">
                      <button
                        type="button"
                        onClick={() => {
                          setMonthFilter(row.monthKey)
                          setPage(1)
                        }}
                        className="link-underline text-start text-[0.8125rem] font-semibold text-on-surface hover:underline"
                      >
                        {formatMonthKey(row.monthKey, { annotateOpening: true })}
                      </button>
                    </td>
                    <td data-label="Setoran" data-stack-align="end" className="whitespace-nowrap px-3.5 py-2.5 text-end text-[0.8125rem] font-medium text-on-deposit-subtle tabular-nums">
                      {row.studentDeposits > 0 ? formatRupiah(row.studentDeposits, { signed: true }) : '—'}
                    </td>
                    <td data-label="Penarikan" data-stack-align="end" className="whitespace-nowrap px-3.5 py-2.5 text-end text-[0.8125rem] font-medium text-on-withdrawal-subtle tabular-nums">
                      {row.studentWithdrawals > 0 ? formatRupiah(-row.studentWithdrawals, { signed: true }) : '—'}
                    </td>
                    <td data-label="Arus Bersih" data-stack-align="end" className="whitespace-nowrap px-3.5 py-2.5 text-end text-[0.8125rem] font-semibold text-on-surface tabular-nums">
                      {formatRupiah(row.netCash)}
                    </td>
                    <td data-label="Disetor Bank" data-stack-align="end" className="whitespace-nowrap px-3.5 py-2.5 text-end text-[0.8125rem] font-bold text-on-surface tabular-nums">
                      <span>{formatRupiah(row.bankDeposited)}</span>
                      {row.bankDepositCount > 0 && (
                        <span className="ms-1 text-[0.75rem] font-normal text-muted">
                          ({row.bankDepositCount}×)
                        </span>
                      )}
                    </td>
                    <td data-label="Status" data-stack-align="end" className="whitespace-nowrap px-3.5 py-2.5 text-end">
                      {statusBadge}
                    </td>
                    <td data-stack-hide-label="true" data-stack-span="full" className="whitespace-nowrap px-3.5 py-2.5 pe-4 text-end">
                      <button
                        type="button"
                        onClick={() =>
                          setFormState({
                            open: true,
                            mode: 'create',
                            deposit: null,
                            defaultMonthKey: row.monthKey,
                            defaultAmount: row.diff > 0 ? row.diff : undefined,
                          })
                        }
                        className="press-scale inline-flex h-7 items-center gap-1 rounded-sm border border-outline bg-surface-card px-2.5 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
                      >
                        <Plus className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>Setor</span>
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Table 2: Bank Deposit History */}
      <section className="card-shadow overflow-hidden rounded-[32px] border border-slate-100 bg-white">
        <search className="flex flex-wrap items-center justify-between gap-3 border-b border-outline px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="text-[0.875rem] font-semibold text-on-surface">
              Riwayat Setoran Tunai ke Bank
            </h2>
            <span className="rounded-full border border-outline bg-surface px-2 py-0.5 text-[0.75rem] font-medium text-on-surface-muted tabular-nums">
              {filteredDeposits.length} catatan
            </span>
          </div>

          <div className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <label className="relative flex h-9 w-full min-w-0 items-center rounded-sm border border-outline bg-surface px-2.5 focus-within:border-primary focus-within:bg-surface-card sm:h-8 sm:w-56">
              <Search className="mr-1.5 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Cari bank, no. slip, catatan…"
                className="w-full min-w-0 border-0 bg-transparent p-0 text-base text-on-surface placeholder:text-muted focus:outline-none sm:text-[0.75rem]"
              />
            </label>
            <select
              aria-label="Filter riwayat setor bank per bulan"
              value={monthFilter}
              onChange={(e) => {
                setMonthFilter(e.target.value)
                setPage(1)
              }}
              className="h-9 w-full min-w-0 rounded-sm border border-outline bg-surface-card px-2.5 text-base font-medium focus:border-primary focus:outline-none sm:h-8 sm:w-auto sm:text-[0.75rem]"
            >
              <option value="Semua">Semua Bulan</option>
              {monthlyReconciliation.map((r) => (
                <option key={r.monthKey} value={r.monthKey}>
                  {formatMonthKey(r.monthKey, { annotateOpening: true })}
                </option>
              ))}
            </select>
            {(monthFilter !== 'Semua' || search) && (
              <button
                type="button"
                onClick={() => {
                  setMonthFilter('Semua')
                  setSearch('')
                  setPage(1)
                }}
                className="h-9 w-full rounded-sm border border-outline bg-surface-card px-2.5 text-[0.75rem] font-medium text-on-surface-muted hover:bg-surface-muted hover:text-on-surface sm:h-8 sm:w-auto"
              >
                Reset
              </button>
            )}
          </div>
        </search>

        <div tabIndex={0} role="region" aria-label="Riwayat setoran tunai ke bank" className="table-scroll-region">
          {pagedDeposits.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
              <Landmark className="h-8 w-8 text-muted" aria-hidden="true" />
              <p className="text-[0.875rem] font-semibold text-on-surface">
                {state.bankDeposits.length === 0
                  ? 'Belum ada catatan setoran ke bank'
                  : 'Tidak ada data yang sesuai filter'}
              </p>
              <p className="max-w-md text-[0.75rem] text-on-surface-muted">
                {state.bankDeposits.length === 0
                  ? 'Klik tombol "Catat Setor Bank" atau tombol "Setor" pada baris bulan di atas untuk mulai mencatat setoran tunai ke bank.'
                  : 'Ubah filter bulan atau kata kunci pencarian untuk melihat catatan lainnya.'}
              </p>
            </div>
          ) : (
            <table className="responsive-table responsive-table--stackable">
              <thead>
                <tr className="text-[0.75rem] font-medium text-on-surface-muted">
                  <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 ps-4 text-start font-medium">Tgl. Setor</th>
                  <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-start font-medium">Untuk Bulan</th>
                  <th scope="col" className="px-3.5 py-2.5 text-start font-medium">Bank / Bukti</th>
                  <th scope="col" className="px-3.5 py-2.5 text-start font-medium">Penyetor &amp; Catatan</th>
                  <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-end font-medium">Nominal Cash</th>
                  <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 pe-4 text-end font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {pagedDeposits.map((bd) => (
                  <tr key={bd.id}>
                    <td data-label="Tgl. Setor" className="whitespace-nowrap px-3.5 py-2.5 ps-4 text-[0.75rem] font-medium text-on-surface tabular-nums">
                      {formatDateKeyShort(bd.depositDate)}
                    </td>
                    <td data-label="Bulan" className="whitespace-nowrap px-3.5 py-2.5">
                      <span className="class-badge">
                        {formatMonthKey(bd.monthKey, { annotateOpening: true })}
                      </span>
                    </td>
                    <td data-stack-hide-label="true" className="px-3.5 py-2.5 text-[0.8125rem]">
                      <p className="font-semibold text-on-surface">{bd.bankName}</p>
                      {(bd.accountNumber || bd.referenceNo) && (
                        <p className="font-mono text-[0.75rem] text-muted tabular-nums">
                          {[bd.accountNumber, bd.referenceNo ? `Slip: ${bd.referenceNo}` : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </td>
                    <td data-label="Penyetor" className="px-3.5 py-2.5 text-[0.75rem] text-on-surface-muted">
                      <p className="font-medium text-on-surface">{bd.actorName}</p>
                      {bd.note && <p className="text-muted">{bd.note}</p>}
                    </td>
                    <td data-label="Nominal" data-stack-align="end" className="whitespace-nowrap px-3.5 py-2.5 text-end text-[0.875rem] font-bold text-on-deposit-subtle tabular-nums">
                      {formatRupiah(bd.amount)}
                    </td>
                    <td data-stack-hide-label="true" data-stack-span="full" className="whitespace-nowrap px-3.5 py-2.5 pe-4 text-end">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setFormState({ open: true, mode: 'edit', deposit: bd })
                          }
                          title="Edit setoran bank"
                          aria-label={`Edit setor bank ${bd.bankName}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-xs border border-transparent text-on-surface-muted hover:border-outline hover:bg-surface-muted hover:text-on-surface"
                        >
                          <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingDeposit(bd)}
                          title="Hapus setoran bank"
                          aria-label={`Hapus setor bank ${bd.bankName}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-xs border border-transparent text-on-withdrawal-subtle hover:border-withdrawal-border hover:bg-withdrawal-subtle"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <Pagination
          currentPage={safePage}
          totalItems={filteredDeposits.length}
          pageSize={DEFAULT_PAGE_SIZE}
          onPageChange={setPage}
          itemLabel="setoran bank"
        />
      </section>

      <BankDepositFormDialog
        open={formState.open}
        mode={formState.mode}
        deposit={formState.deposit}
        defaultMonthKey={formState.defaultMonthKey}
        defaultAmount={formState.defaultAmount}
        actorName={actorName}
        onClose={() => setFormState((prev) => ({ ...prev, open: false }))}
      />

      <NativeDialog
        open={Boolean(deletingDeposit)}
        onClose={() => setDeletingDeposit(null)}
        labelledBy="delete-bank-deposit-title"
      >
        {deletingDeposit && (
          <div className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-lg border border-outline bg-surface-card p-4 text-on-surface shadow-[var(--shadow-overlay)] sm:p-5">
            <header className="mb-3 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-on-withdrawal-subtle" aria-hidden="true" />
                <div>
                  <h1 id="delete-bank-deposit-title" className="text-[1rem] font-semibold">
                    Hapus Catatan Setor Bank?
                  </h1>
                  <p className="mt-0.5 text-[0.75rem] text-on-surface-muted">
                    {formatMonthKey(deletingDeposit.monthKey)} • {deletingDeposit.bankName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeletingDeposit(null)}
                aria-label="Tutup dialog hapus"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-outline text-on-surface-muted hover:bg-surface-muted"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>
            <p className="rounded-sm border border-outline bg-surface p-3 text-[0.75rem] text-on-surface-muted">
              Setoran sebesar <strong className="text-on-surface tabular-nums">{formatRupiah(deletingDeposit.amount)}</strong>{' '}
              pada tanggal <strong>{formatDateKeyShort(deletingDeposit.depositDate)}</strong> akan dihapus dari rekap setor bank. Saldo siswa tidak terpengaruh.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingDeposit(null)}
                className="h-9 rounded-sm border border-outline bg-surface-card text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="h-9 rounded-sm bg-withdrawal text-[0.8125rem] font-semibold text-on-primary hover:bg-on-withdrawal-subtle"
              >
                Hapus Catatan
              </button>
            </div>
          </div>
        )}
      </NativeDialog>
    </>
  )
}
