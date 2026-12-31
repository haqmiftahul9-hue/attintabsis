import { useEffect, useRef, useState } from 'react'
import { Info, X, AlertCircle, Calendar } from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import {
  getTodayWib,
  formatPlainNumber,
  formatRupiah,
  formatRupiahInput,
  formatTimeWib,
  getTransactionDateKey,
  parseRupiahInput,
} from '@/lib/format'
import type { Transaction } from '@/types/savings'

interface EditTransactionSheetProps {
  transaction: Transaction | null
  variant?: 'sheet' | 'modal'
  actorName?: string
  actorRole?: 'Wali Kelas' | 'Admin TU'
  onClose: () => void
}

/**
 * Edit Transaksi bottom sheet (mobile) or centered modal (desktop),
 * with nominal, saving date, note, mandatory audit reason, and balance impact preview.
 */
export function EditTransactionSheet({
  transaction,
  variant = 'sheet',
  actorName = 'Wali Kelas',
  actorRole = 'Wali Kelas',
  onClose,
}: EditTransactionSheetProps) {
  const { state, editTransaction } = useSavings()
  const { notify } = useToast()
  const todayWib = getTodayWib()

  const [amountRaw, setAmountRaw] = useState('')
  const [txDate, setTxDate] = useState(todayWib)
  const [note, setNote] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [dragOffset, setDragOffset] = useState(0)
  const dragStartYRef = useRef<number | null>(null)
  const amountInputRef = useRef<HTMLInputElement>(null)
  const reasonInputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (transaction) {
      setAmountRaw(formatPlainNumber(transaction.amount))
      setTxDate(getTransactionDateKey(transaction))
      setNote(transaction.note ?? '')
      setReason(transaction.editReason ?? '')
      setError('')
      setDragOffset(0)
    }
  }, [transaction])

  const student = transaction ? state.students.find((s) => s.id === transaction.studentId) : undefined
  const parsedAmount = parseRupiahInput(amountRaw)
  const projectedBalance =
    transaction && student && parsedAmount > 0
      ? transaction.type === 'Setor'
        ? student.balance + (parsedAmount - transaction.amount)
        : student.balance - (parsedAmount - transaction.amount)
      : null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!transaction || submitting) return

    const newAmount = parseRupiahInput(amountRaw)
    if (newAmount <= 0) {
      setError('Nominal baru harus lebih dari Rp 0.')
      amountInputRef.current?.focus()
      return
    }

    const originalDate = getTransactionDateKey(transaction)
    const amountChanged = newAmount !== transaction.amount
    const dateChanged = txDate !== originalDate
    const noteChanged = note.trim() !== (transaction.note ?? '')

    if (!amountChanged && !dateChanged && !noteChanged) {
      setError('Ubah nominal, tanggal, atau catatan terlebih dahulu sebelum menyimpan.')
      amountInputRef.current?.focus()
      return
    }
    if (reason.trim().length < 5) {
      setError('Alasan perubahan wajib diisi (minimal 5 karakter).')
      reasonInputRef.current?.focus()
      return
    }

    setSubmitting(true)
    try {
      const res = await editTransaction({
        transactionId: transaction.id,
        newAmount,
        transactionDate: txDate,
        note,
        reason,
        actorName,
        actorRole,
      })

      if (!res.ok) {
        setError(res.error)
        return
      }

      notify({
        message: 'Transaksi berhasil dikoreksi',
        description: amountChanged
          ? `${transaction.studentName}: ${formatRupiah(transaction.amount)} → ${formatRupiah(newAmount)}. Tercatat di Log Aktivitas.`
          : `${transaction.studentName}: detail transaksi diperbarui. Tercatat di Log Aktivitas.`,
        tone: 'info',
      })
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (variant !== 'sheet') return
    dragStartYRef.current = e.clientY
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return
    const delta = Math.max(0, e.clientY - dragStartYRef.current)
    setDragOffset(delta)
  }

  const handlePointerUp = () => {
    if (dragStartYRef.current === null) return
    if (dragOffset > 90) {
      onClose()
    }
    setDragOffset(0)
    dragStartYRef.current = null
  }

  return (
    <NativeDialog
      open={Boolean(transaction)}
      onClose={onClose}
      variant={variant}
      labelledBy="edit-sheet-title"
    >
      {transaction && (
        <div
          style={dragOffset > 0 ? { transform: `translateY(${dragOffset}px)` } : undefined}
          className={`flex max-h-[90dvh] flex-col gap-3.5 overflow-y-auto overscroll-contain bg-surface-card text-on-surface shadow-[var(--shadow-overlay)] ${
            variant === 'sheet'
              ? 'rounded-t-[14px] border-t border-outline px-4 pt-2.5 pb-[max(1.5rem,env(safe-area-inset-bottom))]'
              : 'rounded-lg border border-outline p-4 sm:p-5'
          }`}
        >
          {/* Sheet Drag Handle */}
          {variant === 'sheet' && (
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              aria-hidden="true"
              className="mx-auto flex w-16 cursor-grab touch-none justify-center py-1 active:cursor-grabbing"
            >
              <span className="h-1 w-10 rounded-full bg-outline-strong" />
            </div>
          )}

          {/* Header */}
          <header className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <h1
                id="edit-sheet-title"
                className="break-words text-[1rem] font-semibold leading-[1.3] tracking-[-0.015em] text-on-surface"
              >
                Edit {transaction.type === 'Setor' ? 'Setoran' : 'Penarikan'} {transaction.studentName}
              </h1>
              <p className="text-[0.75rem] text-on-surface-muted tabular-nums">
                NIS <span className="font-mono">{transaction.studentNis}</span> | Kelas {transaction.className} |{' '}
                {formatTimeWib(transaction.createdAt)}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panel edit"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-outline bg-surface-card text-on-surface-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          {/* Form */}
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[0.75rem] font-medium text-on-surface">
                Nominal {transaction.type === 'Setor' ? 'Setoran' : 'Penarikan'} (Rp)
              </span>
              <div className="flex items-center rounded-sm border border-outline bg-surface px-3 py-2 focus-within:border-primary focus-within:bg-surface-card focus-within:ring-1 focus-within:ring-primary">
                <span className="mr-2 text-[0.8125rem] font-medium text-muted">Rp</span>
                <input
                  ref={amountInputRef}
                  type="text"
                  name="newAmount"
                  inputMode="numeric"
                  autoComplete="off"
                  autoFocus
                  value={amountRaw}
                  onChange={(e) => {
                    setAmountRaw(formatRupiahInput(e.target.value))
                    if (error) setError('')
                  }}
                  className="w-full border-0 bg-transparent p-0 text-base font-semibold text-on-surface tabular-nums focus:outline-none sm:text-[0.875rem]"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1 text-[0.75rem] tabular-nums">
                <span className="text-muted">
                  Nominal sebelumnya: {formatRupiah(transaction.amount)}
                </span>
                {student && projectedBalance !== null && parsedAmount !== transaction.amount && (
                  <span
                    className={`font-medium ${
                      projectedBalance < 0 ? 'text-on-withdrawal-subtle' : 'text-on-surface'
                    }`}
                  >
                    Saldo akhir: {formatRupiah(projectedBalance)}
                  </span>
                )}
              </div>
            </label>

            <div className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="flex min-w-0 flex-col gap-1">
                <span className="inline-flex items-center gap-1 text-[0.75rem] font-medium text-on-surface">
                  <Calendar className="h-3 w-3 text-muted" aria-hidden="true" />
                  Tanggal Menabung
                </span>
                <input
                  type="date"
                  name="transactionDate"
                  value={txDate}
                  max={todayWib}
                  onChange={(e) => {
                    if (e.target.value) setTxDate(e.target.value)
                    if (error) setError('')
                  }}
                  className="h-9 w-full min-w-0 rounded-sm border border-outline bg-surface px-2.5 text-base font-medium text-on-surface tabular-nums focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
                />
              </label>

              <label className="flex min-w-0 flex-col gap-1">
                <span className="text-[0.75rem] font-medium text-on-surface">Catatan</span>
                <input
                  type="text"
                  name="note"
                  placeholder="Keterangan transaksi…"
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value)
                    if (error) setError('')
                  }}
                  className="h-9 w-full min-w-0 rounded-sm border border-outline bg-surface px-2.5 text-base text-on-surface placeholder:text-muted focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-[0.75rem] font-medium text-on-surface">Alasan Perubahan (Wajib)</span>
              <textarea
                ref={reasonInputRef}
                name="reason"
                rows={2}
                placeholder="Contoh: Salah ketik nol saat input setoran pagi…"
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value)
                  if (error) setError('')
                }}
                className="w-full rounded-sm border border-outline bg-surface px-3 py-2 text-base leading-[1.45] text-on-surface placeholder:text-muted focus:border-primary focus:bg-surface-card focus:ring-1 focus:ring-primary focus:outline-none sm:text-[0.8125rem]"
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

            {/* Subtle Amber Audit Notice */}
            <div
              role="note"
              className="flex items-center gap-2.5 rounded-sm border border-audit-border bg-audit-subtle px-3 py-2"
            >
              <Info className="h-4 w-4 shrink-0 text-on-audit-subtle" aria-hidden="true" />
              <span className="text-[0.75rem] font-medium text-on-audit-subtle">
                Perubahan akan tercatat di Log Aktivitas TU
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="press-scale inline-flex h-10 items-center justify-center rounded-sm border border-outline bg-surface-card px-3 text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="press-scale inline-flex h-10 items-center justify-center rounded-sm bg-primary px-3 text-[0.8125rem] font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60"
              >
                {submitting ? 'Menyimpan…' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </NativeDialog>
  )
}
