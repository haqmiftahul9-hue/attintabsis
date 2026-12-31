import { useState } from 'react'
import { Check, CheckCheck, PencilLine, Trash2 } from 'lucide-react'
import { Pagination, DEFAULT_PAGE_SIZE } from '@/components/ui/Pagination'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import { formatFullDateTime, formatRupiah } from '@/lib/format'

export function AuditLogPage() {
  const { state, unreadAuditCount, acknowledgeAudit, acknowledgeAllAudits } = useSavings()
  const { notify } = useToast()
  const [page, setPage] = useState(1)

  const totalPages = Math.max(1, Math.ceil(state.auditLogs.length / DEFAULT_PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedLogs = state.auditLogs.slice(
    (safePage - 1) * DEFAULT_PAGE_SIZE,
    safePage * DEFAULT_PAGE_SIZE,
  )

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.125rem] font-semibold tracking-[-0.02em] text-on-surface">
            Log Edit &amp; Audit
          </h1>
          <p className="mt-0.5 text-[0.8125rem] text-on-surface-muted">
            Jejak audit permanen untuk setiap koreksi dan penghapusan transaksi oleh Wali Kelas maupun Admin TU.
          </p>
        </div>

        {unreadAuditCount > 0 && (
          <button
            type="button"
            onClick={async () => {
              const res = await acknowledgeAllAudits()
              if (!res.ok) {
                notify({ message: res.error, tone: 'error' })
                return
              }
              notify({
                message: 'Semua log ditandai sudah ditinjau',
                tone: 'success',
              })
            }}
            className="press-scale inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-sm border border-outline bg-surface-card px-3 text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted sm:w-auto"
          >
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            Tandai Semua Ditinjau ({unreadAuditCount})
          </button>
        )}
      </header>

      <section className="overflow-hidden rounded-md border border-outline bg-surface-card">
        {pagedLogs.length === 0 ? (
          <p className="px-6 py-12 text-center text-[0.8125rem] text-muted">
            Belum ada riwayat perubahan atau penghapusan transaksi.
          </p>
        ) : (
          <div className="divide-y divide-outline">
            {pagedLogs.map((log) => {
              const isDelete = log.action === 'delete'
              const delta = log.newAmount - log.previousAmount
              return (
                <article
                  key={log.id}
                  className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                    log.acknowledged
                      ? 'bg-surface-card'
                      : isDelete
                        ? 'bg-withdrawal-subtle/35'
                        : 'bg-audit-subtle/35'
                  }`}
                >
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {isDelete ? (
                        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xs bg-withdrawal-subtle px-2 py-0.5 text-[0.75rem] font-medium text-on-withdrawal-subtle">
                          <Trash2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{log.acknowledged ? 'Hapus · Ditinjau' : 'Transaksi Dihapus'}</span>
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xs bg-audit-subtle px-2 py-0.5 text-[0.75rem] font-medium text-on-audit-subtle">
                          <PencilLine className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{log.acknowledged ? 'Ditinjau' : 'Perlu Tinjauan'}</span>
                        </span>
                      )}
                      <span className="text-[0.8125rem] font-semibold text-on-surface">
                        {log.actorName} ({log.actorRole})
                      </span>
                      <span className="class-badge">
                        Kelas {log.className}
                      </span>
                    </div>

                    <p className="break-words text-[0.8125rem] text-on-surface">
                      Siswa: <strong>{log.studentName}</strong>{' '}
                      <span className="font-mono text-[0.75rem] text-muted">({log.studentNis})</span>
                      {' | '}No. Struk{' '}
                      <span className="font-mono text-[0.75rem] text-on-surface-muted">{log.receiptNo}</span>
                    </p>

                    <div className="flex flex-wrap items-center gap-2 text-[0.875rem] tabular-nums">
                      {isDelete ? (
                        <>
                          <span className="text-muted line-through">{formatRupiah(log.previousAmount)}</span>
                          <span className="rounded-xs bg-withdrawal-subtle px-1.5 py-0.5 text-[0.75rem] font-medium text-on-withdrawal-subtle">
                            Dihapus
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-muted line-through">{formatRupiah(log.previousAmount)}</span>
                          <span className="text-muted" aria-hidden="true">
                            →
                          </span>
                          <span className="font-bold text-on-surface">{formatRupiah(log.newAmount)}</span>
                          {delta !== 0 && (
                            <span
                              className={`rounded-xs px-1.5 py-0.5 text-[0.75rem] font-medium ${
                                delta > 0
                                  ? 'bg-deposit-subtle text-on-deposit-subtle'
                                  : 'bg-withdrawal-subtle text-on-withdrawal-subtle'
                              }`}
                            >
                              {formatRupiah(delta, { signed: true })}
                            </span>
                          )}
                        </>
                      )}
                    </div>

                    <p className="text-[0.75rem] text-on-surface-muted">
                      Alasan {isDelete ? 'penghapusan' : 'perubahan'}:{' '}
                      <span className="font-medium text-on-surface">{log.reason}</span>
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-row flex-wrap items-center justify-between gap-2 sm:flex-col sm:items-end sm:gap-3">
                    <span className="text-[0.75rem] text-muted tabular-nums">
                      {formatFullDateTime(log.createdAt)}
                    </span>
                    {!log.acknowledged ? (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await acknowledgeAudit(log.id)
                          if (!res.ok) {
                            notify({ message: res.error, tone: 'error' })
                            return
                          }
                          notify({ message: 'Log aktivitas ditandai ditinjau', tone: 'info' })
                        }}
                        className="inline-flex items-center gap-1 rounded-sm border border-outline bg-surface-card px-2.5 py-1 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Tandai Ditinjau
                      </button>
                    ) : (
                      <span className="text-[0.75rem] font-medium text-muted">Sudah diverifikasi</span>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}

        <Pagination
          currentPage={safePage}
          totalItems={state.auditLogs.length}
          pageSize={DEFAULT_PAGE_SIZE}
          onPageChange={setPage}
          itemLabel="log"
        />
      </section>
    </>
  )
}
