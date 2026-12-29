import { useId, useState } from 'react'
import { AlertCircle, AlertTriangle, Loader2, ShieldCheck, ShieldOff, X } from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import type { ServiceResult, WaliAccount } from '@/types/accounts'

export type ConfirmAccountAction = 'disable' | 'enable' | 'delete'

interface WaliAccountConfirmDialogProps {
  account: WaliAccount | null
  action: ConfirmAccountAction | null
  onClose: () => void
  onConfirm: (account: WaliAccount, action: ConfirmAccountAction) => Promise<ServiceResult<unknown>>
}

export function WaliAccountConfirmDialog({
  account,
  action,
  onClose,
  onConfirm,
}: WaliAccountConfirmDialogProps) {
  const titleId = useId()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleClose = () => {
    if (submitting) return
    setError('')
    onClose()
  }

  const handleConfirm = async () => {
    if (!account || !action || submitting) return
    setSubmitting(true)
    setError('')
    try {
      const res = await onConfirm(account, action)
      if (!res.ok) {
        setError(res.error)
        return
      }
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  const config =
    action === 'delete'
      ? {
          title: 'Hapus Akun Wali Kelas?',
          buttonLabel: 'Hapus Akun',
          buttonClass: 'bg-withdrawal text-on-primary hover:bg-on-withdrawal-subtle',
          Icon: AlertTriangle,
          iconClass: 'text-on-withdrawal-subtle',
          boxClass: 'border-withdrawal-border bg-withdrawal-subtle text-on-withdrawal-subtle',
          description:
            'Akun login ini akan dihapus permanen. Data kelas, daftar siswa, dan riwayat tabungan tetap aman. Anda bisa membuat akun baru untuk kelas ini kapan saja.',
        }
      : action === 'disable'
        ? {
            title: 'Nonaktifkan Akun Wali Kelas?',
            buttonLabel: 'Nonaktifkan',
            buttonClass: 'bg-primary text-on-primary hover:bg-primary-hover',
            Icon: ShieldOff,
            iconClass: 'text-on-audit-subtle',
            boxClass: 'border-audit-border bg-audit-subtle text-on-audit-subtle',
            description:
              'Wali kelas tidak akan dapat masuk ke portal sampai akun diaktifkan kembali. Data kelas dan siswa tetap aman.',
          }
        : {
            title: 'Aktifkan Kembali Akun?',
            buttonLabel: 'Aktifkan Akun',
            buttonClass: 'bg-deposit text-on-primary hover:bg-on-deposit-subtle',
            Icon: ShieldCheck,
            iconClass: 'text-deposit',
            boxClass: 'border-deposit-border bg-deposit-subtle text-on-deposit-subtle',
            description:
              'Wali kelas dapat langsung masuk kembali menggunakan username dan kata sandi terakhirnya.',
          }

  const Icon = config.Icon

  return (
    <NativeDialog
      open={Boolean(account && action)}
      onClose={handleClose}
      labelledBy={titleId}
      closeOnBackdrop={!submitting}
    >
      {account && action && (
        <div className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-lg border border-outline bg-surface-card p-4 text-on-surface shadow-[var(--shadow-overlay)] sm:p-5">
          <header className="mb-3 flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${config.iconClass}`} aria-hidden="true" />
              <div className="min-w-0">
                <h1 id={titleId} className="text-[1rem] font-semibold tracking-[-0.015em]">
                  {config.title}
                </h1>
                <p className="mt-0.5 break-words text-[0.75rem] text-on-surface-muted">
                  {account.displayName} · <strong className="text-on-surface">{account.classId}</strong> ·{' '}
                  <code className="font-mono text-on-surface">{account.username}</code>
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={handleClose}
              aria-label="Tutup dialog konfirmasi"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-outline text-on-surface-muted hover:bg-surface-muted disabled:opacity-50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          <p className={`rounded-sm border p-3 text-[0.75rem] leading-[1.45] ${config.boxClass}`}>
            {config.description}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-sm border border-withdrawal-border bg-withdrawal-subtle px-3 py-2 text-[0.75rem] text-on-withdrawal-subtle"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={handleClose}
              className="h-9 rounded-sm border border-outline bg-surface-card text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleConfirm()}
              className={`press-scale inline-flex h-9 items-center justify-center gap-1.5 rounded-sm text-[0.8125rem] font-semibold disabled:cursor-wait disabled:opacity-65 ${config.buttonClass}`}
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>{config.buttonLabel}</span>
            </button>
          </div>
        </div>
      )}
    </NativeDialog>
  )
}
