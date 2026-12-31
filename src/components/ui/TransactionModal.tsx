import { useEffect, useMemo, useRef, useState } from 'react'
import { X, AlertCircle, Calendar } from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import { getTodayWib, formatRupiah, formatRupiahInput, parseRupiahInput } from '@/lib/format'
import type { Transaction, TransactionType } from '@/types/savings'

interface TransactionModalProps {
  open: boolean
  defaultType: TransactionType
  defaultStudentId?: string
  actorName?: string
  actorRole?: 'Admin TU' | 'Wali Kelas'
  onClose: () => void
  onSuccess?: (tx: Transaction) => void
}

const QUICK_AMOUNTS = [10_000, 20_000, 50_000, 100_000, 200_000]

export function TransactionModal({
  open,
  defaultType,
  defaultStudentId,
  actorName = 'Admin Tata Usaha',
  actorRole = 'Admin TU',
  onClose,
  onSuccess,
}: TransactionModalProps) {
  const { state, recordTransaction } = useSavings()
  const { notify } = useToast()
  const todayWib = getTodayWib()

  const [type, setType] = useState<TransactionType>(defaultType)
  const [classFilter, setClassFilter] = useState<string>('Semua')
  const [studentId, setStudentId] = useState<string>('')
  const [amountRaw, setAmountRaw] = useState<string>('')
  const [txDate, setTxDate] = useState<string>(todayWib)
  const [note, setNote] = useState<string>('')
  const [error, setError] = useState<string>('')
  const [submitting, setSubmitting] = useState(false)
  const amountRef = useRef<HTMLInputElement>(null)
  const wasOpenRef = useRef(false)

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current
    wasOpenRef.current = open
    if (!justOpened) return

    setType(defaultType)
    setError('')
    setNote('')
    setAmountRaw('')
    setTxDate(getTodayWib())
    setSubmitting(false)

    if (defaultStudentId) {
      const s = state.students.find((st) => st.id === defaultStudentId && st.active)
      if (s) {
        setClassFilter(s.classId)
        setStudentId(s.id)
        return
      }
    }

    const firstActive = state.students.find((st) => st.active)
    if (firstActive) {
      setClassFilter(firstActive.classId)
      setStudentId(firstActive.id)
    } else {
      setClassFilter('Semua')
      setStudentId('')
    }
  }, [open, defaultType, defaultStudentId, state.students])

  const filteredStudents = useMemo(
    () =>
      state.students.filter(
        (s) => s.active && (classFilter === 'Semua' || s.classId === classFilter),
      ),
    [state.students, classFilter],
  )

  const selectedStudent = useMemo(
    () => filteredStudents.find((s) => s.id === studentId) ?? filteredStudents[0] ?? null,
    [studentId, filteredStudents],
  )

  const amountNum = parseRupiahInput(amountRaw)
  const projectedBalance = selectedStudent
    ? type === 'Setor'
      ? selectedStudent.balance + amountNum
      : selectedStudent.balance - amountNum
    : 0

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    if (!selectedStudent) {
      setError('Tidak ada siswa aktif yang dipilih.')
      return
    }
    if (amountNum <= 0) {
      setError('Masukkan nominal transaksi lebih dari Rp 0.')
      amountRef.current?.focus()
      return
    }
    if (type === 'Tarik' && amountNum > selectedStudent.balance) {
      setError(`Saldo ${selectedStudent.name} (${formatRupiah(selectedStudent.balance)}) tidak mencukupi.`)
      amountRef.current?.focus()
      return
    }

    setSubmitting(true)
    try {
      const res = await recordTransaction({
        studentId: selectedStudent.id,
        type,
        amount: amountNum,
        actorName,
        actorRole,
        status: actorRole === 'Admin TU' ? 'Diterima' : 'Menunggu',
        note,
        transactionDate: txDate,
      })

      if (!res.ok) {
        setError(res.error)
        return
      }

      notify({
        message: type === 'Setor' ? 'Setoran berhasil dicatat' : 'Penarikan dana dicatat',
        description: `${selectedStudent.name} (${selectedStudent.className}) ${formatRupiah(type === 'Setor' ? amountNum : -amountNum, { signed: true })}`,
        tone: 'success',
      })
      onSuccess?.(res.tx)
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <NativeDialog open={open} onClose={onClose} labelledBy="tx-modal-title">
      <div className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-lg border border-outline bg-surface-card p-4 text-on-surface shadow-[var(--shadow-overlay)] sm:p-5">
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h1 id="tx-modal-title" className="text-[1rem] font-semibold tracking-[-0.015em]">
              {type === 'Setor' ? 'Catat Setoran Tunai' : 'Catat Penarikan Dana'}
            </h1>
            <p className="mt-0.5 text-[0.75rem] text-on-surface-muted">
              Saldo siswa dan rekap kas sekolah akan diperbarui langsung.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form transaksi"
            className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-outline text-on-surface-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={handleSubmit} noValidate className="flex min-w-0 flex-col gap-3.5">
          {/* Type Switcher */}
          <fieldset className="flex flex-col gap-1.5">
            <legend className="text-[0.75rem] font-medium text-on-surface-muted">Jenis Transaksi</legend>
            <div className="grid grid-cols-2 rounded-md border border-outline bg-surface p-0.5">
              {(['Setor', 'Tarik'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={type === option}
                  onClick={() => {
                    setType(option)
                    setError('')
                  }}
                  className={`rounded-xs py-1.5 text-[0.8125rem] transition-colors ${
                    type === option
                      ? 'border border-outline bg-surface-card font-semibold text-on-surface'
                      : 'border border-transparent font-medium text-on-surface-muted hover:text-on-surface'
                  }`}
                >
                  {option === 'Setor' ? 'Setoran' : 'Penarikan'}
                </button>
              ))}
            </div>
          </fieldset>

          {/* Class + Student */}
          <div className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-[9.5rem_minmax(0,1fr)]">
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-[0.75rem] font-medium text-on-surface">Kelas</span>
              <select
                name="classFilter"
                value={classFilter}
                onChange={(e) => {
                  const nextCls = e.target.value
                  setClassFilter(nextCls)
                  const first = state.students.find((s) => s.active && (nextCls === 'Semua' || s.classId === nextCls))
                  setStudentId(first?.id ?? '')
                  setError('')
                }}
                className="h-10 w-full min-w-0 rounded-sm border border-outline bg-surface-card px-2.5 text-base focus:border-primary focus:outline-none sm:text-[0.8125rem]"
              >
                <option value="Semua">Semua</option>
                {state.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-[0.75rem] font-medium text-on-surface">Nama Siswa</span>
              <select
                name="studentId"
                value={selectedStudent?.id ?? ''}
                disabled={filteredStudents.length === 0}
                onChange={(e) => {
                  setStudentId(e.target.value)
                  setError('')
                }}
                className="h-10 w-full min-w-0 rounded-sm border border-outline bg-surface-card px-2.5 text-base disabled:opacity-60 focus:border-primary focus:outline-none sm:text-[0.8125rem]"
              >
                {filteredStudents.length === 0 ? (
                  <option value="">Tidak ada siswa aktif</option>
                ) : (
                  filteredStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.nis})
                    </option>
                  ))
                )}
              </select>
            </label>
          </div>

          {/* Current & Projected Balance */}
          {selectedStudent && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-sm border border-outline bg-surface px-3 py-2 text-[0.75rem]">
              <span className="text-on-surface-muted">
                Saldo saat ini:{' '}
                <strong className="font-semibold text-on-surface tabular-nums">
                  {formatRupiah(selectedStudent.balance)}
                </strong>
              </span>
              {amountNum > 0 && (
                <span
                  className={`font-semibold tabular-nums ${
                    projectedBalance < 0
                      ? 'text-on-withdrawal-subtle'
                      : type === 'Setor'
                        ? 'text-on-deposit-subtle'
                        : 'text-on-surface'
                  }`}
                >
                  Akhir: {formatRupiah(projectedBalance)}
                </span>
              )}
            </div>
          )}

          {/* Amount Input */}
          <label className="flex flex-col gap-1">
            <span className="text-[0.75rem] font-medium text-on-surface">
              Nominal {type === 'Setor' ? 'Setoran' : 'Penarikan'} (Rp)
            </span>
            <div
              className={`flex items-center rounded-sm border bg-surface px-3 py-2 focus-within:bg-surface-card focus-within:ring-1 ${
                error
                  ? 'border-withdrawal focus-within:border-withdrawal focus-within:ring-withdrawal'
                  : 'border-outline focus-within:border-primary focus-within:ring-primary'
              }`}
            >
              <span className="mr-2 text-[0.8125rem] font-medium text-muted">Rp</span>
              <input
                ref={amountRef}
                type="text"
                name="amount"
                inputMode="numeric"
                autoComplete="off"
                autoFocus
                placeholder="50.000"
                value={amountRaw}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'tx-modal-error' : undefined}
                onChange={(e) => {
                  setAmountRaw(formatRupiahInput(e.target.value))
                  if (error) setError('')
                }}
                className="w-full border-0 bg-transparent p-0 text-base font-semibold text-on-surface tabular-nums placeholder:text-muted focus:outline-none sm:text-[0.9375rem]"
              />
            </div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {QUICK_AMOUNTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setAmountRaw(formatRupiahInput(String(preset)))
                    setError('')
                  }}
                  className="rounded-xs border border-outline bg-surface-card px-2 py-1 text-[0.75rem] font-medium text-on-surface-muted tabular-nums transition-colors hover:bg-surface-muted hover:text-on-surface"
                >
                  {preset / 1_000}rb
                </button>
              ))}
            </div>
          </label>

          {/* Date + Note */}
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
                }}
                className="h-10 w-full min-w-0 rounded-sm border border-outline bg-surface px-2.5 text-base font-medium text-on-surface tabular-nums focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
            </label>

            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-[0.75rem] font-medium text-on-surface">
                Catatan <span className="font-normal text-muted">(opsional)</span>
              </span>
              <input
                type="text"
                name="note"
                autoComplete="off"
                placeholder="Keperluan buku…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="h-10 w-full min-w-0 rounded-sm border border-outline bg-surface px-3 text-base text-on-surface placeholder:text-muted focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
            </label>
          </div>

          {error && (
            <div
              id="tx-modal-error"
              role="alert"
              className="flex items-start gap-2 rounded-sm border border-withdrawal-border bg-withdrawal-subtle px-3 py-2 text-[0.75rem] text-on-withdrawal-subtle"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-1 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="press-scale inline-flex h-10 items-center justify-center rounded-sm border border-outline bg-surface-card px-3 text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!selectedStudent || submitting}
              className={`press-scale inline-flex h-10 items-center justify-center rounded-sm px-3 text-[0.8125rem] font-semibold text-on-primary disabled:opacity-45 ${
                type === 'Tarik'
                  ? 'bg-withdrawal hover:bg-on-withdrawal-subtle'
                  : 'bg-primary hover:bg-primary-hover'
              }`}
            >
              {submitting ? 'Menyimpan…' : type === 'Setor' ? 'Simpan Setoran' : 'Proses Penarikan'}
            </button>
          </div>
        </form>
      </div>
    </NativeDialog>
  )
}
