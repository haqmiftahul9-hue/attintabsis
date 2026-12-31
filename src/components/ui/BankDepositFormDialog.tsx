import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, Landmark, X } from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import { formatMonthKey, formatPlainNumber, formatRupiah, formatRupiahInput, parseRupiahInput } from '@/lib/format'
import type { BankDeposit } from '@/types/savings'

interface BankDepositFormDialogProps {
  open: boolean
  mode: 'create' | 'edit'
  deposit?: BankDeposit | null
  defaultMonthKey?: string
  defaultAmount?: number
  actorName?: string
  onClose: () => void
}

const BANK_SUGGESTIONS = ['Bank Nagari', 'BSI', 'BRI', 'BNI', 'Mandiri']

function getTodayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function BankDepositFormDialog({
  open,
  mode,
  deposit,
  defaultMonthKey,
  defaultAmount,
  actorName = 'Admin Tata Usaha',
  onClose,
}: BankDepositFormDialogProps) {
  const { state, addBankDeposit, updateBankDeposit } = useSavings()
  const { notify } = useToast()

  const [monthKey, setMonthKey] = useState('')
  const [depositDate, setDepositDate] = useState('')
  const [amountRaw, setAmountRaw] = useState('')
  const [bankName, setBankName] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [referenceNo, setReferenceNo] = useState('')
  const [note, setNote] = useState('')
  const [depositor, setDepositor] = useState(actorName)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    setError('')
    setSubmitting(false)
    if (mode === 'edit' && deposit) {
      setMonthKey(deposit.monthKey)
      setDepositDate(deposit.depositDate)
      setAmountRaw(formatPlainNumber(deposit.amount))
      setBankName(deposit.bankName)
      setAccountNumber(deposit.accountNumber ?? '')
      setReferenceNo(deposit.referenceNo ?? '')
      setNote(deposit.note ?? '')
      setDepositor(deposit.actorName)
    } else {
      const today = getTodayIso()
      setMonthKey(defaultMonthKey || today.slice(0, 7))
      setDepositDate(today)
      setAmountRaw(defaultAmount && defaultAmount > 0 ? formatPlainNumber(defaultAmount) : '')
      setBankName('')
      setAccountNumber('')
      setReferenceNo('')
      setNote('')
      setDepositor(actorName)
    }
  }, [open, mode, deposit, defaultMonthKey, defaultAmount, actorName])

  const monthStats = useMemo(() => {
    let studentDeposits = 0
    let studentWithdrawals = 0
    if (/^\d{4}-\d{2}$/.test(monthKey)) {
      for (const tx of state.transactions) {
        if ((tx.transactionDate ?? tx.createdAt.slice(0, 10)).startsWith(monthKey)) {
          if (tx.type === 'Setor') studentDeposits += tx.amount
          else studentWithdrawals += tx.amount
        }
      }
    }
    const alreadyDeposited = state.bankDeposits
      .filter((b) => b.monthKey === monthKey && (mode !== 'edit' || b.id !== deposit?.id))
      .reduce((sum, b) => sum + b.amount, 0)
    const netCash = studentDeposits - studentWithdrawals
    const remaining = netCash - alreadyDeposited
    return { studentDeposits, studentWithdrawals, netCash, alreadyDeposited, remaining }
  }, [monthKey, state.transactions, state.bankDeposits, mode, deposit?.id])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    const amountNum = parseRupiahInput(amountRaw)
    if (!/^\d{4}-\d{2}$/.test(monthKey)) {
      setError('Pilih bulan tabungan yang akan disetor.')
      return
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(depositDate)) {
      setError('Tanggal setor tunai ke bank wajib diisi.')
      return
    }
    if (amountNum <= 0) {
      setError('Nominal setoran ke bank harus lebih dari Rp 0.')
      return
    }
    if (bankName.trim().length < 2) {
      setError('Nama bank tujuan wajib diisi.')
      return
    }

    const payload = {
      monthKey,
      depositDate,
      amount: amountNum,
      bankName,
      accountNumber,
      referenceNo,
      note,
      actorName: depositor.trim() || actorName,
    }

    setSubmitting(true)
    try {
      const res =
        mode === 'edit' && deposit
          ? await updateBankDeposit(deposit.id, payload)
          : await addBankDeposit(payload)

      if (!res.ok) {
        setError(res.error)
        return
      }

      notify({
        message: mode === 'edit' ? 'Data setor bank diperbarui' : 'Setoran tunai ke bank dicatat',
        description: `${formatMonthKey(monthKey)} — ${formatRupiah(amountNum)} ke ${bankName.trim()}.`,
        tone: 'success',
      })
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      labelledBy="bank-deposit-form-title"
      className="dialog-modal w-[calc(100%-1.5rem)] max-w-lg sm:w-[calc(100%-2rem)]"
    >
      <div className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-lg border border-outline bg-surface-card p-4 text-on-surface shadow-[var(--shadow-overlay)] sm:p-5">
        <header className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-outline bg-surface text-on-surface">
              <Landmark className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h1 id="bank-deposit-form-title" className="text-[1rem] font-semibold tracking-[-0.015em]">
                {mode === 'edit' ? 'Edit Setoran ke Bank' : 'Catat Setoran Cash ke Bank'}
              </h1>
              <p className="mt-0.5 text-[0.75rem] text-on-surface-muted">
                Catat penyetoran uang tunai tabungan siswa ke rekening bank sekolah.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form setor bank"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-outline text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={handleSubmit} noValidate className="flex min-w-0 flex-col gap-3">
          <div className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-[0.75rem] font-medium text-on-surface">Bulan Tabungan</span>
              <input
                type="month"
                value={monthKey}
                onChange={(e) => {
                  setMonthKey(e.target.value)
                  setError('')
                }}
                className="h-9 w-full min-w-0 rounded-sm border border-outline bg-surface px-2.5 text-base font-medium tabular-nums focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-[0.75rem] font-medium text-on-surface">Tanggal Setor ke Bank</span>
              <input
                type="date"
                value={depositDate}
                onChange={(e) => {
                  setDepositDate(e.target.value)
                  setError('')
                }}
                className="h-9 w-full min-w-0 rounded-sm border border-outline bg-surface px-2.5 text-base font-medium tabular-nums focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
            </label>
          </div>

          {/^\d{4}-\d{2}$/.test(monthKey) && (
            <div className="rounded-sm border border-outline bg-surface p-3 text-[0.75rem]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-on-surface">
                  Ringkasan Kas {formatMonthKey(monthKey, { annotateOpening: true })}
                </span>
                {monthStats.remaining > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setAmountRaw(formatPlainNumber(monthStats.remaining))
                      setError('')
                    }}
                    className="rounded-xs border border-outline bg-surface-card px-2 py-0.5 font-semibold text-on-surface hover:bg-surface-muted"
                  >
                    Isi sisa kas
                  </button>
                )}
              </div>
              <dl className="mt-2.5 grid grid-cols-1 gap-x-4 gap-y-2 tabular-nums min-[360px]:grid-cols-2">
                <div className="min-w-0">
                  <dt className="text-muted">Setor Siswa</dt>
                  <dd className="break-words font-semibold text-on-deposit-subtle">
                    {formatRupiah(monthStats.studentDeposits)}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted">Penarikan</dt>
                  <dd className="break-words font-semibold text-on-withdrawal-subtle">
                    {formatRupiah(monthStats.studentWithdrawals)}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted">Sudah ke Bank</dt>
                  <dd className="break-words font-semibold text-on-surface">
                    {formatRupiah(monthStats.alreadyDeposited)}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted">Sisa Kas</dt>
                  <dd
                    className={`break-words font-semibold ${
                      monthStats.remaining > 0 ? 'text-on-audit-subtle' : 'text-on-deposit-subtle'
                    }`}
                  >
                    {formatRupiah(monthStats.remaining)}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          <label className="flex flex-col gap-1">
            <span className="text-[0.75rem] font-medium text-on-surface">Nominal Cash Disetor (Rp)</span>
            <div className="flex items-center rounded-sm border border-outline bg-surface px-3 py-2 focus-within:border-primary focus-within:bg-surface-card focus-within:ring-1 focus-within:ring-primary">
              <span className="mr-2 text-[0.8125rem] font-medium text-muted">Rp</span>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="10.000.000"
                value={amountRaw}
                onChange={(e) => {
                  setAmountRaw(formatRupiahInput(e.target.value))
                  setError('')
                }}
                className="w-full border-0 bg-transparent p-0 text-base font-semibold text-on-surface tabular-nums placeholder:text-muted focus:outline-none sm:text-[0.9375rem]"
              />
            </div>
          </label>

          <div className="flex flex-col gap-1.5">
            <label className="flex flex-col gap-1">
              <span className="text-[0.75rem] font-medium text-on-surface">Nama Bank Tujuan</span>
              <input
                type="text"
                placeholder="Contoh: Bank Nagari / BSI"
                value={bankName}
                onChange={(e) => {
                  setBankName(e.target.value)
                  setError('')
                }}
                className="h-9 rounded-sm border border-outline bg-surface px-2.5 text-base focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {BANK_SUGGESTIONS.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => {
                    setBankName(b)
                    setError('')
                  }}
                  className={`rounded-xs border px-2 py-0.5 text-[0.75rem] transition-colors ${
                    bankName === b
                      ? 'border-primary bg-primary font-medium text-on-primary'
                      : 'border-outline bg-surface-card text-on-surface-muted hover:bg-surface-muted hover:text-on-surface'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="text-[0.75rem] font-medium text-on-surface">
                No. Rekening <span className="font-normal text-muted">(opsional)</span>
              </span>
              <input
                type="text"
                placeholder="Rekening tabungan sekolah"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                className="h-9 rounded-sm border border-outline bg-surface px-2.5 font-mono text-base focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[0.75rem] font-medium text-on-surface">
                No. Slip / Bukti <span className="font-normal text-muted">(opsional)</span>
              </span>
              <input
                type="text"
                placeholder="Contoh: SLIP-001"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                className="h-9 rounded-sm border border-outline bg-surface px-2.5 font-mono text-base focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="text-[0.75rem] font-medium text-on-surface">Penyetor (Admin)</span>
              <input
                type="text"
                value={depositor}
                onChange={(e) => setDepositor(e.target.value)}
                className="h-9 rounded-sm border border-outline bg-surface px-2.5 text-base focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[0.75rem] font-medium text-on-surface">
                Catatan <span className="font-normal text-muted">(opsional)</span>
              </span>
              <input
                type="text"
                placeholder="Keterangan setoran cash…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="h-9 rounded-sm border border-outline bg-surface px-2.5 text-base focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
            </label>
          </div>

          {error && (
            <div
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
              className="h-9 rounded-sm border border-outline bg-surface-card text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 rounded-sm bg-primary text-[0.8125rem] font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60"
            >
              {submitting ? 'Menyimpan…' : mode === 'edit' ? 'Simpan Perubahan' : 'Simpan Setor Bank'}
            </button>
          </div>
        </form>
      </div>
    </NativeDialog>
  )
}
