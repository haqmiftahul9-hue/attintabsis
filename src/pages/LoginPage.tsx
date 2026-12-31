import { useEffect, useId, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Eye,
  EyeOff,
  HelpCircle,
  Info,
  Loader2,
  Lock,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { getDefaultRouteForRole, useAuth } from '@/context/AuthContext'
import { isValidLoginIdentifier, normalizeUsername } from '@/lib/supabase'

function BrandMark({
  inverted = false,
  size = 'md',
}: {
  inverted?: boolean
  size?: 'md' | 'lg'
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${
        size === 'lg' ? 'h-12 w-12 rounded-2xl' : 'h-10 w-10 rounded-xl'
      } ${
        inverted
          ? 'bg-white/95 text-[#4c0519] shadow-lg shadow-rose-950/20'
          : 'bg-[#4c0519] text-white shadow-lg shadow-rose-900/15'
      }`}
    >
      <svg
        width={size === 'lg' ? 22 : 18}
        height={size === 'lg' ? 22 : 18}
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
      >
        <rect x="2" y="3.5" width="12" height="9" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
        <path d="M2 6.5H14" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="11.25" cy="9.5" r="1" fill="currentColor" />
      </svg>
    </span>
  )
}

function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000))
  const mm = String(Math.floor(totalSeconds / 60)).padStart(2, '0')
  const ss = String(totalSeconds % 60).padStart(2, '0')
  return `${mm}:${ss}`
}

export function LoginPage() {
  const { profile, loading, isConfigured, isDevPreviewMode, lockoutUntil, signIn } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const nextPath = searchParams.get('next')

  const headingRef = useRef<HTMLHeadingElement>(null)
  const usernameRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  const usernameId = 'login-username'
  const passwordId = 'login-password'
  const usernameErrorId = useId()
  const passwordErrorId = useId()
  const visibilityNoteId = useId()
  const capsLockHintId = useId()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [capsLockOn, setCapsLockOn] = useState(false)

  const [usernameTouched, setUsernameTouched] = useState(false)
  const [passwordTouched, setPasswordTouched] = useState(false)
  const [usernameError, setUsernameError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [formError, setFormError] = useState<{
    tone: 'error' | 'warning'
    message: string
  } | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)

  const [nowMs, setNowMs] = useState(() => Date.now())
  const [politeAnnouncement, setPoliteAnnouncement] = useState('')
  const announceTimerRef = useRef<number | null>(null)

  const lockoutRemainingMs = Math.max(0, lockoutUntil - nowMs)
  const isLockedOut = lockoutRemainingMs > 0

  useEffect(() => {
    document.title = 'Masuk — Tabungan Siswa SDIT ATTIN SUMBAR'
    headingRef.current?.focus({ preventScroll: true })
  }, [])

  // Selaraskan warna status bar mobile dengan hero burgundy (#4C0519)
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (!meta) return
    const previous = meta.getAttribute('content') ?? '#F9F9FB'
    const mq = window.matchMedia('(max-width: 63.99rem)')

    const syncThemeColor = () => {
      meta.setAttribute('content', mq.matches ? '#4C0519' : '#FFFFFF')
    }

    syncThemeColor()
    mq.addEventListener('change', syncThemeColor)
    return () => {
      mq.removeEventListener('change', syncThemeColor)
      meta.setAttribute('content', previous)
    }
  }, [])

  useEffect(() => {
    if (lockoutUntil <= Date.now()) return
    setNowMs(Date.now())
    const interval = window.setInterval(() => {
      const current = Date.now()
      setNowMs(current)
      if (current >= lockoutUntil) {
        window.clearInterval(interval)
        setPoliteAnnouncement('Jeda waktu berakhir. Anda dapat mencoba masuk kembali.')
        setFormError(null)
      }
    }, 500)
    return () => window.clearInterval(interval)
  }, [lockoutUntil])

  useEffect(() => {
    return () => {
      if (announceTimerRef.current) window.clearTimeout(announceTimerRef.current)
    }
  }, [])

  if (!loading && profile) {
    return <Navigate to={getDefaultRouteForRole(profile.role)} replace />
  }

  const announcePolite = (message: string) => {
    if (announceTimerRef.current) window.clearTimeout(announceTimerRef.current)
    setPoliteAnnouncement('')
    announceTimerRef.current = window.setTimeout(() => {
      setPoliteAnnouncement(message)
    }, 350)
  }

  const validateUsername = (raw: string): string => {
    const normalized = normalizeUsername(raw)
    if (!normalized) {
      return 'Masukkan username atau email akun Anda.'
    }
    if (!isValidLoginIdentifier(raw)) {
      return 'Masukkan username atau alamat email yang valid.'
    }
    return ''
  }

  const validatePassword = (raw: string): string => {
    if (!raw) {
      return 'Masukkan kata sandi akun Anda.'
    }
    if (raw.length > 128) {
      return 'Kata sandi melebihi batas panjang maksimum.'
    }
    return ''
  }

  const handleUsernameBlur = () => {
    if (!usernameTouched && !username) return
    setUsernameTouched(true)
    const msg = validateUsername(username)
    setUsernameError(msg)
    if (msg) announcePolite(`Username: ${msg}`)
  }

  const handlePasswordBlur = () => {
    setCapsLockOn(false)
    if (!passwordTouched && !password) return
    setPasswordTouched(true)
    const msg = validatePassword(password)
    setPasswordError(msg)
    if (msg) announcePolite(`Kata sandi: ${msg}`)
  }

  const handlePasswordKeyEvent = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'))
    }
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (isSubmitting || isLockedOut) return

    setFormError(null)
    setUsernameTouched(true)
    setPasswordTouched(true)

    const nextUserError = validateUsername(username)
    const nextPassError = validatePassword(password)
    setUsernameError(nextUserError)
    setPasswordError(nextPassError)

    if (nextUserError) {
      usernameRef.current?.focus()
      return
    }
    if (nextPassError) {
      passwordRef.current?.focus()
      return
    }

    setIsSubmitting(true)
    try {
      const normalized = normalizeUsername(username)
      const result = await signIn(normalized, password, nextPath)

      if (!result.ok) {
        if (result.code === 'not_configured') {
          setFormError({
            tone: 'warning',
            message: result.error ?? 'Server Supabase belum terhubung.',
          })
          return
        }

        if (result.code === 'locked' || result.code === 'rate_limited') {
          setNowMs(Date.now())
          setFormError({
            tone: 'warning',
            message: result.error ?? 'Terlalu banyak percobaan gagal. Silakan tunggu sejenak.',
          })
          announcePolite('Terlalu banyak percobaan gagal. Tombol masuk dijeda sementara.')
          return
        }

        setFormError({
          tone: 'error',
          message: result.error ?? 'Username atau kata sandi tidak sesuai.',
        })
        setPassword('')
        passwordRef.current?.focus()
        return
      }

      navigate(result.redirectPath ?? '/', { replace: true })
    } finally {
      setIsSubmitting(false)
    }
  }

  const usernameDescribedBy = usernameError ? usernameErrorId : undefined

  const passwordDescribedBy =
    [capsLockOn ? capsLockHintId : null, passwordError ? passwordErrorId : null]
      .filter(Boolean)
      .join(' ') || undefined

  return (
    <div className="auth-monolith flex min-h-dvh w-full flex-col lg:grid lg:grid-cols-[minmax(28rem,50%)_minmax(0,1fr)] lg:bg-white lg:bg-none">
      {/* Mounted polite live region for blur/status announcements */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only-clean">
        {politeAnnouncement}
      </div>

      {/* Desktop Left Branding Panel (>= lg) — Superdesign Burgundy Gradient */}
      <aside className="brand-gradient relative hidden flex-col justify-between overflow-hidden p-12 text-white lg:flex xl:p-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-[10%] -right-[10%] h-96 w-96 rounded-full bg-white/5 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-[6%] -left-[6%] h-72 w-72 rounded-full bg-rose-400/15 blur-2xl"
        />

        <div className="relative z-10 flex items-center gap-3.5">
          <BrandMark inverted />
          <div className="flex flex-col leading-tight">
            <span className="text-[1.0625rem] font-bold tracking-tight text-white">
              Tabungan Siswa
            </span>
            <span className="text-[0.75rem] font-medium text-rose-100/75">
              SDIT ATTIN SUMBAR
            </span>
          </div>
        </div>

        <div className="relative z-10 my-auto flex max-w-lg flex-col gap-8 py-10">
          <div className="space-y-5">
            <h2 className="text-[clamp(2.125rem,1.5rem+1.6vw,3rem)] font-bold leading-[1.12] tracking-tight text-white [text-wrap:balance]">
              Mengelola <span className="text-rose-300">tabungan</span> siswa kini lebih{' '}
              <span className="text-rose-300">tertib</span>.
            </h2>
            <p className="max-w-[40ch] text-[1.0625rem] font-light leading-[1.6] text-rose-50/80 [text-wrap:pretty]">
              Satu platform terpadu untuk pencatatan setoran, penarikan dana, rekonsiliasi kas harian, dan jejak audit per kelas secara akurat.
            </p>
          </div>

          {/* Translucent passbook highlight card */}
          <div className="auth-specimen rounded-[24px] p-6">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[0.8125rem] font-semibold text-white">
                Buku Kas Digital
              </span>
              <span className="auth-specimen-chip rounded-full px-3 py-1 font-mono text-[0.75rem] font-medium tabular-nums">
                TA 2026/2027
              </span>
            </div>

            <div className="mt-5">
              <p className="text-[1.0625rem] font-bold tracking-tight text-white">
                SDIT ATTIN SUMBAR
              </p>
              <p className="mt-1 text-[0.8125rem] text-rose-100/75">
                Administrasi tabungan siswa terintegrasi
              </p>
            </div>

            <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-white/10 pt-5">
              <div className="min-w-0">
                <dt className="text-[0.8125rem] font-semibold text-white">Admin Tata Usaha</dt>
                <dd className="mt-0.5 text-[0.75rem] text-rose-100/75">Rekonsiliasi &amp; laporan</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[0.8125rem] font-semibold text-white">Wali Kelas</dt>
                <dd className="mt-0.5 text-[0.75rem] text-rose-100/75">Input setoran per kelas</dd>
              </div>
            </dl>
          </div>
        </div>

        <footer className="relative z-10 flex items-center gap-4 text-[0.8125rem] text-rose-100/65">
          <span>&copy; 2026 SDIT ATTIN SUMBAR</span>
          <span aria-hidden="true" className="h-1 w-1 rounded-full bg-rose-100/35" />
          <span className="inline-flex items-center gap-1.5 text-rose-100/80">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Akses berbasis peran</span>
          </span>
        </footer>
      </aside>

      {/* Mobile App Hero (< lg) */}
      <header className="auth-mobile-hero relative shrink-0 overflow-hidden pt-[calc(2rem+env(safe-area-inset-top,0px))] pb-7 pl-[max(1.25rem,env(safe-area-inset-left,0px))] pr-[max(1.25rem,env(safe-area-inset-right,0px))] text-white sm:px-8 sm:pt-[calc(2.5rem+env(safe-area-inset-top,0px))] sm:pb-8 lg:hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-10 h-44 w-44 rounded-full bg-rose-400/20 blur-2xl"
        />
        <div className="relative z-10 mx-auto flex w-full max-w-[26rem] flex-col gap-3">
          <div className="flex items-center gap-3.5">
            <BrandMark inverted size="lg" />
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-[1.1875rem] font-bold leading-[1.2] tracking-tight text-white">
                Tabungan Siswa
              </span>
              <span className="mt-0.5 truncate text-[0.75rem] font-medium leading-[1.3] text-rose-100/80">
                SDIT ATTIN SUMBAR
              </span>
            </div>
          </div>
          <p className="text-[0.8125rem] leading-[1.45] text-rose-50/85">
            Portal pencatatan setoran, penarikan, dan verifikasi kas harian per kelas.
          </p>
        </div>
      </header>

      {/* Right Column (Desktop) / Elevated Rounded Sheet (Mobile < lg) */}
      <div className="auth-sheet auth-sheet-enter flex flex-1 flex-col justify-between bg-white pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] pl-[max(1.25rem,env(safe-area-inset-left,0px))] pr-[max(1.25rem,env(safe-area-inset-right,0px))] pt-8 sm:px-8 sm:pt-10 lg:min-h-dvh lg:p-0">
        {/* Centered Open Form */}
        <main className="flex flex-1 flex-col items-center justify-start sm:justify-center lg:px-12 lg:py-16 xl:px-20">
          <div className="mx-auto w-full max-w-md">
            <header className="mb-8 flex flex-col gap-1.5 lg:mb-10">
              <h1
                id="login-heading"
                ref={headingRef}
                tabIndex={-1}
                className="text-[1.75rem] font-bold leading-[1.2] tracking-tight text-slate-900 outline-none lg:text-[2rem]"
              >
                Selamat datang kembali
              </h1>
              <p className="text-[0.875rem] leading-[1.5] text-slate-500 lg:text-[0.9375rem]">
                Masuk dengan aman ke portal Admin Tata Usaha atau Wali Kelas.
              </p>
            </header>

            {/* Lockout Notice */}
            {isLockedOut && (
              <div
                role="status"
                className="mb-6 flex items-start gap-2.5 rounded-2xl border border-audit-border bg-audit-subtle px-4 py-3.5 text-[0.8125rem] leading-[1.45] text-on-audit-subtle"
              >
                <Clock className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <p className="min-w-0">
                  Terlalu banyak percobaan gagal. Tunggu{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {formatCountdown(lockoutRemainingMs)}
                  </span>{' '}
                  sebelum mencoba kembali.
                </p>
              </div>
            )}

            {/* Submission / Auth Error Banner */}
            {formError && !isLockedOut && (
              <div
                role={formError.tone === 'error' ? 'alert' : 'status'}
                className={`mb-6 flex items-start gap-2.5 rounded-2xl border px-4 py-3.5 text-[0.8125rem] leading-[1.45] ${
                  formError.tone === 'error'
                    ? 'border-withdrawal-border bg-withdrawal-subtle text-on-withdrawal-subtle'
                    : 'border-audit-border bg-audit-subtle text-on-audit-subtle'
                }`}
              >
                {formError.tone === 'error' ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Info className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                )}
                <p className="min-w-0">{formError.message}</p>
              </div>
            )}

            <form
              method="post"
              action="/login"
              onSubmit={handleSubmit}
              noValidate
              aria-labelledby="login-heading"
              className="space-y-6"
            >
              {/* Username / Email Field */}
              <div className="space-y-2">
                <label
                  htmlFor={usernameId}
                  className="ml-1 block w-fit text-[0.875rem] font-semibold leading-[1.3] text-slate-700"
                >
                  Username atau Email
                </label>
                <div className="relative flex items-center">
                  <UserRound
                    className="pointer-events-none absolute start-4 h-[1.125rem] w-[1.125rem] shrink-0 text-slate-400"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <input
                    ref={usernameRef}
                    id={usernameId}
                    name="username"
                    type="text"
                    required
                    maxLength={100}
                    autoComplete="username"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="next"
                    placeholder="adminsd@attin.com atau 1madinah"
                    value={username}
                    aria-invalid={usernameError ? 'true' : 'false'}
                    aria-describedby={usernameDescribedBy}
                    onChange={(e) => {
                      setUsername(e.target.value)
                      if (usernameError) setUsernameError('')
                      if (formError) setFormError(null)
                    }}
                    onBlur={handleUsernameBlur}
                    className={`auth-input min-h-[3.25rem] w-full rounded-2xl border bg-slate-50 ps-12 pe-4 py-3.5 text-base text-slate-900 placeholder:text-slate-400 outline-none transition-all duration-150 sm:text-[0.9375rem] ${
                      usernameError
                        ? 'border-withdrawal bg-white focus:ring-4 focus:ring-rose-50'
                        : 'border-slate-200 hover:border-slate-300 focus:border-rose-500 focus:bg-white focus:ring-4 focus:ring-rose-50'
                    }`}
                  />
                </div>
                {usernameError && (
                  <p
                    id={usernameErrorId}
                    className="ml-1 flex items-start gap-1.5 text-[0.75rem] font-medium leading-[1.4] text-on-withdrawal-subtle"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>{usernameError}</span>
                  </p>
                )}
              </div>

              {/* Password Field */}
              <div className="space-y-2">
                <div className="ml-1 flex items-center justify-between gap-2">
                  <label
                    htmlFor={passwordId}
                    className="text-[0.875rem] font-semibold leading-[1.3] text-slate-700"
                  >
                    Kata Sandi
                  </label>
                  <button
                    type="button"
                    onClick={() => setHelpOpen(true)}
                    className="link-underline rounded-xs py-0.5 text-[0.75rem] font-bold text-rose-600 transition-colors hover:text-rose-700 hover:underline"
                  >
                    Lupa?
                  </button>
                </div>

                <div className="relative flex items-center">
                  <Lock
                    className="pointer-events-none absolute start-4 h-[1.125rem] w-[1.125rem] shrink-0 text-slate-400"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <input
                    ref={passwordRef}
                    id={passwordId}
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    maxLength={128}
                    autoComplete="current-password"
                    enterKeyHint="done"
                    placeholder="••••••••"
                    value={password}
                    aria-invalid={passwordError ? 'true' : 'false'}
                    aria-describedby={passwordDescribedBy}
                    onKeyDown={handlePasswordKeyEvent}
                    onKeyUp={handlePasswordKeyEvent}
                    onChange={(e) => {
                      setPassword(e.target.value)
                      if (passwordError) setPasswordError('')
                      if (formError) setFormError(null)
                    }}
                    onBlur={handlePasswordBlur}
                    className={`auth-input min-h-[3.25rem] w-full rounded-2xl border bg-slate-50 ps-12 pe-12 py-3.5 text-base text-slate-900 placeholder:text-slate-400 outline-none transition-all duration-150 sm:text-[0.9375rem] ${
                      passwordError
                        ? 'border-withdrawal bg-white focus:ring-4 focus:ring-rose-50'
                        : 'border-slate-200 hover:border-slate-300 focus:border-rose-500 focus:bg-white focus:ring-4 focus:ring-rose-50'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    aria-describedby={visibilityNoteId}
                    className="absolute end-2 inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                  >
                    {showPassword ? (
                      <EyeOff className="h-[1.125rem] w-[1.125rem]" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <Eye className="h-[1.125rem] w-[1.125rem]" strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </button>
                </div>

                <span id={visibilityNoteId} className="sr-only-clean">
                  Perhatian: menampilkan kata sandi akan membuatnya terlihat di layar.
                </span>

                {capsLockOn && (
                  <p
                    id={capsLockHintId}
                    className="ml-1 flex items-center gap-1.5 text-[0.75rem] font-medium leading-[1.4] text-on-audit-subtle"
                  >
                    <Info className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Caps Lock sedang aktif.</span>
                  </p>
                )}

                {passwordError && (
                  <p
                    id={passwordErrorId}
                    className="ml-1 flex items-start gap-1.5 text-[0.75rem] font-medium leading-[1.4] text-on-withdrawal-subtle"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>{passwordError}</span>
                  </p>
                )}
              </div>

              {/* Primary Action */}
              <button
                type="submit"
                disabled={isSubmitting || isLockedOut}
                className="group inline-flex min-h-[3.5rem] w-full items-center justify-center gap-2 rounded-2xl bg-[#4c0519] px-5 py-4 text-[0.9375rem] font-bold text-white shadow-lg shadow-rose-900/20 transition-all hover:bg-[#3d0414] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-5 w-5 shrink-0 animate-spin" aria-hidden="true" />
                    <span>Memverifikasi…</span>
                  </>
                ) : isLockedOut ? (
                  <>
                    <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="tabular-nums">
                      Coba lagi dalam {formatCountdown(lockoutRemainingMs)}
                    </span>
                  </>
                ) : (
                  <>
                    <span>Masuk ke Dashboard</span>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </>
                )}
              </button>
            </form>

            {/* Authorized Access Divider */}
            <div className="relative my-8">
              <div className="absolute inset-0 flex items-center" aria-hidden="true">
                <div className="w-full border-t border-slate-100" />
              </div>
              <div className="relative flex justify-center text-[0.6875rem] uppercase">
                <span className="bg-white px-4 font-bold tracking-widest text-slate-400">
                  Akses Terotorisasi
                </span>
              </div>
            </div>

            {/* Quiet Status & Dev Preview Link */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/80 px-4 py-3 text-[0.75rem] text-slate-600">
              <span className="inline-flex items-center gap-2 font-medium">
                <span
                  className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                    isConfigured ? 'bg-deposit' : 'bg-audit'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {isConfigured ? 'Server Supabase terhubung' : 'Menunggu konfigurasi .env'}
                </span>
              </span>

              {isDevPreviewMode && (
                <Link
                  to="/"
                  className="link-underline rounded-xs font-bold text-[#4c0519] underline hover:text-rose-700"
                >
                  Pratinjau Lokal
                </Link>
              )}
            </div>
          </div>
        </main>

        {/* Discreet Bottom Line (Desktop only) */}
        <footer className="hidden items-center justify-between gap-4 border-t border-slate-100 px-10 py-5 text-[0.75rem] text-slate-400 lg:flex">
          <span className="font-semibold text-slate-500">SDIT ATTIN SUMBAR</span>
          <span>Portal internal administrasi tabungan siswa</span>
        </footer>
      </div>

      {/* Recovery Help Dialog */}
      <NativeDialog
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        labelledBy="login-help-title"
      >
        <div className="rounded-[28px] border border-slate-100 bg-white p-6 text-slate-900 shadow-[var(--shadow-overlay)]">
          <header className="mb-4 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-[#4c0519]">
                <HelpCircle className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div>
                <h2 id="login-help-title" className="text-[1.0625rem] font-bold tracking-tight">
                  Bantuan Akses Akun
                </h2>
                <p className="mt-0.5 text-[0.75rem] text-slate-500">
                  Pemulihan kata sandi dikelola terpusat demi keamanan data siswa.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              aria-label="Tutup bantuan akses akun"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          <dl className="divide-y divide-slate-100 rounded-2xl border border-slate-100 bg-slate-50 text-[0.8125rem]">
            <div className="px-4 py-3.5">
              <dt className="font-bold text-slate-900">Wali Kelas</dt>
              <dd className="mt-1 leading-[1.55] text-slate-600">
                Username menggunakan nama kelas huruf kecil tanpa spasi (contoh:{' '}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[0.75rem] text-[#4c0519]">
                  1madinah
                </code>
                ). Jika lupa kata sandi, hubungi Admin Tata Usaha untuk reset kata sandi kelas Anda.
              </dd>
            </div>
            <div className="px-4 py-3.5">
              <dt className="font-bold text-slate-900">Admin Tata Usaha</dt>
              <dd className="mt-1 leading-[1.55] text-slate-600">
                Reset kata sandi dilakukan melalui dashboard autentikasi Supabase oleh pengelola sistem sekolah.
              </dd>
            </div>
          </dl>

          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              className="inline-flex h-11 items-center justify-center rounded-2xl bg-[#4c0519] px-6 text-[0.8125rem] font-bold text-white shadow-md shadow-rose-900/15 transition-all hover:bg-[#3d0414] active:scale-[0.98]"
            >
              Mengerti
            </button>
          </div>
        </div>
      </NativeDialog>
    </div>
  )
}
