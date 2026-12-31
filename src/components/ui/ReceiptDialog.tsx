import { useMemo } from 'react'
import { CheckCircle2, ChevronRight, Copy, MessageSquare, Printer, X } from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { useToast } from '@/context/ToastContext'
import { formatDateKeyShort, formatFullDateTime, formatRupiah, getTransactionDateKey } from '@/lib/format'
import type { Transaction } from '@/types/savings'

interface ReceiptDialogProps {
  transaction: Transaction | null
  onClose: () => void
}

/** Deterministic SVG barcode bars derived from receiptNo (no external CDN needed) */
function ReceiptBarcode({ code }: { code: string }) {
  const bars = useMemo(() => {
    const seed = code || 'TS-0000'
    const result: { x: number; w: number }[] = []
    let cursor = 0
    for (let i = 0; i < 36; i++) {
      const charCode = seed.charCodeAt(i % seed.length)
      const w = ((charCode + i * 7) % 3) + 1
      result.push({ x: cursor, w })
      cursor += w + ((charCode + i * 3) % 2) + 2
    }
    return { bars: result, totalWidth: cursor }
  }, [code])

  return (
    <svg
      viewBox={`0 0 ${bars.totalWidth} 36`}
      className="mx-auto h-9 w-44 text-slate-800/85"
      aria-hidden="true"
      preserveAspectRatio="none"
    >
      {bars.bars.map((bar, idx) => (
        <rect key={idx} x={bar.x} y={0} width={bar.w} height={36} fill="currentColor" />
      ))}
    </svg>
  )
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

  const handleCopySummary = async () => {
    if (!transaction) return
    const typeLabel = transaction.type === 'Setor' ? 'Setoran Tunai' : 'Penarikan Dana'
    const text = [
      `*BUKTI TRANSAKSI TABUNGAN SISWA*`,
      `SDIT ATTIN SUMBAR • Unit Tata Usaha`,
      `No. Struk: ${transaction.receiptNo}`,
      `Tanggal: ${formatDateKeyShort(getTransactionDateKey(transaction))}`,
      `Siswa: ${transaction.studentName} (${transaction.studentNis})`,
      `Kelas: ${transaction.className}`,
      `Jenis: ${typeLabel}${transaction.edited ? ' (Dikoreksi)' : ''}`,
      `Nominal: ${formatRupiah(transaction.type === 'Setor' ? transaction.amount : -transaction.amount, { signed: true })}`,
      `Status Kas: ${transaction.status}`,
      `Petugas: ${transaction.actorName}`,
    ].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      notify({
        message: 'Ringkasan struk siap dikirim',
        description: 'Teks bukti transaksi disalin untuk WhatsApp.',
        tone: 'success',
      })
    } catch {
      notify({ message: 'Gagal menyalin ringkasan struk', tone: 'error' })
    }
  }

  return (
    <NativeDialog
      open={Boolean(transaction)}
      onClose={onClose}
      labelledBy="receipt-dialog-title"
      className="dialog-modal w-[calc(100%-1rem)] max-w-4xl sm:w-[calc(100%-2rem)]"
    >
      {transaction && (
        <div className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-[32px] border border-slate-100 bg-[#F9F9FB] p-4 text-slate-900 shadow-[var(--shadow-overlay)] sm:p-6 lg:p-8">
          {/* Modal Top Bar */}
          <header className="no-print mb-5 flex items-center justify-between gap-3">
            <div>
              <h1 id="receipt-dialog-title" className="text-[1.125rem] font-bold tracking-tight text-slate-900">
                Bukti Transaksi Selesai
              </h1>
              <p className="mt-0.5 text-[0.75rem] text-slate-500">
                Struk dibuat untuk Nomor <span className="font-mono font-semibold text-slate-700">{transaction.receiptNo}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau struk"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          {/* Superdesign Order Receipt 2-Column Layout */}
          <div className="grid grid-cols-12 items-start gap-6 lg:gap-8">
            {/* Left: Perforated Receipt Paper */}
            <div className="col-span-12 lg:col-span-7">
              <div className="receipt-paper mb-3 rounded-t-xl border-x border-t border-slate-100 p-6 sm:p-8">
                <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#4c0519] text-white">
                      <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                        <rect x="2" y="3.5" width="12" height="9" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
                        <path d="M2 6.5H14" stroke="currentColor" strokeWidth="1.5" />
                        <circle cx="11.25" cy="9.5" r="1" fill="currentColor" />
                      </svg>
                    </span>
                    <div>
                      <p className="text-[0.9375rem] font-bold tracking-tight text-[#4c0519]">
                        Tabungan Siswa
                      </p>
                      <p className="text-[0.6875rem] font-medium text-slate-400">
                        SDIT ATTIN SUMBAR • Unit Tata Usaha
                      </p>
                    </div>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-[0.6875rem] font-bold uppercase tracking-widest text-slate-400">
                      Struk
                    </p>
                    <p className="font-mono text-[0.8125rem] font-bold text-slate-900 tabular-nums">
                      {transaction.receiptNo}
                    </p>
                  </div>
                </div>

                <dl className="mb-8 grid grid-cols-2 gap-x-6 gap-y-5 border-b border-dashed border-slate-200 pb-7 text-[0.75rem]">
                  <div className="space-y-1">
                    <dt className="text-[0.625rem] font-bold uppercase tracking-wider text-slate-400">
                      Tanggal Menabung
                    </dt>
                    <dd className="font-semibold text-slate-900 tabular-nums">
                      {formatDateKeyShort(getTransactionDateKey(transaction))}
                    </dd>
                  </div>
                  <div className="space-y-1 text-right">
                    <dt className="text-[0.625rem] font-bold uppercase tracking-wider text-slate-400">
                      Waktu Catat
                    </dt>
                    <dd className="font-semibold text-slate-900 tabular-nums">
                      {formatFullDateTime(transaction.createdAt)}
                    </dd>
                  </div>
                  <div className="space-y-1">
                    <dt className="text-[0.625rem] font-bold uppercase tracking-wider text-slate-400">
                      Siswa
                    </dt>
                    <dd className="break-words font-semibold text-slate-900">
                      {transaction.studentName}
                    </dd>
                    <dd className="font-mono text-[0.6875rem] text-slate-500 tabular-nums">
                      NIS {transaction.studentNis} • Kelas {transaction.className}
                    </dd>
                  </div>
                  <div className="space-y-1 text-right">
                    <dt className="text-[0.625rem] font-bold uppercase tracking-wider text-slate-400">
                      Petugas Penginput
                    </dt>
                    <dd className="break-words font-semibold text-slate-900">
                      {transaction.actorName}
                    </dd>
                    <dd className="text-[0.6875rem] text-slate-500">
                      {transaction.actorRole}
                    </dd>
                  </div>
                </dl>

                {/* Itemized Transaction Row */}
                <div className="mb-8 space-y-3">
                  <div className="grid grid-cols-12 text-[0.625rem] font-bold uppercase tracking-wider text-slate-400">
                    <div className="col-span-6">Keterangan</div>
                    <div className="col-span-2 text-center">Status</div>
                    <div className="col-span-4 text-right">Nominal</div>
                  </div>

                  <div className="grid grid-cols-12 items-center gap-2 text-[0.8125rem] font-semibold text-slate-700">
                    <div className="col-span-6">
                      {transaction.type === 'Setor' ? 'Setoran Tunai' : 'Penarikan Dana'}
                      {transaction.edited ? ' (Dikoreksi)' : ''}
                      {transaction.note && (
                        <span className="mt-0.5 block text-[0.75rem] font-normal text-slate-400">
                          {transaction.note}
                        </span>
                      )}
                    </div>
                    <div className="col-span-2 text-center text-[0.6875rem] font-bold text-slate-600">
                      {transaction.status}
                    </div>
                    <div className="col-span-4 text-right font-bold text-slate-900 tabular-nums">
                      {formatRupiah(transaction.amount)}
                    </div>
                  </div>
                </div>

                {/* Total Summary */}
                <div className="border-t border-slate-100 pt-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[0.9375rem] font-bold text-slate-900">
                      {transaction.type === 'Setor' ? 'Total Setoran Diterima' : 'Total Dana Ditarik'}
                    </span>
                    <span
                      className={`text-[1.5rem] font-bold tracking-tight tabular-nums ${
                        transaction.type === 'Setor' ? 'text-emerald-700' : 'text-[#4c0519]'
                      }`}
                    >
                      {formatRupiah(transaction.type === 'Setor' ? transaction.amount : -transaction.amount, {
                        signed: true,
                      })}
                    </span>
                  </div>
                </div>

                {transaction.editReason && (
                  <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[0.75rem] font-medium text-amber-800">
                    Catatan koreksi: {transaction.editReason}
                  </p>
                )}

                {/* Barcode & Footer */}
                <div className="mt-9 border-t border-dashed border-slate-200 pt-6 text-center">
                  <ReceiptBarcode code={transaction.receiptNo} />
                  <p className="mt-3 text-[0.6875rem] font-medium leading-relaxed text-slate-400">
                    Terima kasih telah menabung di SDIT ATTIN SUMBAR!
                    <br />
                    Simpan struk ini sebagai bukti sah transaksi.
                  </p>
                </div>
              </div>
            </div>

            {/* Right: Burgundy Action Control Section */}
            <div className="no-print col-span-12 space-y-5 lg:col-span-5">
              <div className="rounded-[28px] bg-[#4c0519] p-6 text-white shadow-xl shadow-rose-950/20 sm:p-7">
                <div className="mb-6 flex items-center gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15">
                    <CheckCircle2 className="h-6 w-6 text-white" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-[1.125rem] font-bold leading-tight">
                      {transaction.type === 'Setor' ? 'Setoran Tercatat' : 'Penarikan Selesai'}
                    </h2>
                    <p className="mt-0.5 text-[0.8125rem] text-rose-200/85">
                      Status kas: {transaction.status}
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-white py-3.5 text-[0.875rem] font-bold text-[#4c0519] transition-all hover:bg-rose-50 active:scale-[0.98]"
                  >
                    <Printer className="h-4.5 w-4.5" aria-hidden="true" />
                    <span>Cetak Struk</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-rose-700/60 bg-rose-800/50 py-3.5 text-[0.875rem] font-bold text-white transition-all hover:bg-rose-800 active:scale-[0.98]"
                  >
                    <Copy className="h-4.5 w-4.5" aria-hidden="true" />
                    <span>Salin Nomor Struk</span>
                  </button>
                </div>
              </div>

              <div className="card-shadow rounded-[28px] border border-slate-100 bg-white p-6">
                <h3 className="mb-4 text-[0.6875rem] font-bold uppercase tracking-widest text-slate-400">
                  Opsi Lainnya
                </h3>
                <button
                  type="button"
                  onClick={() => void handleCopySummary()}
                  className="group flex w-full items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 p-4 text-left transition-all hover:border-slate-300 hover:bg-white"
                >
                  <span className="flex items-center gap-3">
                    <MessageSquare className="h-4.5 w-4.5 text-slate-400 transition-colors group-hover:text-[#4c0519]" aria-hidden="true" />
                    <span className="text-[0.8125rem] font-semibold text-slate-700">
                      Salin Format WhatsApp
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-2xl bg-slate-900 py-4 text-[0.875rem] font-bold text-white shadow-lg transition-all hover:bg-slate-800 active:scale-[0.98]"
              >
                Selesai &amp; Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </NativeDialog>
  )
}
