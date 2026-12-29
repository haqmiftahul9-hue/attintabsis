import { useEffect, useId, useState } from 'react'
import { Check, CheckCircle2, Copy, ShieldAlert, X } from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { copyTextSafe, formatCredentialShareText } from '@/lib/waliAccounts'
import type { WaliAccountCredentials } from '@/types/accounts'

interface WaliCredentialsDialogProps {
  credentials: WaliAccountCredentials | null
  onClose: () => void
}

type CopyField = 'username' | 'password' | 'message' | null

export function WaliCredentialsDialog({ credentials, onClose }: WaliCredentialsDialogProps) {
  const titleId = useId()
  const [copiedField, setCopiedField] = useState<CopyField>(null)

  useEffect(() => {
    setCopiedField(null)
  }, [credentials])

  const loginUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/login` : '/login'

  const handleCopy = async (field: Exclude<CopyField, null>, text: string) => {
    const ok = await copyTextSafe(text)
    if (!ok) return
    setCopiedField(field)
    window.setTimeout(() => {
      setCopiedField((curr) => (curr === field ? null : curr))
    }, 2200)
  }

  return (
    <NativeDialog open={Boolean(credentials)} onClose={onClose} labelledBy={titleId} closeOnBackdrop={false}>
      {credentials && (
        <div className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-lg border border-outline bg-surface-card p-4 text-on-surface shadow-[var(--shadow-overlay)] sm:p-5">
          <header className="mb-3 flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-deposit" aria-hidden="true" />
              <div className="min-w-0">
                <h1 id={titleId} className="text-[1rem] font-semibold tracking-[-0.015em]">
                  {credentials.purpose === 'reset'
                    ? 'Kata Sandi Berhasil Direset'
                    : 'Akun Wali Kelas Siap Digunakan'}
                </h1>
                <p className="mt-0.5 break-words text-[0.75rem] text-on-surface-muted">
                  {credentials.displayName} · Kelas {credentials.classId}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup kartu kredensial"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-outline text-on-surface-muted hover:bg-surface-muted"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          <div className="mb-3.5 flex items-start gap-2 rounded-sm border border-audit-border bg-audit-subtle px-3 py-2 text-[0.75rem] leading-[1.45] text-on-audit-subtle">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="min-w-0">
              Kata sandi hanya ditampilkan satu kali ini dan tidak disimpan dalam teks biasa. Segera salin lalu kirimkan ke wali kelas.
            </p>
          </div>

          <dl className="divide-y divide-outline rounded-md border border-outline bg-surface text-[0.8125rem]">
            <div className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0">
                <dt className="text-[0.75rem] text-muted">Username</dt>
                <dd className="mt-0.5 truncate font-mono font-semibold text-on-surface">
                  {credentials.username}
                </dd>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy('username', credentials.username)}
                className="press-scale inline-flex h-8 shrink-0 items-center gap-1 rounded-sm border border-outline bg-surface-card px-2.5 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
              >
                {copiedField === 'username' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-deposit" aria-hidden="true" />
                    <span>Disalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-on-surface-muted" aria-hidden="true" />
                    <span>Salin</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0">
                <dt className="text-[0.75rem] text-muted">Kata Sandi</dt>
                <dd className="mt-0.5 break-all font-mono font-semibold text-on-surface">
                  {credentials.password}
                </dd>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy('password', credentials.password)}
                className="press-scale inline-flex h-8 shrink-0 items-center gap-1 rounded-sm border border-outline bg-surface-card px-2.5 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
              >
                {copiedField === 'password' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-deposit" aria-hidden="true" />
                    <span>Disalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-on-surface-muted" aria-hidden="true" />
                    <span>Salin</span>
                  </>
                )}
              </button>
            </div>

            <div className="px-3 py-2.5">
              <dt className="text-[0.75rem] text-muted">Tautan Login</dt>
              <dd className="mt-0.5 break-all font-mono text-[0.75rem] text-on-surface-muted">
                {loginUrl}
              </dd>
            </div>
          </dl>

          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() =>
                void handleCopy('message', formatCredentialShareText(credentials, loginUrl))
              }
              className="press-scale inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-sm bg-primary text-[0.8125rem] font-semibold text-on-primary hover:bg-primary-hover"
            >
              {copiedField === 'message' ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Pesan WhatsApp Disalin</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Salin Info Login untuk WhatsApp</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="h-9 w-full rounded-sm border border-outline bg-surface-card text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted"
            >
              Selesai &amp; Tutup
            </button>
          </div>
        </div>
      )}
    </NativeDialog>
  )
}
