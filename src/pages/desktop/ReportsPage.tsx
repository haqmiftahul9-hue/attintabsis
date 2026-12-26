import { useMemo, useState } from 'react'
import { ArrowDownUp, DatabaseBackup, Download, Loader2, Printer, Users, Wallet } from 'lucide-react'
import { Pagination, DEFAULT_PAGE_SIZE } from '@/components/ui/Pagination'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import { exportClassReportWorkbook, exportFullBackupWorkbook } from '@/lib/excelExport'
import { formatMonthKey, formatRupiah, getTransactionDateKey } from '@/lib/format'

export function ReportsPage() {
  const { state, totalSchoolBalance } = useSavings()
  const { notify } = useToast()
  const [gradeFilter, setGradeFilter] = useState<'Semua' | number>('Semua')
  const [monthFilter, setMonthFilter] = useState<string>('Semua')
  const [page, setPage] = useState(1)
  const [exportingMode, setExportingMode] = useState<'report' | 'backup' | null>(null)

  const availableMonths = useMemo(() => {
    const months = new Set<string>()
    for (const tx of state.transactions) {
      months.add(getTransactionDateKey(tx).slice(0, 7))
    }
    return Array.from(months).sort((a, b) => b.localeCompare(a))
  }, [state.transactions])

  const classSummaries = useMemo(() => {
    const flowByClass = new Map<string, { dep: number; wd: number }>()
    for (const tx of state.transactions) {
      if (monthFilter !== 'Semua' && !getTransactionDateKey(tx).startsWith(monthFilter)) continue
      const entry = flowByClass.get(tx.classId) ?? { dep: 0, wd: 0 }
      if (tx.type === 'Setor') entry.dep += tx.amount
      else entry.wd += tx.amount
      flowByClass.set(tx.classId, entry)
    }

    return state.classes
      .filter((c) => gradeFilter === 'Semua' || c.grade === gradeFilter)
      .map((cls) => {
        const members = state.students.filter((s) => s.active && s.classId === cls.id)
        const balance = members.reduce((sum, s) => sum + s.balance, 0)
        const savedCount = members.filter((s) => s.savedToday).length
        const flow = flowByClass.get(cls.id) ?? { dep: 0, wd: 0 }
        return {
          ...cls,
          studentCount: members.length,
          balance,
          savedCount,
          periodDep: flow.dep,
          periodWd: flow.wd,
          participationPct: members.length > 0 ? Math.round((savedCount / members.length) * 100) : 0,
        }
      })
  }, [state.classes, state.students, state.transactions, gradeFilter, monthFilter])

  const maxBalance = Math.max(...classSummaries.map((c) => c.balance), 1)
  const totalDisplayed = classSummaries.reduce((sum, c) => sum + c.balance, 0)
  const totalPeriodDep = classSummaries.reduce((sum, c) => sum + c.periodDep, 0)
  const totalPeriodWd = classSummaries.reduce((sum, c) => sum + c.periodWd, 0)
  const periodLabel = monthFilter === 'Semua' ? 'Seluruh Periode' : formatMonthKey(monthFilter, { annotateOpening: true })
  const totalPages = Math.max(1, Math.ceil(classSummaries.length / DEFAULT_PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedSummaries = classSummaries.slice(
    (safePage - 1) * DEFAULT_PAGE_SIZE,
    safePage * DEFAULT_PAGE_SIZE,
  )

  const handleExportReport = async () => {
    if (exportingMode) return
    setExportingMode('report')
    try {
      const res = await exportClassReportWorkbook(state, { gradeFilter, monthFilter })
      notify({
        message: 'Laporan Excel berhasil diunduh',
        description: `${res.filename} (${res.classCount} kelas, 3 sheet).`,
        tone: 'success',
      })
    } catch {
      notify({
        message: 'Gagal membuat laporan Excel',
        description: 'Silakan coba beberapa saat lagi.',
        tone: 'error',
      })
    } finally {
      setExportingMode(null)
    }
  }

  const handleExportBackup = async () => {
    if (exportingMode) return
    setExportingMode('backup')
    try {
      const res = await exportFullBackupWorkbook(state)
      notify({
        message: 'Backup lengkap Excel berhasil diunduh',
        description: `${res.sheetCount} sheet (${res.studentCount} siswa & ${res.txCount} transaksi).`,
        tone: 'success',
      })
    } catch {
      notify({
        message: 'Gagal membuat file backup Excel',
        description: 'Silakan coba beberapa saat lagi.',
        tone: 'error',
      })
    } finally {
      setExportingMode(null)
    }
  }

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.125rem] font-semibold tracking-[-0.02em] text-on-surface">
            Rekap &amp; Laporan
          </h1>
          <p className="mt-0.5 text-[0.8125rem] text-on-surface-muted">
            Ringkasan saldo, arus kas, dan ekspor Excel lengkap per kelas, per siswa, serta riwayat tabungan untuk backup.
          </p>
        </div>
        <div className="no-print flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <button
            type="button"
            disabled={exportingMode !== null}
            onClick={handleExportBackup}
            className="press-scale inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-sm border border-deposit-border bg-deposit-subtle px-3 text-[0.8125rem] font-semibold text-on-deposit-subtle hover:bg-deposit-subtle/75 disabled:cursor-wait disabled:opacity-65 sm:w-auto"
          >
            {exportingMode === 'backup' ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <DatabaseBackup className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            {exportingMode === 'backup' ? 'Menyiapkan Backup…' : 'Backup Lengkap (.xlsx)'}
          </button>
          <button
            type="button"
            disabled={exportingMode !== null}
            onClick={handleExportReport}
            className="press-scale inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-sm border border-outline bg-surface-card px-3 text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted disabled:cursor-wait disabled:opacity-65 sm:flex-none"
          >
            {exportingMode === 'report' ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            {exportingMode === 'report' ? 'Menyiapkan…' : 'Export Excel'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="press-scale inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-sm bg-primary px-3 text-[0.8125rem] font-semibold text-on-primary hover:bg-primary-hover sm:flex-none"
          >
            <Printer className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Cetak / PDF
          </button>
        </div>
      </header>

      <section aria-label="Ringkasan laporan" className="kpi-grid--3">
        <article className="kpi-card">
          <header className="kpi-card__header">
            <h2 className="text-[0.75rem] font-medium leading-[1.35] text-on-surface-muted">
              Total Saldo Aktif
            </h2>
            <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          </header>
          <p className="kpi-card__value text-on-surface">
            {formatRupiah(gradeFilter === 'Semua' ? totalSchoolBalance : totalDisplayed)}
          </p>
          <p className="kpi-card__meta text-muted tabular-nums">
            {classSummaries.length} kelas ditampilkan
          </p>
        </article>
        <article className="kpi-card">
          <header className="kpi-card__header">
            <h2 className="text-[0.75rem] font-medium leading-[1.35] text-on-surface-muted">
              Arus Bersih ({periodLabel})
            </h2>
            <ArrowDownUp className="mt-0.5 h-4 w-4 shrink-0 text-on-deposit-subtle" aria-hidden="true" />
          </header>
          <p
            className={`kpi-card__value ${
              totalPeriodDep - totalPeriodWd < 0 ? 'text-on-withdrawal-subtle' : 'text-on-deposit-subtle'
            }`}
          >
            {formatRupiah(totalPeriodDep - totalPeriodWd, { signed: true })}
          </p>
          <p className="kpi-card__meta text-muted tabular-nums">
            Masuk {formatRupiah(totalPeriodDep)} · Keluar {formatRupiah(totalPeriodWd)}
          </p>
        </article>
        <article className="kpi-card">
          <header className="kpi-card__header">
            <h2 className="text-[0.75rem] font-medium leading-[1.35] text-on-surface-muted">
              Rata-rata Saldo per Siswa
            </h2>
            <Users className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          </header>
          <p className="kpi-card__value text-on-surface">
            {formatRupiah(
              totalSchoolBalance / Math.max(1, state.students.filter((s) => s.active).length),
            )}
          </p>
          <p className="kpi-card__meta text-muted tabular-nums">
            {state.students.filter((s) => s.active).length} siswa aktif terdaftar
          </p>
        </article>
      </section>

      <section className="overflow-hidden rounded-md border border-outline bg-surface-card">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-outline px-4 py-3">
          <h2 className="text-[0.875rem] font-semibold text-on-surface">Distribusi Saldo per Kelas</h2>
          <div className="no-print flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <select
              aria-label="Filter bulan laporan"
              value={monthFilter}
              onChange={(e) => {
                setMonthFilter(e.target.value)
                setPage(1)
              }}
              className="h-9 w-full min-w-0 rounded-sm border border-outline bg-surface-card px-2.5 text-base font-medium text-on-surface focus:border-primary focus:outline-none sm:h-8 sm:w-auto sm:text-[0.75rem]"
            >
              <option value="Semua">Semua Bulan</option>
              {availableMonths.map((ym) => (
                <option key={ym} value={ym}>
                  {formatMonthKey(ym, { annotateOpening: true })}
                </option>
              ))}
            </select>
            <div className="grid w-full grid-cols-4 gap-0.5 rounded-md border border-outline bg-surface p-0.5 sm:inline-flex sm:w-auto sm:items-center sm:gap-0">
            {(['Semua', 1, 2, 3, 4, 5, 6] as const).map((g) => (
              <button
                key={String(g)}
                type="button"
                aria-pressed={gradeFilter === g}
                onClick={() => {
                  setGradeFilter(g)
                  setPage(1)
                }}
                className={`min-h-8 whitespace-nowrap rounded-xs px-2 py-1 text-[0.75rem] transition-colors sm:min-h-0 sm:px-2.5 ${
                  gradeFilter === g
                    ? 'border border-outline bg-surface-card font-semibold text-on-surface'
                    : 'border border-transparent font-medium text-on-surface-muted hover:text-on-surface'
                }`}
              >
                {g === 'Semua' ? 'Semua' : `Kls ${g}`}
              </button>
            ))}
            </div>
          </div>
        </header>

        <div tabIndex={0} role="region" aria-label="Tabel laporan saldo per kelas" className="table-scroll-region">
          <table className="responsive-table responsive-table--stackable">
            <thead>
              <tr className="text-[0.75rem] font-medium text-on-surface-muted">
                <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 ps-4 text-start font-medium">Kelas</th>
                <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-start font-medium">Wali Kelas</th>
                <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-end font-medium">Siswa</th>
                <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-start font-medium">Partisipasi</th>
                <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-end font-medium">Masuk ({monthFilter === 'Semua' ? 'Total' : formatMonthKey(monthFilter)})</th>
                <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-end font-medium">Keluar ({monthFilter === 'Semua' ? 'Total' : formatMonthKey(monthFilter)})</th>
                <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 pe-4 text-end font-medium">Total Saldo</th>
              </tr>
            </thead>
            <tbody>
              {pagedSummaries.map((c) => (
                <tr key={c.id}>
                  <td data-stack-hide-label="true" className="whitespace-nowrap px-3.5 py-2.5 ps-4">
                    <span className="class-badge font-semibold text-on-surface">{c.name}</span>
                  </td>
                  <td data-label="Wali" data-stack-align="end" className="whitespace-nowrap px-3.5 py-2.5 text-[0.8125rem] text-on-surface">
                    {c.teacherName}
                  </td>
                  <td data-label="Siswa" className="whitespace-nowrap px-3.5 py-2.5 text-end text-[0.8125rem] text-on-surface-muted tabular-nums">
                    {c.studentCount}
                  </td>
                  <td data-label="Partisipasi" data-stack-span="full" className="min-w-[9.5rem] px-3.5 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className="h-full rounded-full bg-deposit"
                          style={{ width: `${Math.min(100, c.participationPct)}%` }}
                        />
                      </div>
                      <span className="w-9 shrink-0 text-end text-[0.75rem] text-on-surface-muted tabular-nums">
                        {c.participationPct}%
                      </span>
                    </div>
                  </td>
                  <td data-label="Masuk" className="whitespace-nowrap px-3.5 py-2.5 text-end text-[0.8125rem] font-medium text-on-deposit-subtle tabular-nums">
                    {c.periodDep > 0 ? formatRupiah(c.periodDep, { signed: true }) : '—'}
                  </td>
                  <td data-label="Keluar" data-stack-align="end" className="whitespace-nowrap px-3.5 py-2.5 text-end text-[0.8125rem] font-medium text-on-withdrawal-subtle tabular-nums">
                    {c.periodWd > 0 ? formatRupiah(-c.periodWd, { signed: true }) : '—'}
                  </td>
                  <td data-label="Total Saldo" data-stack-span="full" className="whitespace-nowrap px-3.5 py-2.5 pe-4 text-end">
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-[0.8125rem] font-semibold text-on-surface tabular-nums">
                        {formatRupiah(c.balance)}
                      </span>
                      <div className="h-1 w-24 overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${Math.round((c.balance / maxBalance) * 100)}%` }}
                        />
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <Pagination
          currentPage={safePage}
          totalItems={classSummaries.length}
          pageSize={DEFAULT_PAGE_SIZE}
          onPageChange={setPage}
          itemLabel="kelas"
          className="no-print"
        />
      </section>
    </>
  )
}
