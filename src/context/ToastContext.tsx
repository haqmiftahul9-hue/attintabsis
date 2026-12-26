import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react'

export type ToastTone = 'success' | 'error' | 'info'

export interface ToastItem {
  id: string
  message: string
  description?: string
  tone: ToastTone
  actionLabel?: string
  onAction?: () => void
}

interface ToastContextValue {
  notify: (toast: Omit<ToastItem, 'id'>) => void
  dismiss: (id: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const [announcement, setAnnouncement] = useState('')
  const timersRef = useRef<Map<string, number>>(new Map())

  const dismiss = useCallback((id: string) => {
    const timer = timersRef.current.get(id)
    if (timer) {
      window.clearTimeout(timer)
      timersRef.current.delete(id)
    }
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const notify = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      const entry: ToastItem = { ...toast, id }
      setToasts((prev) => [...prev.slice(-2), entry])
      setAnnouncement(toast.description ? `${toast.message}. ${toast.description}` : toast.message)

      // Errors or toasts with actions remain until dismissed (WCAG 2.2.2)
      if (toast.tone !== 'error' && !toast.onAction) {
        const timer = window.setTimeout(() => {
          dismiss(id)
        }, 4200)
        timersRef.current.set(id, timer)
      }
    },
    [dismiss],
  )

  const value = useMemo(() => ({ notify, dismiss }), [notify, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/* Stable mounted polite live region (accessibility rule: mount empty first) */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only-clean">
        {announcement}
      </div>

      {/* Visual toast stack */}
      <div
        aria-label="Notifikasi sistem"
        className="no-print pointer-events-none fixed left-[max(0.75rem,env(safe-area-inset-left,0px))] right-[max(0.75rem,env(safe-area-inset-right,0px))] bottom-[max(1rem,env(safe-area-inset-bottom,0px))] z-50 flex flex-col items-end gap-2 sm:left-auto sm:right-5 sm:bottom-5 sm:w-full sm:max-w-sm"
      >
        {toasts.map((toast) => {
          const Icon = toast.tone === 'success' ? CheckCircle2 : toast.tone === 'error' ? AlertCircle : Info
          const toneClasses =
            toast.tone === 'success'
              ? 'text-on-deposit-subtle'
              : toast.tone === 'error'
                ? 'text-on-withdrawal-subtle'
                : 'text-on-audit-subtle'

          return (
            <div
              key={toast.id}
              role={toast.tone === 'error' ? 'alert' : undefined}
              className="pointer-events-auto flex w-full items-start gap-2.5 rounded-md border border-outline-strong bg-surface-card p-3 text-on-surface shadow-[var(--shadow-popover)]"
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${toneClasses}`} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-[0.8125rem] font-semibold leading-[1.35] text-on-surface">
                  {toast.message}
                </p>
                {toast.description && (
                  <p className="mt-0.5 text-[0.75rem] leading-[1.4] text-on-surface-muted">
                    {toast.description}
                  </p>
                )}
                {toast.actionLabel && toast.onAction && (
                  <button
                    type="button"
                    onClick={() => {
                      toast.onAction?.()
                      dismiss(toast.id)
                    }}
                    className="link-underline mt-1.5 text-[0.75rem] font-semibold text-on-surface underline"
                  >
                    {toast.actionLabel}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Tutup notifikasi"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-xs text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
