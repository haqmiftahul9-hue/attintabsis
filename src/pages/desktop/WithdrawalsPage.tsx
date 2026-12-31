import { useMemo, useState } from 'react'
import { AlertCircle, Calendar } from 'lucide-react'
import { TransactionTable } from '@/components/ui/TransactionTable'
import { EditTransactionSheet } from '@/components/ui/EditTransactionSheet'
import { useAuth } from '@/context/AuthContext'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import { getTodayWib, formatRupiah, formatRupiahInput, parseRupiahInput } from '@/lib/format'
import type { Transaction } from '@/types/savings'

interface WithdrawalsPageProps {
  onPrintReceipt: (tx: Transaction) => void
}

const PRESET_WITHDRAWALS = [50_000, 100_000, 200_000, 350_000]

export function WithdrawalsPage({ onPrintReceipt }: WithdrawalsPageProps) {
  const { profile } = useAuth()
  const actorName = profile?.displayName ?? 'Admin Tata Usaha'
  const todayWib = getTodayWib()
  const { state, recordTransaction } = useSavings()
  const { notify } = useToast()

  const defaultClassId = useMemo(
    () => state.classes.find((c) => c.id === '6A')?.id ?? state.classes[0]?.id ?? '',
    [state.classes],
  )
  const [classId, setClassId] = useState(defaultClassId)
  const [studentId, setStudentId] = useState(
    () => state.students.find((s) => s.active && s.classId === defaultClassId)?.id ?? '',
  )
  const [amountRaw, setAmountRaw] = useState('')
  const [txDate, setTxDate] = useState(todayWib)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [editingTx, setEditingTx] = useState<Transaction | null>(null)

  const resolvedClassId = state.classes.some((c) => c.id === classId) ? classId : defaultClassId
  const classStudents = useMemo(
    () => state.students.filter((s) => s.active && s.classId === resolvedClassId),
    [state.students, resolvedClassId],
  )
  const selectedStudent = classStudents.find((s) => s.id === studentId) ?? classStudents[0]
  const amountNum = parseRupiahInput(amountRaw)
  const remaining = selectedStudent ? selectedStudent.balance - amountNum : 0

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    if (!selectedStudent) {
      setError('Tidak ada siswa aktif pada kelas yang dipilih.')
      return
    }
    if (amountNum <= 0) {
      setError('Masukkan nominal penarikan lebih dari Rp 0.')
      return
    }
    if (amountNum > selectedStudent.balance) {
      setError(`Saldo tidak mencukupi. Maksimal penarikan ${formatRupiah(selectedStudent.balance)}.`)
      return
    }

    setSubmitting(true)
    try {
      const res = await recordTransaction({
        studentId: selectedStudent.id,
        type: 'Tarik',
        amount: amountNum,
        actorName,
        actorRole: 'Admin TU',
        status: 'Diterima',
        note: note.trim() || 'Penarikan di loket Tata Usaha',
        transactionDate: txDate,
      })

      if (!res.ok) {
        setError(res.error)
        return
      }

      setAmountRaw('')
      setNote('')
      setError('')
      notify({
        message: 'Penarikan dana berhasil diproses',
        description: `${selectedStudent.name}: ${formatRupiah(-amountNum, { signed: true })}`,
        tone: 'success',
        actionLabel: 'Cetak struk',
        onAction: () => onPrintReceipt(res.tx),
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <header>
        <h1 className="text-[1.125rem] font-semibold tracking-[-0.02em] text-on-surface">
          Penarikan Dana
        </h1>
        <p className="mt-0.5 text-[0.8125rem] text-on-surface-muted">
          Loket pencairan tabungan siswa dengan validasi saldo otomatis dan bukti struk.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Form Panel */}
        <section
          aria-labelledby="withdraw-form-title"
          className="min-w-0 rounded-md border border-outline bg-surface-card p-4 xl:col-span-4"
        >
          <h2 id="withdraw-form-title" className="text-[0.875rem] font-semibold text-on-surface">
            Formulir Penarikan
          </h2>
          <p className="mt-0.5 text-[0.75rem] text-on-surface-muted">
            Khusus Admin Tata Usaha. Saldo siswa terpotong langsung setelah disimpan.
          </p>

          <form onSubmit={handleSubmit} noValidate className="mt-4 flex min-w-0 flex-col gap-3.5">
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-[0.75rem] font-medium text-on-surface">Kelas</span>
              <select
                value={resolvedClassId}
                onChange={(e) => {
                  const next = e.target.value
                  setClassId(next)
                  const first = state.students.find((s) => s.active && s.classId === next)
                  setStudentId(first?.id ?? '')
                  setError('')
                }}
                className="h-10 w-full min-w-0 rounded-sm border border-outline bg-surface-card px-2.5 text-base focus:border-primary focus:outline-none sm:text-[0.8125rem]"
              >
                {state.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    Kelas {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-[0.75rem] font-medium text-on-surface">Siswa</span>
              <select
                value={selectedStudent?.id ?? ''}
                disabled={classStudents.length === 0}
                onChange={(e) => {
                  setStudentId(e.target.value)
                  setError('')
                }}
                className="h-10 w-full min-w-0 rounded-sm border border-outline bg-surface-card px-2.5 text-base disabled:opacity-60 focus:border-primary focus:outline-none sm:text-[0.8125rem]"
              >
                {classStudents.length === 0 ? (
                  <option value="">Tidak ada siswa aktif</option>
                ) : (
                  classStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.nis}) — {formatRupiah(s.balance)}
                    </option>
                  ))
                )}
              </select>
            </label>

            {selectedStudent && (
              <div className="grid grid-cols-1 gap-2 rounded-sm border border-outline bg-surface p-3 text-[0.75rem] min-[360px]:grid-cols-2">
                <div className="min-w-0">
                  <p className="text-muted">Saldo saat ini</p>
                  <p className="mt-0.5 break-words text-[0.875rem] font-bold text-on-surface tabular-nums">
                    {formatRupiah(selectedStudent.balance)}
                  </p>
                </div>
                <div className="min-w-0 border-t border-outline pt-2 min-[360px]:border-t-0 min-[360px]:border-l min-[360px]:pt-0 min-[360px]:pl-2.5">
                  <p className="text-muted">Sisa setelah tarik</p>
                  <p
                    className={`mt-0.5 break-words text-[0.875rem] font-bold tabular-nums ${
                      remaining < 0 ? 'text-on-withdrawal-subtle' : 'text-on-surface'
                    }`}
                  >
                    {amountNum > 0 ? formatRupiah(remaining) : '—'}
                  </p>
                </div>
              </div>
            )}

            <label className="flex flex-col gap-1">
              <span className="text-[0.75rem] font-medium text-on-surface">Nominal Penarikan (Rp)</span>
              <div className="flex items-center rounded-sm border border-outline bg-surface px-3 py-2 focus-within:border-primary focus-within:bg-surface-card">
                <span className="mr-2 text-[0.8125rem] font-medium text-muted">Rp</span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="100.000"
                  value={amountRaw}
                  onChange={(e) => {
                    setAmountRaw(formatRupiahInput(e.target.value))
                    if (error) setError('')
                  }}
                  className="w-full border-0 bg-transparent p-0 text-base font-semibold text-on-surface tabular-nums placeholder:text-muted focus:outline-none sm:text-[0.9375rem]"
                />
              </div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {PRESET_WITHDRAWALS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setAmountRaw(formatRupiahInput(String(p)))
                      setError('')
                    }}
                    className="rounded-xs border border-outline bg-surface-card px-2 py-1 text-[0.75rem] font-medium text-on-surface-muted tabular-nums hover:bg-surface-muted hover:text-on-surface"
                  >
                    {p / 1_000}rb
                  </button>
                ))}
              </div>
            </label>

            <label className="flex min-w-0 flex-col gap-1">
              <span className="inline-flex items-center gap-1 text-[0.75rem] font-medium text-on-surface">
                <Calendar className="h-3 w-3 text-muted" aria-hidden="true" />
                Tanggal Penarikan
              </span>
              <input
                type="date"
                value={txDate}
                max={todayWib}
                onChange={(e) => {
                  if (e.target.value) setTxDate(e.target.value)
                }}
                className="h-10 w-full min-w-0 rounded-sm border border-outline bg-surface px-2.5 text-base font-medium text-on-surface tabular-nums focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
            </label>

            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-[0.75rem] font-medium text-on-surface">Keperluan / Keterangan</span>
              <input
                type="text"
                placeholder="Contoh: Pembayaran seragam sekolah…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="h-10 w-full min-w-0 rounded-sm border border-outline bg-surface px-3 text-base text-on-surface placeholder:text-muted focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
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

            <button
              type="submit"
              disabled={submitting || !selectedStudent}
              className="press-scale inline-flex h-10 w-full items-center justify-center rounded-sm bg-withdrawal px-4 text-[0.8125rem] font-semibold text-on-primary hover:bg-on-withdrawal-subtle disabled:opacity-60"
            >
              {submitting ? 'Memproses…' : 'Proses Penarikan Dana'}
            </button>
          </form>
        </section>

        {/* Recent Withdrawals */}
        <div className="min-w-0 xl:col-span-8">
          <TransactionTable
            title="Riwayat Penarikan Dana"
            defaultType="Tarik"
            compact
            actorName={actorName}
            onEdit={(tx) => setEditingTx(tx)}
            onPrintReceipt={onPrintReceipt}
          />
        </div>
      </div>

      <EditTransactionSheet
        transaction={editingTx}
        variant="modal"
        actorName={actorName}
        actorRole="Admin TU"
        onClose={() => setEditingTx(null)}
      />
    </>
  )
}
