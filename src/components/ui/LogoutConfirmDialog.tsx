import { useId, useState } from 'react'
import { Loader2, LogOut, X } from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'

interface LogoutConfirmDialogProps {
  open: boolean
  userName?: string
  roleLabel?: string
  onClose: () => void
  onConfirm: () => Promise<void> | void
}

export function LogoutConfirmDialog({
  open,
  userName,
  roleLabel,
  onClose,
  onConfirm,
}: LogoutConfirmDialogProps) {
  const titleId = useId()
  const [submitting, setSubmitting] = useState(false)

  const handleClose = () => {
    if (submitting) return
    onClose()
  }

  const handleConfirm = async () => {
    if (submitting) return
    setSubmitting(true)
    try {
      await onConfirm()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <NativeDialog
      open={open}
      onClose={handleClose}
      labelledBy={titleId}
      closeOnBackdrop={!submitting}
      className="dialog-modal w-[calc(100%-2rem)] max-w-sm"
    >
      <div className="rounded-[24px] border border-slate-100 bg-white p-5 text-slate-900 shadow-[var(--shadow-overlay)] sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <LogOut className="h-5 w-5" aria-hidden="true" />
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={handleClose}
            aria-label="Tutup konfirmasi keluar"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <h1 id={titleId} className="mt-4 text-[1.0625rem] font-bold tracking-tight text-slate-900">
          Yakin ingin keluar?
        </h1>
        <p className="mt-1.5 text-[0.8125rem] leading-[1.5] text-slate-500">
          {userName ? (
            <>
              Sesi Anda sebagai <strong className="font-semibold text-slate-800">{userName}</strong>
              {roleLabel ? ` (${roleLabel})` : ''} akan diakhiri. Anda perlu masuk kembali untuk mengakses portal.
            </>
          ) : (
            'Sesi Anda saat ini akan diakhiri dan Anda perlu masuk kembali untuk mengakses portal.'
          )}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            autoFocus
            disabled={submitting}
            onClick={handleClose}
            className="press-scale h-10 rounded-xl border border-slate-200 bg-white text-[0.8125rem] font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleConfirm()}
            className="press-scale inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-rose-600 text-[0.8125rem] font-bold text-white shadow-sm transition-colors hover:bg-rose-700 disabled:cursor-wait disabled:opacity-70"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{submitting ? 'Keluar…' : 'Ya, Keluar'}</span>
          </button>
        </div>
      </div>
    </NativeDialog>
  )
}
