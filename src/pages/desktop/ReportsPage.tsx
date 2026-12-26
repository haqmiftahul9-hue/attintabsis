import { useMemo, useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { Pagination, DEFAULT_PAGE_SIZE } from '@/components/ui/Pagination'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import { exportToCsv, formatRupiah } from '@/lib/format'

export function ReportsPage() {
  const { state, totalSchoolBalance, todayDeposits, todayWithdrawals } = useSavings()
  const { notify } = useToast()
  const [gradeFilter, setGradeFilter] = useState<'Semua' | number>('Semua')
  const [page, setPage] = useState(1)

  const classSummaries = useMemo(() => {
    return state.classes
      .filter((c) => gradeFilter === 'Semua' || c.grade === gradeFilter)
      .map((cls) => {
        const members = state.students.filter((s) => s.active && s.classId === cls.id)
        const balance = members.reduce((sum, s) => sum + s.balance, 0)
        const savedCount = members.filter((s) => s.savedToday).length
        const classTodayDep = state.transactions
          .filter((t) => t.classId === cls.id && t.isToday && t.type === 'Setor')
          .reduce((sum, t) => sum + t.amount, 0)
        const classTodayWd = state.transactions
          .filter((t) => t.classId === cls.id && t.isToday && t.type === 'Tarik')
          .reduce((sum, t) => sum + t.amount, 0)
        return {
          ...cls,
          studentCount: members.length,
          balance,
          savedCount,
          todayDep: classTodayDep,
          todayWd: classTodayWd,
          participationPct: members.length > 0 ? Math.round((savedCount / members.length) * 100) : 0,
        }
      })
  }, [state.classes, state.students, state.transactions, gradeFilter])

  const maxBalance = Math.max(...classSummaries.map((c) => c.balance), 1)
  const totalDisplayed = classSummaries.reduce((sum, c) => sum + c.balance, 0)
  const totalPages = Math.max(1, Math.ceil(classSummaries.length / DEFAULT_PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedSummaries = classSummaries.slice(
    (safePage - 1) * DEFAULT_PAGE_SIZE,
    safePage * DEFAULT_PAGE_SIZE,
  )

  const handleExport = () => {
    exportToCsv(
      `laporan-per-kelas-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Kelas', 'Wali Kelas', 'Jumlah Siswa', 'Siswa Menabung Hari Ini', 'Partisipasi (%)', 'Setoran Hari Ini (Rp)', 'Penarikan Hari Ini (Rp)', 'Total Saldo (Rp)'],
      classSummaries.map((c) => [
        c.name,
        c.teacherName,
        c.studentCount,
        c.savedCount,
        c.participationPct,
        c.todayDep,
        c.todayWd,
        c.balance,
      ]),
    )
    notify({ message: 'Laporan per kelas berhasil diekspor (CSV)', tone: 'success' })
  }

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.125rem] font-semibold tracking-[-0.02em] text-on-surface">
            Rekap &amp; Laporan
          </h1>
          <p className="mt-0.5 text-[0.8125rem] text-on-surface-muted">
            Ringkasan saldo, arus kas harian, dan tingkat partisipasi menabung tiap kelas.
          </p>
        </div>
        <div className="no-print flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="press-scale inline-flex h-9 items-center gap-1.5 rounded-sm border border-outline bg-surface-card px-3 text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export Excel (CSV)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="press-scale inline-flex h-9 items-center gap-1.5 rounded-sm bg-primary px-3 text-[0.8125rem] font-semibold text-on-primary hover:bg-primary-hover"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Cetak / PDF
          </button>
        </div>
      </header>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-md border border-outline bg-surface-card p-4">
          <p className="text-[0.75rem] text-on-surface-muted">Total Saldo Aktif</p>
          <p className="mt-1 text-[1.5rem] font-bold text-on-surface tabular-nums">
            {formatRupiah(gradeFilter === 'Semua' ? totalSchoolBalance : totalDisplayed)}
          </p>
        </div>
        <div className="rounded-md border border-outline bg-surface-card p-4">
          <p className="text-[0.75rem] text-on-surface-muted">Arus Masuk Bersih Hari Ini</p>
          <p className="mt-1 text-[1.5rem] font-bold text-on-deposit-subtle tabular-nums">
            {formatRupiah(todayDeposits - todayWithdrawals, { signed: true })}
          </p>
        </div>
        <div className="rounded-md border border-outline bg-surface-card p-4">
          <p className="text-[0.75rem] text-on-surface-muted">Rata-rata Saldo per Siswa</p>
          <p className="mt-1 text-[1.5rem] font-bold text-on-surface tabular-nums">
            {formatRupiah(
              totalSchoolBalance / Math.max(1, state.students.filter((s) => s.active).length),
            )}
          </p>
        </div>
      </section>

      <section className="overflow-hidden rounded-md border border-outline bg-surface-card">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-outline px-4 py-3">
          <h2 className="text-[0.875rem] font-semibold text-on-surface">Distribusi Saldo per Kelas</h2>
          <div className="no-print inline-flex items-center rounded-md border border-outline bg-surface p-0.5">
            {(['Semua', 1, 2, 3, 4, 5, 6] as const).map((g) => (
              <button
                key={String(g)}
                type="button"
                aria-pressed={gradeFilter === g}
                onClick={() => {
                  setGradeFilter(g)
                  setPage(1)
                }}
                className={`rounded-xs px-2.5 py-1 text-[0.75rem] transition-colors ${
                  gradeFilter === g
                    ? 'border border-outline bg-surface-card font-semibold text-on-surface'
                    : 'border border-transparent font-medium text-on-surface-muted hover:text-on-surface'
                }`}
              >
                {g === 'Semua' ? 'Semua' : `Kls ${g}`}
              </button>
            ))}
          </div>
        </header>

        <div tabIndex={0} role="region" aria-label="Tabel laporan saldo per kelas" className="table-scroll-region">
          <table className="responsive-table">
            <thead>
              <tr className="border-b border-outline bg-surface text-[0.75rem] font-medium text-on-surface-muted">
                <th scope="col" className="px-4 py-2.5 text-start font-medium">Kelas</th>
                <th scope="col" className="px-4 py-2.5 text-start font-medium">Wali Kelas</th>
                <th scope="col" className="px-4 py-2.5 text-end font-medium">Siswa</th>
                <th scope="col" className="px-4 py-2.5 text-start font-medium">Partisipasi</th>
                <th scope="col" className="px-4 py-2.5 text-end font-medium">Masuk Hari Ini</th>
                <th scope="col" className="px-4 py-2.5 text-end font-medium">Total Saldo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {pagedSummaries.map((c) => (
                <tr key={c.id} className="hover:bg-surface">
                  <td className="px-4 py-2.5 font-mono text-[0.8125rem] font-semibold text-on-surface">
                    {c.name}
                  </td>
                  <td className="px-4 py-2.5 text-[0.8125rem] text-on-surface">{c.teacherName}</td>
                  <td className="px-4 py-2.5 text-end text-[0.8125rem] text-on-surface-muted tabular-nums">
                    {c.studentCount}
                  </td>
                  <td className="min-w-[10rem] px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className="h-full rounded-full bg-deposit"
                          style={{ width: `${Math.min(100, c.participationPct)}%` }}
                        />
                      </div>
                      <span className="w-9 text-end text-[0.75rem] text-on-surface-muted tabular-nums">
                        {c.participationPct}%
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-end text-[0.8125rem] font-medium text-on-deposit-subtle tabular-nums">
                    {c.todayDep > 0 ? formatRupiah(c.todayDep, { signed: true }) : '—'}
                  </td>
                  <td className="px-4 py-2.5 text-end">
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
