import { useEffect, useRef, useState } from 'react'
import { AlertCircle, AlertTriangle, X } from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import { formatDateKeyShort, formatRupiah, getTransactionDateKey } from '@/lib/format'
import type { Transaction } from '@/types/savings'

interface DeleteTransactionDialogProps {
  transaction: Transaction | null
  actorName: string
  actorRole: 'Admin TU' | 'Wali Kelas'
  onClose: () => void
}

export function DeleteTransactionDialog({
  transaction,
  actorName,
  actorRole,
  onClose,
}: DeleteTransactionDialogProps) {
  const { state, deleteTransaction } = useSavings()
  const { notify } = useToast()

  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const reasonRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (transaction) {
      setReason('')
      setError('')
      setSubmitting(false)
    }
  }, [transaction])

  const student = transaction ? state.students.find((s) => s.id === transaction.studentId) : undefined
  const projectedBalance =
    transaction && student
      ? transaction.type === 'Setor'
        ? student.balance - transaction.amount
        : student.balance + transaction.amount
      : null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!transaction || submitting) return

    if (reason.trim().length < 5) {
      setError('Alasan penghapusan wajib diisi (minimal 5 karakter).')
      reasonRef.current?.focus()
      return
    }

    setSubmitting(true)
    try {
      const res = await deleteTransaction({
        transactionId: transaction.id,
        reason,
        actorName,
        actorRole,
      })

      if (!res.ok) {
        setError(res.error)
        return
      }

      notify({
        message: 'Transaksi berhasil dihapus',
        description: `${transaction.studentName} (${formatRupiah(transaction.amount)}). Tercatat di Log Aktivitas.`,
        tone: 'info',
      })
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <NativeDialog
      open={Boolean(transaction)}
      onClose={onClose}
      labelledBy="delete-tx-title"
    >
      {transaction && (
        <div className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-lg border border-outline bg-surface-card p-4 text-on-surface shadow-[var(--shadow-overlay)] sm:p-5">
          <header className="mb-3 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-on-withdrawal-subtle" aria-hidden="true" />
              <div>
                <h1 id="delete-tx-title" className="text-[1rem] font-semibold tracking-[-0.015em]">
                  Hapus Transaksi?
                </h1>
                <p className="mt-0.5 font-mono text-[0.75rem] text-muted tabular-nums">
                  {transaction.receiptNo}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog hapus transaksi"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-outline text-on-surface-muted hover:bg-surface-muted"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          <div className="rounded-sm border border-outline bg-surface p-3 text-[0.75rem]">
            <dl className="space-y-1">
              <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
                <dt className="text-muted">Siswa</dt>
                <dd className="min-w-0 break-words text-end font-semibold text-on-surface">
                  {transaction.studentName} ({transaction.className})
                </dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
                <dt className="text-muted">Tanggal</dt>
                <dd className="text-end tabular-nums text-on-surface">
                  {formatDateKeyShort(getTransactionDateKey(transaction))}
                </dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
                <dt className="text-muted">Jenis &amp; Nominal</dt>
                <dd
                  className={`text-end font-semibold tabular-nums ${
                    transaction.type === 'Setor' ? 'text-on-deposit-subtle' : 'text-on-withdrawal-subtle'
                  }`}
                >
                  {transaction.type}{' '}
                  {formatRupiah(transaction.type === 'Setor' ? transaction.amount : -transaction.amount, {
                    signed: true,
                  })}
                </dd>
              </div>
              {student && projectedBalance !== null && (
                <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5 border-t border-outline pt-1.5">
                  <dt className="text-muted">Dampak Saldo</dt>
                  <dd className={`text-end font-semibold tabular-nums ${projectedBalance < 0 ? 'text-on-withdrawal-subtle' : 'text-on-surface'}`}>
                    {formatRupiah(student.balance)} → {formatRupiah(projectedBalance)}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-3.5 flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[0.75rem] font-medium text-on-surface">Alasan Penghapusan (Wajib)</span>
              <textarea
                ref={reasonRef}
                rows={2}
                placeholder="Contoh: Salah input siswa / transaksi ganda…"
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value)
                  if (error) setError('')
                }}
                className="w-full rounded-sm border border-outline bg-surface px-3 py-2 text-base text-on-surface placeholder:text-muted focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
            </label>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-sm border border-withdrawal-border bg-withdrawal-subtle px-3 py-2 text-[0.75rem] text-on-withdrawal-subtle"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <p className="text-[0.75rem] text-on-surface-muted">
              Penghapusan akan dicatat permanen di Log Aktivitas TU dan saldo siswa disesuaikan otomatis.
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-sm border border-outline bg-surface-card text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="h-9 rounded-sm bg-withdrawal text-[0.8125rem] font-semibold text-on-primary hover:bg-on-withdrawal-subtle disabled:opacity-60"
              >
                {submitting ? 'Menghapus…' : 'Hapus Transaksi'}
              </button>
            </div>
          </form>
        </div>
      )}
    </NativeDialog>
  )
}
