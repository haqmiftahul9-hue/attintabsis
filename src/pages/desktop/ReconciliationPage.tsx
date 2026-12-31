import { useMemo, useState } from 'react'
import { CheckCircle2, Check, ClipboardCheck, Clock } from 'lucide-react'
import { Pagination, DEFAULT_PAGE_SIZE } from '@/components/ui/Pagination'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import { formatDateKeyShort, formatRupiah, formatTimeWib, getTransactionDateKey } from '@/lib/format'
import type { Transaction } from '@/types/savings'

export function ReconciliationPage() {
  const {
    state,
    pendingCashAmount,
    pendingTransactions,
    verifyTransaction,
    verifyClassPending,
    verifyAllPending,
  } = useSavings()
  const { notify } = useToast()
  const [page, setPage] = useState(1)

  const totalPendingClasses = useMemo(() => {
    const ids = new Set(pendingTransactions.map((t) => t.classId))
    return ids.size
  }, [pendingTransactions])

  const classTotalsMap = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>()
    for (const tx of pendingTransactions) {
      const curr = map.get(tx.classId) ?? { count: 0, total: 0 }
      curr.count += 1
      curr.total += tx.amount
      map.set(tx.classId, curr)
    }
    return map
  }, [pendingTransactions])

  const totalPages = Math.max(1, Math.ceil(pendingTransactions.length / DEFAULT_PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedPending = pendingTransactions.slice(
    (safePage - 1) * DEFAULT_PAGE_SIZE,
    safePage * DEFAULT_PAGE_SIZE,
  )

  const groupedPageByClass = useMemo(() => {
    const map = new Map<string, { className: string; teacher: string; items: Transaction[] }>()
    for (const tx of pagedPending) {
      const existing = map.get(tx.classId)
      if (existing) {
        existing.items.push(tx)
      } else {
        const cls = state.classes.find((c) => c.id === tx.classId)
        map.set(tx.classId, {
          className: tx.className,
          teacher: cls?.teacherName ?? tx.actorName,
          items: [tx],
        })
      }
    }
    return Array.from(map.entries())
  }, [pagedPending, state.classes])

  const verifiedTodayTotal = useMemo(
    () =>
      state.transactions
        .filter((t) => t.isToday && t.type === 'Setor' && t.status === 'Diterima')
        .reduce((sum, t) => sum + t.amount, 0),
    [state.transactions],
  )

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[1.5rem] font-bold tracking-tight text-slate-900">
            Rekonsiliasi Kas Fisik
          </h1>
          <p className="mt-0.5 text-[0.875rem] text-slate-500">
            Cocokkan uang tunai yang diserahkan Wali Kelas dengan catatan setoran sistem.
          </p>
        </div>

        {pendingTransactions.length > 0 && (
          <button
            type="button"
            onClick={async () => {
              const res = await verifyAllPending()
              if (!res.ok) {
                notify({ message: res.error, tone: 'error' })
                return
              }
              notify({
                message: 'Semua kas fisik telah diverifikasi',
                description: `${res.count} transaksi berpindah ke status Diterima.`,
                tone: 'success',
              })
            }}
            className="press-scale inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-sm bg-primary px-3.5 text-[0.8125rem] font-semibold text-on-primary hover:bg-primary-hover sm:w-auto"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            Verifikasi Semua ({pendingTransactions.length})
          </button>
        )}
      </header>

      <section aria-label="Ringkasan rekonsiliasi" className="kpi-grid--3">
        <article className="kpi-card">
          <header className="kpi-card__header">
            <h2 className="text-[0.75rem] font-medium leading-[1.35] text-on-surface-muted">
              Belum Diverifikasi
            </h2>
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-on-audit-subtle" aria-hidden="true" />
          </header>
          <p className="kpi-card__value text-on-audit-subtle">
            {formatRupiah(pendingCashAmount)}
          </p>
          <p className="kpi-card__meta text-on-surface-muted tabular-nums">
            {pendingTransactions.length} setoran dari {totalPendingClasses} kelas
          </p>
        </article>
        <article className="kpi-card">
          <header className="kpi-card__header">
            <h2 className="text-[0.75rem] font-medium leading-[1.35] text-on-surface-muted">
              Kas Fisik Diterima (Hari Ini)
            </h2>
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-on-deposit-subtle" aria-hidden="true" />
          </header>
          <p className="kpi-card__value text-on-deposit-subtle">
            {formatRupiah(verifiedTodayTotal)}
          </p>
          <p className="kpi-card__meta text-on-surface-muted">Siap masuk buku kas utama</p>
        </article>
        <article className="kpi-card">
          <header className="kpi-card__header">
            <h2 className="text-[0.75rem] font-medium leading-[1.35] text-on-surface-muted">
              Status Harian
            </h2>
            <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          </header>
          <p className="kpi-card__value text-[1.125rem] font-semibold tracking-[-0.015em] text-on-surface">
            {pendingTransactions.length === 0 ? 'Rekonsiliasi Selesai' : 'Menunggu Serah Terima'}
          </p>
          <p className="kpi-card__meta text-on-surface-muted">
            {pendingTransactions.length === 0
              ? 'Seluruh setoran hari ini sudah cocok dengan kas fisik.'
              : 'Pastikan nominal fisik sesuai sebelum menekan Terima.'}
          </p>
        </article>
      </section>

      {pendingTransactions.length === 0 ? (
        <section className="card-shadow flex flex-col items-center justify-center gap-2.5 rounded-[32px] border border-slate-100 bg-white px-6 py-16 text-center">
          <div className="mb-1 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
          </div>
          <h2 className="text-[1.125rem] font-bold text-slate-900">Seluruh Kas Telah Terverifikasi</h2>
          <p className="max-w-md text-[0.875rem] text-slate-500">
            Tidak ada setoran berstatus menunggu saat ini. Setoran baru dari Wali Kelas akan muncul otomatis di halaman ini.
          </p>
        </section>
      ) : (
        <section className="flex flex-col gap-5">
          {groupedPageByClass.map(([classId, group]) => {
            const classMeta = classTotalsMap.get(classId) ?? { count: group.items.length, total: 0 }
            return (
              <div
                key={classId}
                aria-label={`Setoran belum verifikasi kelas ${group.className}`}
                className="card-shadow overflow-hidden rounded-[28px] border border-slate-100 bg-white"
              >
                <header className="flex flex-wrap items-center justify-between gap-3 border-b border-outline bg-surface px-4 py-3">
                  <div>
                    <h2 className="text-[0.875rem] font-semibold text-on-surface">
                      Kelas {group.className} — {group.teacher}
                    </h2>
                    <p className="text-[0.75rem] text-on-surface-muted tabular-nums">
                      {classMeta.count} setoran tertunda | Total {formatRupiah(classMeta.total)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await verifyClassPending(classId)
                      if (!res.ok) {
                        notify({ message: res.error, tone: 'error' })
                        return
                      }
                      notify({
                        message: `Kas kelas ${group.className} diterima`,
                        description: `${res.count} transaksi (${formatRupiah(classMeta.total)}) terverifikasi.`,
                        tone: 'success',
                      })
                    }}
                    className="press-scale inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-sm bg-primary px-3 text-[0.75rem] font-semibold text-on-primary hover:bg-primary-hover sm:h-8 sm:w-auto"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Verifikasi Kelas {group.className}
                  </button>
                </header>

                <div className="divide-y divide-outline">
                  {group.items.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex flex-col items-stretch justify-between gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:gap-3"
                    >
                      <div className="min-w-0">
                        <p className="break-words text-[0.8125rem] font-medium text-on-surface">
                          {tx.studentName}{' '}
                          <span className="font-mono text-[0.75rem] font-normal text-muted">{tx.studentNis}</span>
                          {tx.edited && (
                            <span className="ml-2 rounded-xs bg-audit-subtle px-1.5 py-0.5 text-[0.75rem] font-medium text-on-audit-subtle">
                              Diedit
                            </span>
                          )}
                        </p>
                        <p className="break-words text-[0.75rem] text-on-surface-muted tabular-nums">
                          {formatDateKeyShort(getTransactionDateKey(tx))} | {formatTimeWib(tx.createdAt)} |{' '}
                          {tx.note ?? 'Setoran tunai'}
                        </p>
                      </div>
                      <div className="flex w-full shrink-0 items-center justify-between gap-3 sm:w-auto sm:justify-end">
                        <span className="text-[0.875rem] font-bold text-on-deposit-subtle tabular-nums">
                          {formatRupiah(tx.amount, { signed: true })}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await verifyTransaction(tx.id)
                            if (!res.ok) {
                              notify({ message: res.error, tone: 'error' })
                              return
                            }
                            notify({
                              message: 'Setoran diverifikasi',
                              description: `${tx.studentName} (${formatRupiah(tx.amount)})`,
                              tone: 'success',
                            })
                          }}
                          className="h-8 rounded-sm border border-outline bg-surface-card px-3 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted sm:h-auto sm:px-2.5 sm:py-1"
                        >
                          Terima
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}

          <div className="overflow-hidden rounded-md border border-outline bg-surface-card">
            <Pagination
              currentPage={safePage}
              totalItems={pendingTransactions.length}
              pageSize={DEFAULT_PAGE_SIZE}
              onPageChange={setPage}
              itemLabel="setoran tertunda"
              className="border-t-0"
            />
          </div>
        </section>
      )}
    </>
  )
}
