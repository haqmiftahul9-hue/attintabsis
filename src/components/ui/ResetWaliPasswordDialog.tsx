import { useEffect, useId, useRef, useState } from 'react'
import { AlertCircle, Eye, EyeOff, KeyRound, Loader2, RefreshCw, ShieldAlert, X } from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import {
  generateSecurePassword,
  validateWaliPassword,
  WALI_PASSWORD_MIN_LENGTH,
} from '@/lib/waliAccounts'
import type { ServiceResult, WaliAccount } from '@/types/accounts'

interface ResetWaliPasswordDialogProps {
  account: WaliAccount | null
  onClose: () => void
  onReset: (userId: string, newPassword: string) => Promise<ServiceResult<unknown>>
}

export function ResetWaliPasswordDialog({
  account,
  onClose,
  onReset,
}: ResetWaliPasswordDialogProps) {
  const titleId = useId()
  const passwordId = useId()
  const passwordHintId = useId()
  const passwordErrId = useId()
  const confirmId = useId()
  const confirmErrId = useId()

  const passwordRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<HTMLInputElement>(null)

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<{
    password?: string
    confirmPassword?: string
    form?: string
  }>({})

  useEffect(() => {
    if (!account) return
    setNewPassword('')
    setConfirmPassword('')
    setShowPassword(false)
    setSubmitting(false)
    setErrors({})
  }, [account])

  const handleGenerate = () => {
    const generated = generateSecurePassword(10)
    setNewPassword(generated)
    setConfirmPassword(generated)
    setShowPassword(true)
    setErrors({})
  }

  const validateConfirm = (pwd: string, confirm: string): string => {
    if (!confirm) return 'Ulangi kata sandi baru untuk konfirmasi.'
    if (pwd !== confirm) return 'Konfirmasi kata sandi baru belum sama.'
    return ''
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!account || submitting) return

    const passErr = validateWaliPassword(newPassword)
    const confirmErr = validateConfirm(newPassword, confirmPassword)
    if (passErr || confirmErr) {
      setErrors({
        password: passErr || undefined,
        confirmPassword: confirmErr || undefined,
      })
      if (passErr) passwordRef.current?.focus()
      else confirmRef.current?.focus()
      return
    }

    setSubmitting(true)
    setErrors({})
    try {
      const res = await onReset(account.userId, newPassword)
      if (!res.ok) {
        setErrors({ form: res.error })
        return
      }
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <NativeDialog open={Boolean(account)} onClose={onClose} labelledBy={titleId} closeOnBackdrop={!submitting}>
      {account && (
        <div className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-lg border border-outline bg-surface-card p-4 text-on-surface shadow-[var(--shadow-overlay)] sm:p-5">
          <header className="mb-3 flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-on-surface-muted" aria-hidden="true" />
              <div className="min-w-0">
                <h1 id={titleId} className="text-[1rem] font-semibold tracking-[-0.015em]">
                  Reset Kata Sandi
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
              onClick={onClose}
              aria-label="Tutup dialog reset kata sandi"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-outline text-on-surface-muted hover:bg-surface-muted disabled:opacity-50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          <div className="mb-4 flex items-start gap-2 rounded-sm border border-audit-border bg-audit-subtle px-3 py-2.5 text-[0.75rem] leading-[1.45] text-on-audit-subtle">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="min-w-0">
              Setelah disimpan, kata sandi lama langsung tidak berlaku dan sesi aktif wali kelas di perangkat lain akan diminta masuk ulang.
            </p>
          </div>

          <form method="post" action="#" onSubmit={handleSubmit} noValidate className="flex min-w-0 flex-col gap-3.5">
            {errors.form && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-sm border border-withdrawal-border bg-withdrawal-subtle px-3 py-2 text-[0.75rem] text-on-withdrawal-subtle"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{errors.form}</span>
              </div>
            )}

            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor={passwordId} className="text-[0.75rem] font-medium text-on-surface">
                  Kata Sandi Baru <span aria-hidden="true">*</span>
                </label>
                <button
                  type="button"
                  onClick={handleGenerate}
                  className="press-scale inline-flex items-center gap-1 rounded-xs border border-outline bg-surface px-2 py-0.5 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
                >
                  <RefreshCw className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Acak Password</span>
                </button>
              </div>
              <p id={passwordHintId} className="text-[0.75rem] text-on-surface-muted">
                Minimal {WALI_PASSWORD_MIN_LENGTH} karakter.
              </p>
              <div className="relative flex items-center">
                <input
                  ref={passwordRef}
                  id={passwordId}
                  name="newPassword"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={WALI_PASSWORD_MIN_LENGTH}
                  maxLength={128}
                  autoComplete="new-password"
                  placeholder="Masukkan kata sandi baru"
                  value={newPassword}
                  aria-invalid={errors.password ? 'true' : 'false'}
                  aria-describedby={
                    errors.password ? `${passwordHintId} ${passwordErrId}` : passwordHintId
                  }
                  onChange={(e) => {
                    setNewPassword(e.target.value)
                    if (errors.password || errors.confirmPassword || errors.form) {
                      setErrors((prev) => ({
                        ...prev,
                        password: undefined,
                        confirmPassword: undefined,
                        form: undefined,
                      }))
                    }
                  }}
                  onBlur={() => {
                    if (!newPassword) return
                    const err = validateWaliPassword(newPassword)
                    setErrors((prev) => ({ ...prev, password: err || undefined }))
                  }}
                  className={`h-9 w-full min-w-0 rounded-sm border bg-surface ps-2.5 pe-10 font-mono text-base focus:bg-surface-card focus:outline-none sm:text-[0.8125rem] ${
                    errors.password
                      ? 'border-withdrawal focus:border-withdrawal'
                      : 'border-outline focus:border-primary'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="absolute end-1 inline-flex h-7 w-7 items-center justify-center rounded-xs text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p id={passwordErrId} className="flex items-start gap-1 text-[0.75rem] text-on-withdrawal-subtle">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{errors.password}</span>
                </p>
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-1">
              <label htmlFor={confirmId} className="text-[0.75rem] font-medium text-on-surface">
                Ulangi Kata Sandi Baru <span aria-hidden="true">*</span>
              </label>
              <input
                ref={confirmRef}
                id={confirmId}
                name="confirmNewPassword"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={WALI_PASSWORD_MIN_LENGTH}
                maxLength={128}
                autoComplete="new-password"
                placeholder="Ketik ulang kata sandi baru"
                value={confirmPassword}
                aria-invalid={errors.confirmPassword ? 'true' : 'false'}
                aria-describedby={errors.confirmPassword ? confirmErrId : undefined}
                onChange={(e) => {
                  setConfirmPassword(e.target.value)
                  if (errors.confirmPassword || errors.form) {
                    setErrors((prev) => ({ ...prev, confirmPassword: undefined, form: undefined }))
                  }
                }}
                onBlur={() => {
                  if (!confirmPassword) return
                  const err = validateConfirm(newPassword, confirmPassword)
                  setErrors((prev) => ({ ...prev, confirmPassword: err || undefined }))
                }}
                className={`h-9 w-full min-w-0 rounded-sm border bg-surface px-2.5 font-mono text-base focus:bg-surface-card focus:outline-none sm:text-[0.8125rem] ${
                  errors.confirmPassword
                    ? 'border-withdrawal focus:border-withdrawal'
                    : 'border-outline focus:border-primary'
                }`}
              />
              {errors.confirmPassword && (
                <p id={confirmErrId} className="flex items-start gap-1 text-[0.75rem] text-on-withdrawal-subtle">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{errors.confirmPassword}</span>
                </p>
              )}
            </div>

            <div className="mt-1 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="h-9 rounded-sm border border-outline bg-surface-card text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="press-scale inline-flex h-9 items-center justify-center gap-1.5 rounded-sm bg-primary text-[0.8125rem] font-semibold text-on-primary hover:bg-primary-hover disabled:cursor-wait disabled:opacity-65"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>Simpan Password Baru</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </NativeDialog>
  )
}
