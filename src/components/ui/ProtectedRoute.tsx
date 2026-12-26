import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { getDefaultRouteForRole, useAuth, type UserRole } from '@/context/AuthContext'

interface ProtectedRouteProps {
  allowedRoles: UserRole[]
  children: ReactNode
}

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { profile, loading, isDevPreviewMode } = useAuth()
  const location = useLocation()

  // Hanya izinkan pratinjau tanpa login saat development lokal dan .env Supabase belum diisi.
  // Pada build produksi tanpa konfigurasi, tetap fail-closed ke /login.
  if (isDevPreviewMode) {
    return <>{children}</>
  }

  if (loading) {
    return (
      <div className="flex min-h-dvh w-full flex-col items-center justify-center gap-3 bg-surface px-4 text-on-surface">
        <Loader2 className="h-5 w-5 animate-spin text-on-surface-muted" aria-hidden="true" />
        <p role="status" aria-live="polite" className="text-[0.8125rem] font-medium text-on-surface-muted">
          Memeriksa sesi masuk…
        </p>
      </div>
    )
  }

  if (!profile) {
    const returnTo = `${location.pathname}${location.search}`
    const target = returnTo && returnTo !== '/' ? `/login?next=${encodeURIComponent(returnTo)}` : '/login'
    return <Navigate to={target} replace />
  }

  if (!allowedRoles.includes(profile.role)) {
    return <Navigate to={getDefaultRouteForRole(profile.role)} replace />
  }

  return <>{children}</>
}
