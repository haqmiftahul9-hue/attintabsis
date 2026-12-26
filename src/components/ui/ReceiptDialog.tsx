import { Copy, Printer, X } from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { useToast } from '@/context/ToastContext'
import { formatDateKeyShort, formatFullDateTime, formatRupiah, getTransactionDateKey } from '@/lib/format'
import type { Transaction } from '@/types/savings'

interface ReceiptDialogProps {
  transaction: Transaction | null
  onClose: () => void
}

export function ReceiptDialog({ transaction, onClose }: ReceiptDialogProps) {
  const { notify } = useToast()

  const handleCopy = async () => {
    if (!transaction) return
    try {
      await navigator.clipboard.writeText(transaction.receiptNo)
      notify({ message: 'Nomor struk disalin', description: transaction.receiptNo, tone: 'info' })
    } catch {
      notify({ message: 'Tidak dapat menyalin nomor struk', tone: 'error' })
    }
  }

  return (
    <NativeDialog open={Boolean(transaction)} onClose={onClose} labelledBy="receipt-dialog-title">
      {transaction && (
        <div className="print-surface max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-lg border border-outline bg-surface-card p-4 text-on-surface shadow-[var(--shadow-overlay)] sm:p-5">
          <header className="no-print mb-4 flex items-start justify-between gap-3">
            <div>
              <h1 id="receipt-dialog-title" className="text-[1rem] font-semibold tracking-[-0.015em]">
                Bukti Transaksi
              </h1>
              <p className="mt-0.5 font-mono text-[0.75rem] text-muted tabular-nums">{transaction.receiptNo}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau struk"
              className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-outline text-on-surface-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          {/* Receipt Body */}
          <div className="rounded-md border border-dashed border-outline-strong bg-surface p-4 font-mono text-[0.75rem] leading-[1.6]">
            <div className="border-b border-dashed border-outline-strong pb-3 text-center font-sans">
              <p className="text-[0.875rem] font-bold text-on-surface">Tabungan Siswa</p>
              <p className="text-[0.75rem] text-on-surface-muted">SDIT ATTIN SUMBAR • Unit Tata Usaha</p>
            </div>

            <dl className="mt-3 space-y-1.5 text-[0.75rem]">
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
                <dt className="text-muted">No. Struk</dt>
                <dd className="min-w-0 break-all text-right font-medium text-on-surface tabular-nums">{transaction.receiptNo}</dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
                <dt className="text-muted">Tgl. Menabung</dt>
                <dd className="text-right font-sans font-medium text-on-surface tabular-nums">
                  {formatDateKeyShort(getTransactionDateKey(transaction))}
                </dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
                <dt className="text-muted">Waktu Catat</dt>
                <dd className="text-right text-on-surface tabular-nums">{formatFullDateTime(transaction.createdAt)}</dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
                <dt className="text-muted">Siswa</dt>
                <dd className="min-w-0 break-words text-right font-sans font-medium text-on-surface">{transaction.studentName}</dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
                <dt className="text-muted">NIS / Kelas</dt>
                <dd className="text-right text-on-surface tabular-nums">
                  {transaction.studentNis} / {transaction.className}
                </dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
                <dt className="text-muted">Jenis</dt>
                <dd className="text-right font-sans font-medium text-on-surface">
                  {transaction.type === 'Setor' ? 'Setoran Tunai' : 'Penarikan Dana'}
                  {transaction.edited ? ' (Dikoreksi)' : ''}
                </dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
                <dt className="text-muted">Penginput</dt>
                <dd className="min-w-0 break-words text-right font-sans text-on-surface">
                  {transaction.actorName} ({transaction.actorRole})
                </dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
                <dt className="text-muted">Status Kas</dt>
                <dd className="text-right font-sans font-medium text-on-surface">{transaction.status}</dd>
              </div>
            </dl>

            <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 border-t border-dashed border-outline-strong pt-3 font-sans">
              <span className="text-[0.8125rem] font-medium text-on-surface-muted">Nominal</span>
              <span
                className={`text-[1.125rem] font-bold tabular-nums ${
                  transaction.type === 'Setor' ? 'text-on-deposit-subtle' : 'text-on-withdrawal-subtle'
                }`}
              >
                {formatRupiah(transaction.type === 'Setor' ? transaction.amount : -transaction.amount, { signed: true })}
              </span>
            </div>

            {transaction.editReason && (
              <p className="mt-2.5 rounded-xs bg-audit-subtle px-2.5 py-1.5 font-sans text-[0.75rem] text-on-audit-subtle">
                Catatan koreksi: {transaction.editReason}
              </p>
            )}

            <p className="mt-3 border-t border-dashed border-outline-strong pt-2.5 text-center font-sans text-[0.75rem] text-muted">
              Simpan struk ini sebagai bukti sah transaksi.
            </p>
          </div>

          <div className="no-print mt-4 grid grid-cols-1 gap-2 min-[340px]:grid-cols-2 min-[340px]:gap-2.5">
            <button
              type="button"
              onClick={handleCopy}
              className="press-scale inline-flex items-center justify-center gap-1.5 rounded-sm border border-outline bg-surface-card px-3 py-2 text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Salin Nomor
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="press-scale inline-flex items-center justify-center gap-1.5 rounded-sm bg-primary px-3 py-2 text-[0.8125rem] font-semibold text-on-primary hover:bg-primary-hover"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Cetak Struk
            </button>
          </div>
        </div>
      )}
    </NativeDialog>
  )
}
