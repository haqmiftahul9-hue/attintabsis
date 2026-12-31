import { useMemo, useState } from 'react'
import { ArrowRight, CheckCircle2, AlertTriangle } from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { Pagination, DEFAULT_PAGE_SIZE } from '@/components/ui/Pagination'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'

export function BatchPromotionPage() {
  const { state, runBatchPromotion } = useSavings()
  const { notify } = useToast()

  const defaultMapping = useMemo<Record<string, string | 'ALUMNI'>>(() => {
    const map: Record<string, string | 'ALUMNI'> = {}
    for (const cls of state.classes) {
      if (cls.grade >= 6) {
        map[cls.id] = 'ALUMNI'
      } else {
        const suffix = cls.name.slice(1)
        const nextClass = `${cls.grade + 1}${suffix}`
        map[cls.id] = state.classes.some((c) => c.id === nextClass) ? nextClass : cls.id
      }
    }
    return map
  }, [state.classes])

  const [mapping, setMapping] = useState<Record<string, string | 'ALUMNI'>>(defaultMapping)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [doneCount, setDoneCount] = useState<number | null>(null)
  const [page, setPage] = useState(1)
  const [submitting, setSubmitting] = useState(false)

  const promotionPreview = useMemo(() => {
    return state.classes.map((cls) => {
      const count = state.students.filter((s) => s.active && s.classId === cls.id).length
      const target = mapping[cls.id] ?? defaultMapping[cls.id] ?? cls.id
      return {
        classId: cls.id,
        className: cls.name,
        count,
        target,
        changed: target !== cls.id && count > 0,
      }
    })
  }, [state.classes, state.students, mapping, defaultMapping])

  const totalAffected = promotionPreview
    .filter((p) => p.changed)
    .reduce((sum, p) => sum + p.count, 0)

  const totalPages = Math.max(1, Math.ceil(promotionPreview.length / DEFAULT_PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedPreview = promotionPreview.slice(
    (safePage - 1) * DEFAULT_PAGE_SIZE,
    safePage * DEFAULT_PAGE_SIZE,
  )

  const handleExecute = async () => {
    if (submitting) return
    setSubmitting(true)
    try {
      const effectiveMapping: Record<string, string | 'ALUMNI'> = {}
      for (const cls of state.classes) {
        effectiveMapping[cls.id] = mapping[cls.id] ?? defaultMapping[cls.id] ?? cls.id
      }
      const res = await runBatchPromotion(effectiveMapping)
      if (!res.ok) {
        notify({ message: res.error, tone: 'error' })
        return
      }
      setConfirmOpen(false)
      setDoneCount(res.affectedCount)
      notify({
        message: 'Kenaikan kelas massal selesai',
        description: `${res.affectedCount} siswa berhasil diperbarui ke rombongan belajar baru.`,
        tone: 'success',
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.125rem] font-semibold tracking-[-0.02em] text-on-surface">
            Kenaikan Kelas Massal
          </h1>
          <p className="mt-0.5 text-[0.8125rem] text-on-surface-muted">
            Pindahkan rombongan belajar secara serentak untuk tahun ajaran berikutnya. Saldo setiap siswa tetap utuh.
          </p>
        </div>

        <button
          type="button"
          disabled={totalAffected === 0}
          onClick={() => setConfirmOpen(true)}
          className="press-scale inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-sm bg-primary px-3.5 text-[0.8125rem] font-semibold text-on-primary disabled:cursor-not-allowed disabled:opacity-45 hover:bg-primary-hover sm:w-auto"
        >
          Proses Kenaikan ({totalAffected} Siswa)
        </button>
      </header>

      {doneCount !== null && (
        <div
          className="flex items-center gap-2.5 rounded-md border border-deposit-border bg-deposit-subtle px-4 py-3 text-[0.8125rem] text-on-deposit-subtle"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Pembaruan tahun ajaran selesai. Sebanyak <strong>{doneCount} siswa</strong> telah dipindahkan ke kelas tujuan.
          </span>
        </div>
      )}

      <section className="overflow-hidden rounded-md border border-outline bg-surface-card">
        <div className="border-b border-outline bg-surface px-4 py-2.5 text-[0.75rem] font-medium text-on-surface-muted">
          Pemetaan kelas asal ke kelas tujuan ({state.academicYear})
        </div>

        <div className="divide-y divide-outline">
          {pagedPreview.map((row) => (
            <div
              key={row.classId}
              className="flex flex-col items-stretch gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2.5 sm:flex-nowrap sm:gap-3">
                <span className="inline-flex h-8 shrink-0 items-center justify-center whitespace-nowrap rounded-sm border border-outline bg-surface px-3 font-sans text-[0.75rem] font-semibold text-on-surface sm:min-w-[8.75rem]">
                  {row.className}
                </span>
                <div className="min-w-0">
                  <p className="text-[0.8125rem] font-medium text-on-surface tabular-nums">
                    {row.count} siswa aktif
                  </p>
                  <p className="break-words text-[0.75rem] text-muted">
                    {row.target === 'ALUMNI'
                      ? 'Dinyatakan lulus & dipindah ke arsip Alumni'
                      : row.target === row.classId
                        ? 'Tetap di kelas saat ini'
                        : `Naik ke Kelas ${row.target}`}
                  </p>
                </div>
              </div>

              <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:gap-2.5">
                <ArrowRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                <select
                  aria-label={`Kelas tujuan untuk Kelas ${row.className}`}
                  value={row.target}
                  onChange={(e) =>
                    setMapping((prev) => ({
                      ...prev,
                      [row.classId]: e.target.value,
                    }))
                  }
                  className="h-9 min-w-0 flex-1 rounded-sm border border-outline bg-surface-card px-2.5 text-base font-medium focus:border-primary focus:outline-none sm:flex-none sm:text-[0.8125rem]"
                >
                  <option value={row.classId}>Tetap ({row.className})</option>
                  {state.classes
                    .filter((c) => c.id !== row.classId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        Kelas {c.name}
                      </option>
                    ))}
                  <option value="ALUMNI">Lulus / Alumni</option>
                </select>
              </div>
            </div>
          ))}
        </div>

        <Pagination
          currentPage={safePage}
          totalItems={promotionPreview.length}
          pageSize={DEFAULT_PAGE_SIZE}
          onPageChange={setPage}
          itemLabel="kelas"
        />
      </section>

      <NativeDialog open={confirmOpen} onClose={() => setConfirmOpen(false)} labelledBy="promo-confirm-title">
        <div className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-lg border border-outline bg-surface-card p-4 text-on-surface shadow-[var(--shadow-overlay)] sm:p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-on-audit-subtle" aria-hidden="true" />
            <div>
              <h1 id="promo-confirm-title" className="text-[1rem] font-semibold">
                Konfirmasi Kenaikan Kelas
              </h1>
              <p className="mt-1 text-[0.8125rem] leading-[1.45] text-on-surface-muted">
                Sebanyak <strong className="text-on-surface tabular-nums">{totalAffected} siswa</strong> akan
                dipindahkan sesuai pemetaan dan tahun ajaran akan diperbarui. Saldo tabungan masing-masing siswa tidak berubah.
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              autoFocus
              onClick={() => setConfirmOpen(false)}
              className="h-9 rounded-sm border border-outline bg-surface-card text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleExecute()}
              className="h-9 rounded-sm bg-primary text-[0.8125rem] font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60"
            >
              {submitting ? 'Memproses…' : 'Ya, Proses Sekarang'}
            </button>
          </div>
        </div>
      </NativeDialog>
    </>
  )
}
