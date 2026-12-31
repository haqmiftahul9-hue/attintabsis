import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import {
  isSupabaseConfigured,
  isValidLoginIdentifier,
  loginIdentifierToAuthEmail,
  normalizeUsername,
  sanitizeInternalRedirect,
  supabase,
} from '@/lib/supabase'
import { clearSavingsCache } from '@/lib/savingsCache'

export type UserRole = 'admin_tu' | 'wali_kelas'

export interface AuthProfile {
  userId: string
  username: string
  displayName: string
  role: UserRole
  classId: string | null
}

export interface SignInResult {
  ok: boolean
  error?: string
  code?: 'not_configured' | 'invalid_credentials' | 'rate_limited' | 'locked' | 'unauthorized_role' | 'network'
  redirectPath?: string
  lockoutUntil?: number
}

interface LoginGuardState {
  failedAttempts: number
  lockoutUntil: number
  lockoutStage: number
}

const LOGIN_GUARD_KEY = 'tabsis_login_guard_v1'
const MAX_ATTEMPTS_BEFORE_LOCK = 5
const LOCKOUT_DURATIONS_MS = [30_000, 60_000, 120_000]

const UNIFIED_INVALID_ERROR =
  'Username atau kata sandi tidak sesuai. Periksa kembali dan coba lagi.'

function readLoginGuard(): LoginGuardState {
  try {
    const raw = window.sessionStorage.getItem(LOGIN_GUARD_KEY)
    if (!raw) return { failedAttempts: 0, lockoutUntil: 0, lockoutStage: 0 }
    const parsed = JSON.parse(raw) as Partial<LoginGuardState>
    return {
      failedAttempts: Number.isFinite(parsed.failedAttempts) ? Number(parsed.failedAttempts) : 0,
      lockoutUntil: Number.isFinite(parsed.lockoutUntil) ? Number(parsed.lockoutUntil) : 0,
      lockoutStage: Number.isFinite(parsed.lockoutStage) ? Number(parsed.lockoutStage) : 0,
    }
  } catch {
    return { failedAttempts: 0, lockoutUntil: 0, lockoutStage: 0 }
  }
}

function writeLoginGuard(next: LoginGuardState): void {
  try {
    window.sessionStorage.setItem(LOGIN_GUARD_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage unavailability
  }
}

function clearLoginGuard(): void {
  try {
    window.sessionStorage.removeItem(LOGIN_GUARD_KEY)
  } catch {
    // Ignore storage unavailability
  }
}

/**
 * Ekstrak otorisasi hanya dari app_metadata (tidak dapat diubah pengguna di klien).
 * Jangan pernah gunakan user_metadata untuk keputusan role/hak akses.
 */
function extractProfileFromUser(user: User | null): AuthProfile | null {
  if (!user) return null
  const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>
  const rawRole = typeof appMeta.role === 'string' ? appMeta.role : null
  if (rawRole !== 'admin_tu' && rawRole !== 'wali_kelas') {
    return null
  }

  const emailLocal = user.email ? user.email.split('@')[0] ?? '' : ''
  const rawUsername =
    typeof appMeta.username === 'string' && appMeta.username.trim()
      ? appMeta.username.trim()
      : emailLocal
  const rawClassId =
    typeof appMeta.class_id === 'string' && appMeta.class_id.trim()
      ? appMeta.class_id.trim()
      : null
  const rawDisplayName =
    typeof appMeta.display_name === 'string' && appMeta.display_name.trim()
      ? appMeta.display_name.trim()
      : rawRole === 'admin_tu'
        ? 'Admin Tata Usaha'
        : rawClassId
          ? `Wali Kelas ${rawClassId}`
          : 'Wali Kelas'

  if (rawRole === 'wali_kelas' && !rawClassId) {
    return null
  }

  return {
    userId: user.id,
    username: rawUsername,
    displayName: rawDisplayName,
    role: rawRole,
    classId: rawClassId,
  }
}

export function getDefaultRouteForRole(role: UserRole): string {
  return role === 'wali_kelas' ? '/wali-kelas' : '/'
}

interface AuthContextValue {
  session: Session | null
  profile: AuthProfile | null
  loading: boolean
  isConfigured: boolean
  isDevPreviewMode: boolean
  lockoutUntil: number
  remainingAttemptsBeforeLock: number
  signIn: (username: string, password: string, nextPath?: string | null) => Promise<SignInResult>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const isDevPreviewMode = Boolean(import.meta.env.DEV) && !isSupabaseConfigured

  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<AuthProfile | null>(null)
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured)
  const [guard, setGuard] = useState<LoginGuardState>(() =>
    typeof window === 'undefined'
      ? { failedAttempts: 0, lockoutUntil: 0, lockoutStage: 0 }
      : readLoginGuard(),
  )

  useEffect(() => {
    const client = supabase
    if (!client) {
      setLoading(false)
      return
    }

    let active = true

    const hydrate = async () => {
      try {
        const { data: sessionData } = await client.auth.getSession()
        if (!active) return
        const localSession = sessionData.session
        if (!localSession) {
          setSession(null)
          setProfile(null)
          setLoading(false)
          return
        }

        // Tampilkan aplikasi segera dari sesi lokal (tanpa menahan layar "Memeriksa sesi masuk…")
        // sambil memverifikasi token secara paralel di latar belakang.
        const optimisticProfile = extractProfileFromUser(localSession.user)
        setSession(optimisticProfile ? localSession : null)
        setProfile(optimisticProfile)
        setLoading(false)

        if (!optimisticProfile) {
          await client.auth.signOut({ scope: 'local' }).catch(() => undefined)
          await clearSavingsCache()
          return
        }

        const { data: userData, error: userError } = await client.auth.getUser()
        if (!active) return

        if (userError) {
          const isAuthRejection =
            userError.status === 401 ||
            userError.status === 403 ||
            userError.status === 404 ||
            /invalid|expired|not found|banned|deleted|session_not_found|jwt/i.test(userError.message ?? '')
          if (isAuthRejection) {
            setSession(null)
            setProfile(null)
            await client.auth.signOut({ scope: 'local' }).catch(() => undefined)
            await clearSavingsCache()
          }
          return
        }

        if (!userData.user) {
          setSession(null)
          setProfile(null)
          await client.auth.signOut({ scope: 'local' }).catch(() => undefined)
          await clearSavingsCache()
          return
        }

        const verifiedProfile = extractProfileFromUser(userData.user)
        if (!verifiedProfile) {
          setSession(null)
          setProfile(null)
          await client.auth.signOut({ scope: 'local' }).catch(() => undefined)
          await clearSavingsCache()
          return
        }

        setProfile((prev) => {
          if (
            prev &&
            prev.userId === verifiedProfile.userId &&
            prev.role === verifiedProfile.role &&
            prev.classId === verifiedProfile.classId &&
            prev.username === verifiedProfile.username &&
            prev.displayName === verifiedProfile.displayName
          ) {
            return prev
          }
          return verifiedProfile
        })
      } catch {
        if (!active) return
        setSession(null)
        setProfile(null)
      } finally {
        if (active) setLoading(false)
      }
    }

    void hydrate()

    const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return
      const nextProfile = extractProfileFromUser(nextSession?.user ?? null)
      setSession(nextProfile ? nextSession : null)
      setProfile(nextProfile)
      setLoading(false)
    })

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  const registerFailedAttempt = useCallback((): LoginGuardState => {
    const current = readLoginGuard()
    const nextAttempts = current.failedAttempts + 1
    let next: LoginGuardState
    if (nextAttempts >= MAX_ATTEMPTS_BEFORE_LOCK) {
      const duration =
        LOCKOUT_DURATIONS_MS[Math.min(current.lockoutStage, LOCKOUT_DURATIONS_MS.length - 1)]
      next = {
        failedAttempts: 0,
        lockoutUntil: Date.now() + duration,
        lockoutStage: current.lockoutStage + 1,
      }
    } else {
      next = {
        failedAttempts: nextAttempts,
        lockoutUntil: 0,
        lockoutStage: current.lockoutStage,
      }
    }
    writeLoginGuard(next)
    setGuard(next)
    return next
  }, [])

  const signIn = useCallback(
    async (
      rawUsername: string,
      rawPassword: string,
      nextPath?: string | null,
    ): Promise<SignInResult> => {
      const currentGuard = readLoginGuard()
      if (currentGuard.lockoutUntil > Date.now()) {
        setGuard(currentGuard)
        return {
          ok: false,
          code: 'locked',
          lockoutUntil: currentGuard.lockoutUntil,
          error: 'Terlalu banyak percobaan gagal. Tunggu hingga jeda waktu berakhir.',
        }
      }

      if (!supabase) {
        return {
          ok: false,
          code: 'not_configured',
          error:
            'Server Supabase belum terhubung. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY pada file .env lalu muat ulang aplikasi.',
        }
      }

      const username = normalizeUsername(rawUsername)
      if (!isValidLoginIdentifier(username) || rawPassword.length === 0 || rawPassword.length > 128) {
        const nextGuard = registerFailedAttempt()
        if (nextGuard.lockoutUntil > Date.now()) {
          return {
            ok: false,
            code: 'locked',
            lockoutUntil: nextGuard.lockoutUntil,
            error: 'Terlalu banyak percobaan gagal. Tunggu hingga jeda waktu berakhir.',
          }
        }
        return {
          ok: false,
          code: 'invalid_credentials',
          error: UNIFIED_INVALID_ERROR,
        }
      }

      try {
        const email = loginIdentifierToAuthEmail(username)
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password: rawPassword,
        })

        if (error) {
          if (error.status === 429) {
            const lockoutUntil = Date.now() + 60_000
            const nextGuard: LoginGuardState = {
              failedAttempts: 0,
              lockoutUntil,
              lockoutStage: Math.max(currentGuard.lockoutStage, 1),
            }
            writeLoginGuard(nextGuard)
            setGuard(nextGuard)
            return {
              ok: false,
              code: 'rate_limited',
              lockoutUntil,
              error: 'Permintaan masuk terlalu sering. Tunggu beberapa saat sebelum mencoba lagi.',
            }
          }

          const nextGuard = registerFailedAttempt()
          if (nextGuard.lockoutUntil > Date.now()) {
            return {
              ok: false,
              code: 'locked',
              lockoutUntil: nextGuard.lockoutUntil,
              error: 'Terlalu banyak percobaan gagal. Tunggu hingga jeda waktu berakhir.',
            }
          }

          return {
            ok: false,
            code: 'invalid_credentials',
            error: UNIFIED_INVALID_ERROR,
          }
        }

        const verifiedProfile = extractProfileFromUser(data.user)
        if (!verifiedProfile) {
          await supabase.auth.signOut({ scope: 'local' })
          return {
            ok: false,
            code: 'unauthorized_role',
            error: 'Akun ini belum memiliki hak akses portal. Hubungi Admin Tata Usaha.',
          }
        }

        clearLoginGuard()
        setGuard({ failedAttempts: 0, lockoutUntil: 0, lockoutStage: 0 })
        setSession(data.session)
        setProfile(verifiedProfile)

        const roleHome = getDefaultRouteForRole(verifiedProfile.role)
        const safeTarget = sanitizeInternalRedirect(nextPath ?? null, roleHome)
        const redirectPath =
          verifiedProfile.role === 'wali_kelas'
            ? '/wali-kelas'
            : safeTarget === '/wali-kelas'
              ? '/'
              : safeTarget

        return { ok: true, redirectPath }
      } catch {
        return {
          ok: false,
          code: 'network',
          error: 'Tidak dapat menghubungi server autentikasi. Periksa koneksi internet Anda lalu coba lagi.',
        }
      }
    },
    [registerFailedAttempt],
  )

  const signOut = useCallback(async () => {
    setSession(null)
    setProfile(null)
    await clearSavingsCache()
    if (supabase) {
      try {
        await supabase.auth.signOut()
      } catch {
        await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
      }
    }
  }, [])

  const remainingAttemptsBeforeLock = Math.max(0, MAX_ATTEMPTS_BEFORE_LOCK - guard.failedAttempts)

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      profile,
      loading,
      isConfigured: isSupabaseConfigured,
      isDevPreviewMode,
      lockoutUntil: guard.lockoutUntil,
      remainingAttemptsBeforeLock,
      signIn,
      signOut,
    }),
    [
      session,
      profile,
      loading,
      isDevPreviewMode,
      guard.lockoutUntil,
      remainingAttemptsBeforeLock,
      signIn,
      signOut,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return ctx
}
