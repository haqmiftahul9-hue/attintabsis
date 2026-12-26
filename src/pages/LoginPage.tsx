import { useEffect, useId, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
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
import { isValidUsernameFormat, normalizeUsername } from '@/lib/supabase'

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
        size === 'lg' ? 'h-10 w-10 rounded-xl' : 'h-8 w-8 rounded-md'
      } ${inverted ? 'bg-on-primary text-primary' : 'bg-primary text-on-primary'}`}
    >
      <svg
        width={size === 'lg' ? 18 : 16}
        height={size === 'lg' ? 18 : 16}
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
  const usernameHintId = useId()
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

  // Selaraskan warna status bar mobile dengan hero obsidian (#09090B)
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (!meta) return
    const previous = meta.getAttribute('content') ?? '#FAFAFA'
    const mq = window.matchMedia('(max-width: 63.99rem)')

    const syncThemeColor = () => {
      meta.setAttribute('content', mq.matches ? '#09090B' : '#FFFFFF')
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
      return 'Masukkan username akun Anda.'
    }
    if (!isValidUsernameFormat(raw)) {
      return 'Gunakan huruf, angka, titik, atau tanda hubung (3–40 karakter tanpa spasi).'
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

  const usernameDescribedBy = [usernameHintId, usernameError ? usernameErrorId : null]
    .filter(Boolean)
    .join(' ')

  const passwordDescribedBy =
    [capsLockOn ? capsLockHintId : null, passwordError ? passwordErrorId : null]
      .filter(Boolean)
      .join(' ') || undefined

  return (
    <div className="auth-monolith flex min-h-dvh w-full flex-col lg:grid lg:grid-cols-[minmax(26rem,46%)_minmax(0,1fr)] lg:bg-surface-card lg:bg-none">
      {/* Mounted polite live region for blur/status announcements */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only-clean">
        {politeAnnouncement}
      </div>

      {/* Desktop Left Architectural Monolith (>= lg) */}
      <aside className="auth-monolith hidden flex-col justify-between p-10 text-on-primary lg:m-3.5 lg:flex lg:rounded-2xl xl:p-14">
        <div className="flex items-center gap-3">
          <BrandMark inverted />
          <span className="text-[0.9375rem] font-semibold tracking-[-0.015em] text-on-primary">
            Tabungan Siswa
          </span>
        </div>

        <div className="my-auto flex max-w-[30rem] flex-col gap-10 py-10">
          <div className="flex flex-col gap-4">
            <h2 className="max-w-[14ch] text-[clamp(2rem,1.4rem+1.35vw,2.625rem)] font-semibold leading-[1.1] tracking-[-0.035em] text-on-primary [text-wrap:balance]">
              Satu buku kas untuk setiap kelas.
            </h2>
            <p className="max-w-[38ch] text-[0.9375rem] leading-[1.6] text-[#A1A1AA] [text-wrap:pretty]">
              Kelola setoran, penarikan, dan verifikasi kas harian SDIT ATTIN SUMBAR secara tertib, terpantau, dan terpisah per kelas.
            </p>
          </div>

          {/* Borderless tonal passbook specimen — grouped purely by space */}
          <div className="auth-specimen rounded-xl p-6">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[0.8125rem] font-semibold text-on-primary">
                Buku Kas Digital
              </span>
              <span className="auth-specimen-chip rounded-full px-2.5 py-1 font-mono text-[0.75rem] font-medium tabular-nums">
                TA 2026/2027
              </span>
            </div>

            <div className="mt-6">
              <p className="text-[1.0625rem] font-semibold tracking-[-0.02em] text-on-primary">
                SDIT ATTIN SUMBAR
              </p>
              <p className="mt-1 text-[0.8125rem] text-[#A1A1AA]">
                Administrasi tabungan siswa terpadu
              </p>
            </div>

            <dl className="mt-7 flex flex-wrap gap-x-8 gap-y-4">
              <div className="min-w-0">
                <dt className="text-[0.8125rem] font-medium text-[#E4E4E7]">Admin Tata Usaha</dt>
                <dd className="mt-0.5 text-[0.75rem] text-[#A1A1AA]">Rekonsiliasi &amp; laporan</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[0.8125rem] font-medium text-[#E4E4E7]">Wali Kelas</dt>
                <dd className="mt-0.5 text-[0.75rem] text-[#A1A1AA]">Input setoran per kelas</dd>
              </div>
            </dl>
          </div>
        </div>

        <footer className="flex items-center justify-between gap-4 text-[0.75rem] text-[#A1A1AA]">
          <span className="font-medium text-[#D4D4D8]">SDIT ATTIN SUMBAR</span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#D4D4D8]" strokeWidth={1.75} aria-hidden="true" />
            <span>Akses berbasis peran</span>
          </span>
        </footer>
      </aside>

      {/* Mobile App Hero (< lg) — ringkas, presisi sejajar dengan form di bawahnya */}
      <header className="auth-mobile-hero shrink-0 pt-[calc(2rem+env(safe-area-inset-top,0px))] pb-7 pl-[max(1.25rem,env(safe-area-inset-left,0px))] pr-[max(1.25rem,env(safe-area-inset-right,0px))] text-on-primary sm:px-8 sm:pt-[calc(2.5rem+env(safe-area-inset-top,0px))] sm:pb-8 lg:hidden">
        <div className="mx-auto flex w-full max-w-[23.5rem] items-center gap-3.5">
          <BrandMark inverted size="lg" />
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-[1.125rem] font-bold leading-[1.2] tracking-[-0.025em] text-on-primary">
              Tabungan Siswa
            </span>
            <span className="mt-0.5 truncate text-[0.75rem] font-medium leading-[1.3] text-[#A1A1AA]">
              SDIT ATTIN SUMBAR
            </span>
          </div>
        </div>
      </header>

      {/* Right Column (Desktop) / Elevated Rounded Sheet (Mobile < lg) */}
      <div className="auth-sheet auth-sheet-enter flex flex-1 flex-col justify-between bg-surface-card pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] pl-[max(1.25rem,env(safe-area-inset-left,0px))] pr-[max(1.25rem,env(safe-area-inset-right,0px))] pt-7 sm:px-8 sm:pt-9 lg:min-h-dvh lg:p-0">
        {/* Centered Open Form */}
        <main className="flex flex-1 flex-col items-center justify-start sm:justify-center lg:px-8 lg:py-12">
          <div className="mx-auto w-full max-w-[23.5rem]">
            <header className="mb-6 flex flex-col gap-1 lg:mb-8 lg:gap-1.5">
              <h1
                id="login-heading"
                ref={headingRef}
                tabIndex={-1}
                className="text-[1.5rem] font-bold leading-[1.2] tracking-[-0.03em] text-on-surface outline-none lg:text-[1.625rem]"
              >
                Masuk
              </h1>
              <p className="text-[0.875rem] leading-[1.45] text-on-surface-muted lg:text-[0.9375rem]">
                Akun Admin TU atau wali kelas.
              </p>
            </header>

            {/* Lockout Notice */}
            {isLockedOut && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-audit-border bg-audit-subtle px-3.5 py-3 text-[0.8125rem] leading-[1.45] text-on-audit-subtle"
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
                className={`mb-5 flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[0.8125rem] leading-[1.45] ${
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
              className="flex flex-col gap-5"
            >
              {/* Username Field — Flutter / Konsta rounded filled input */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor={usernameId}
                  className="w-fit text-[0.8125rem] font-semibold leading-[1.3] text-on-surface"
                >
                  Username
                </label>
                <div className="relative flex items-center">
                  <UserRound
                    className="pointer-events-none absolute start-3.5 h-[1.125rem] w-[1.125rem] shrink-0 text-muted"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <input
                    ref={usernameRef}
                    id={usernameId}
                    name="username"
                    type="text"
                    required
                    maxLength={40}
                    autoComplete="username"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="next"
                    placeholder="contoh: 1madinah"
                    value={username}
                    aria-invalid={usernameError ? 'true' : 'false'}
                    aria-describedby={usernameDescribedBy}
                    onChange={(e) => {
                      setUsername(e.target.value)
                      if (usernameError) setUsernameError('')
                      if (formError) setFormError(null)
                    }}
                    onBlur={handleUsernameBlur}
                    className={`auth-input min-h-[3.25rem] w-full rounded-xl border bg-surface-muted ps-11 pe-4 text-base leading-[1.4] text-on-surface placeholder:text-muted transition-[border-color,background-color] duration-150 sm:text-[0.9375rem] lg:min-h-12 lg:bg-surface lg:text-[0.875rem] ${
                      usernameError
                        ? 'border-withdrawal bg-surface-card focus-visible:outline-withdrawal'
                        : 'border-[var(--color-input-border)] hover:border-on-surface-muted focus-visible:border-primary focus-visible:bg-surface-card'
                    }`}
                  />
                </div>
                <p id={usernameHintId} className="text-[0.75rem] leading-[1.4] text-on-surface-muted">
                  Nama kelas tanpa spasi
                </p>
                {usernameError && (
                  <p
                    id={usernameErrorId}
                    className="flex items-start gap-1.5 text-[0.75rem] font-medium leading-[1.4] text-on-withdrawal-subtle"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>{usernameError}</span>
                  </p>
                )}
              </div>

              {/* Password Field */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={passwordId}
                    className="text-[0.8125rem] font-semibold leading-[1.3] text-on-surface"
                  >
                    Kata sandi
                  </label>
                  <button
                    type="button"
                    onClick={() => setHelpOpen(true)}
                    className="link-underline rounded-xs py-0.5 text-[0.75rem] font-medium text-on-surface-muted transition-colors hover:text-on-surface hover:underline"
                  >
                    Lupa kata sandi?
                  </button>
                </div>

                <div className="relative flex items-center">
                  <Lock
                    className="pointer-events-none absolute start-3.5 h-[1.125rem] w-[1.125rem] shrink-0 text-muted"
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
                    placeholder="Masukkan kata sandi"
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
                    className={`auth-input min-h-[3.25rem] w-full rounded-xl border bg-surface-muted ps-11 pe-12 text-base leading-[1.4] text-on-surface placeholder:text-muted transition-[border-color,background-color] duration-150 sm:text-[0.9375rem] lg:min-h-12 lg:bg-surface lg:text-[0.875rem] ${
                      passwordError
                        ? 'border-withdrawal bg-surface-card focus-visible:outline-withdrawal'
                        : 'border-[var(--color-input-border)] hover:border-on-surface-muted focus-visible:border-primary focus-visible:bg-surface-card'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    aria-describedby={visibilityNoteId}
                    className="absolute end-1.5 inline-flex h-10 w-10 items-center justify-center rounded-lg text-on-surface-muted transition-colors hover:bg-surface-card hover:text-on-surface lg:h-9 lg:w-9 lg:hover:bg-surface-muted"
                  >
                    {showPassword ? (
                      <EyeOff className="h-[1.125rem] w-[1.125rem] lg:h-4 lg:w-4" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <Eye className="h-[1.125rem] w-[1.125rem] lg:h-4 lg:w-4" strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </button>
                </div>

                <span id={visibilityNoteId} className="sr-only-clean">
                  Perhatian: menampilkan kata sandi akan membuatnya terlihat di layar.
                </span>

                {capsLockOn && (
                  <p
                    id={capsLockHintId}
                    className="flex items-center gap-1.5 text-[0.75rem] font-medium leading-[1.4] text-on-audit-subtle"
                  >
                    <Info className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Caps Lock sedang aktif.</span>
                  </p>
                )}

                {passwordError && (
                  <p
                    id={passwordErrorId}
                    className="flex items-start gap-1.5 text-[0.75rem] font-medium leading-[1.4] text-on-withdrawal-subtle"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>{passwordError}</span>
                  </p>
                )}
              </div>

              {/* Primary Action — Flutter FilledButton / Konsta Button Large */}
              <button
                type="submit"
                disabled={isSubmitting || isLockedOut}
                className="press-scale mt-2 inline-flex min-h-[3.25rem] w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-[0.9375rem] font-semibold text-on-primary transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60 lg:min-h-12 lg:text-[0.875rem]"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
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
                  <span>Masuk</span>
                )}
              </button>
            </form>

            {/* Quiet Status & Dev Preview Link */}
            <div className="mt-5 flex items-center justify-between gap-3 text-[0.75rem] text-on-surface-muted">
              <span className="inline-flex items-center gap-2">
                <span
                  className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                    isConfigured ? 'bg-deposit' : 'bg-audit'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {isConfigured ? 'Server siap' : 'Menunggu .env'}
                </span>
              </span>

              {isDevPreviewMode && (
                <Link
                  to="/"
                  className="link-underline rounded-xs py-1 font-medium text-on-surface underline hover:text-on-surface-muted"
                >
                  Pratinjau
                </Link>
              )}
            </div>
          </div>
        </main>

        {/* Discreet Bottom Line (Desktop only — mobile hero already shows school name) */}
        <footer className="hidden items-center justify-between gap-4 px-10 py-5 text-[0.75rem] text-on-surface-muted lg:flex">
          <span>SDIT ATTIN SUMBAR</span>
          <span>Portal internal administrasi tabungan siswa</span>
        </footer>
      </div>

      {/* Recovery Help Dialog */}
      <NativeDialog
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        labelledBy="login-help-title"
      >
        <div className="rounded-2xl border border-outline bg-surface-card p-5 text-on-surface shadow-[var(--shadow-overlay)]">
          <header className="mb-3 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-on-surface-muted" strokeWidth={1.75} aria-hidden="true" />
              <div>
                <h2 id="login-help-title" className="text-[1rem] font-semibold tracking-[-0.015em]">
                  Bantuan Akses Akun
                </h2>
                <p className="mt-0.5 text-[0.75rem] text-on-surface-muted">
                  Pemulihan kata sandi dikelola terpusat demi keamanan data siswa.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              aria-label="Tutup bantuan akses akun"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-outline text-on-surface-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          <dl className="divide-y divide-outline rounded-xl border border-outline bg-surface text-[0.8125rem]">
            <div className="px-3.5 py-3">
              <dt className="font-semibold text-on-surface">Wali Kelas</dt>
              <dd className="mt-0.5 leading-[1.5] text-on-surface-muted">
                Username menggunakan nama kelas huruf kecil tanpa spasi (contoh: <code className="font-mono text-[0.75rem] text-on-surface">1madinah</code>). Jika lupa kata sandi, hubungi Admin Tata Usaha untuk reset kata sandi kelas Anda.
              </dd>
            </div>
            <div className="px-3.5 py-3">
              <dt className="font-semibold text-on-surface">Admin Tata Usaha</dt>
              <dd className="mt-0.5 leading-[1.5] text-on-surface-muted">
                Reset kata sandi dilakukan melalui dashboard autentikasi Supabase oleh pengelola sistem sekolah.
              </dd>
            </div>
          </dl>

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              className="press-scale inline-flex h-10 items-center justify-center rounded-xl bg-primary px-5 text-[0.8125rem] font-semibold text-on-primary transition-colors hover:bg-primary-hover"
            >
              Mengerti
            </button>
          </div>
        </div>
      </NativeDialog>
    </div>
  )
}
