import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { AlertCircle, Eye, EyeOff, Info, Loader2, RefreshCw, X } from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { AUTH_EMAIL_DOMAIN, normalizeUsername } from '@/lib/supabase'
import {
  generateSecurePassword,
  normalizeClassKey,
  suggestUsernameFromClass,
  validateWaliDisplayName,
  validateWaliPassword,
  validateWaliUsername,
  WALI_PASSWORD_MIN_LENGTH,
} from '@/lib/waliAccounts'
import type {
  CreateWaliAccountInput,
  ServiceResult,
  UpdateWaliAccountInput,
  WaliAccount,
} from '@/types/accounts'
import type { SchoolClass } from '@/types/savings'

interface WaliAccountFormDialogProps {
  open: boolean
  mode: 'create' | 'edit'
  classes: SchoolClass[]
  accounts: WaliAccount[]
  initialClassId?: string | null
  account?: WaliAccount | null
  onClose: () => void
  onCreate: (input: CreateWaliAccountInput) => Promise<ServiceResult<unknown>>
  onUpdate: (input: UpdateWaliAccountInput) => Promise<ServiceResult<unknown>>
}

export function WaliAccountFormDialog({
  open,
  mode,
  classes,
  accounts,
  initialClassId,
  account,
  onClose,
  onCreate,
  onUpdate,
}: WaliAccountFormDialogProps) {
  const titleId = useId()
  const classIdAttr = useId()
  const usernameId = useId()
  const usernameHintId = useId()
  const usernameErrId = useId()
  const displayNameId = useId()
  const displayNameErrId = useId()
  const classErrId = useId()
  const passwordId = useId()
  const passwordHintId = useId()
  const passwordErrId = useId()
  const confirmPasswordId = useId()
  const confirmPasswordErrId = useId()

  const classRef = useRef<HTMLSelectElement>(null)
  const usernameRef = useRef<HTMLInputElement>(null)
  const displayNameRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const confirmPasswordRef = useRef<HTMLInputElement>(null)

  const [classId, setClassId] = useState('')
  const [username, setUsername] = useState('')
  const [usernameEditedManually, setUsernameEditedManually] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [displayNameEditedManually, setDisplayNameEditedManually] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const [errors, setErrors] = useState<{
    classId?: string
    username?: string
    displayName?: string
    password?: string
    confirmPassword?: string
    form?: string
  }>({})

  const takenClassKeys = useMemo(() => {
    const set = new Set<string>()
    for (const acc of accounts) {
      if (mode === 'edit' && account && acc.userId === account.userId) continue
      set.add(normalizeClassKey(acc.classId))
    }
    return set
  }, [accounts, mode, account])

  const selectableClasses = useMemo(() => {
    return classes.filter((cls) => !takenClassKeys.has(normalizeClassKey(cls.id)))
  }, [classes, takenClassKeys])

  const isOrphanCurrentClass = useMemo(() => {
    if (mode !== 'edit' || !account) return false
    return !classes.some((cls) => normalizeClassKey(cls.id) === normalizeClassKey(account.classId))
  }, [mode, account, classes])

  useEffect(() => {
    if (!open) return
    setErrors({})
    setSubmitting(false)
    setShowPassword(false)
    setPassword('')
    setConfirmPassword('')

    if (mode === 'edit' && account) {
      setClassId(account.classId)
      setUsername(account.username)
      setDisplayName(account.displayName)
      setUsernameEditedManually(true)
      setDisplayNameEditedManually(true)
      return
    }

    const available = classes.filter(
      (cls) =>
        !accounts.some((acc) => normalizeClassKey(acc.classId) === normalizeClassKey(cls.id)),
    )
    const preselected =
      (initialClassId && available.find((c) => normalizeClassKey(c.id) === normalizeClassKey(initialClassId))) ||
      available[0] ||
      null

    if (preselected) {
      setClassId(preselected.id)
      setUsername(suggestUsernameFromClass(preselected.name))
      const defaultTeacher =
        preselected.teacherId && preselected.teacherName !== 'Belum ditugaskan'
          ? preselected.teacherName
          : `Wali Kelas ${preselected.name}`
      setDisplayName(defaultTeacher)
    } else {
      setClassId('')
      setUsername('')
      setDisplayName('')
    }
    setUsernameEditedManually(false)
    setDisplayNameEditedManually(false)
  }, [open, mode, account, initialClassId, classes, accounts])

  const handleClassChange = (nextClassId: string) => {
    setClassId(nextClassId)
    setErrors((prev) => ({ ...prev, classId: undefined, form: undefined }))
    const cls = classes.find((c) => c.id === nextClassId)
    if (!cls) return
    if (mode === 'create' && !usernameEditedManually) {
      setUsername(suggestUsernameFromClass(cls.name))
      setErrors((prev) => ({ ...prev, username: undefined }))
    }
    if (mode === 'create' && !displayNameEditedManually) {
      setDisplayName(
        cls.teacherId && cls.teacherName !== 'Belum ditugaskan'
          ? cls.teacherName
          : `Wali Kelas ${cls.name}`,
      )
      setErrors((prev) => ({ ...prev, displayName: undefined }))
    }
  }

  const handleGeneratePassword = () => {
    const generated = generateSecurePassword(10)
    setPassword(generated)
    setConfirmPassword(generated)
    setShowPassword(true)
    setErrors((prev) => ({
      ...prev,
      password: undefined,
      confirmPassword: undefined,
      form: undefined,
    }))
  }

  const validateConfirm = (pwd: string, confirm: string): string => {
    if (!confirm) return 'Ulangi kata sandi untuk konfirmasi.'
    if (pwd !== confirm) return 'Konfirmasi kata sandi belum sama.'
    return ''
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (submitting) return

    const classErr = !classId.trim() ? 'Pilih kelas untuk akun wali kelas.' : ''
    const userErr = validateWaliUsername(username)
    const nameErr = validateWaliDisplayName(displayName)
    const passErr = mode === 'create' ? validateWaliPassword(password) : ''
    const confirmErr = mode === 'create' ? validateConfirm(password, confirmPassword) : ''

    if (classErr || userErr || nameErr || passErr || confirmErr) {
      setErrors({
        classId: classErr || undefined,
        username: userErr || undefined,
        displayName: nameErr || undefined,
        password: passErr || undefined,
        confirmPassword: confirmErr || undefined,
      })
      if (classErr) classRef.current?.focus()
      else if (userErr) usernameRef.current?.focus()
      else if (nameErr) displayNameRef.current?.focus()
      else if (passErr) passwordRef.current?.focus()
      else if (confirmErr) confirmPasswordRef.current?.focus()
      return
    }

    setSubmitting(true)
    setErrors({})
    try {
      const normalized = normalizeUsername(username)
      const res =
        mode === 'edit' && account
          ? await onUpdate({
              userId: account.userId,
              classId: classId.trim(),
              username: normalized,
              displayName: displayName.trim(),
            })
          : await onCreate({
              classId: classId.trim(),
              username: normalized,
              displayName: displayName.trim(),
              password,
            })

      if (!res.ok) {
        setErrors({ form: res.error })
        return
      }
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  const normalizedPreview = normalizeUsername(username)
  const noAvailableClasses = mode === 'create' && selectableClasses.length === 0

  return (
    <NativeDialog open={open} onClose={onClose} labelledBy={titleId} closeOnBackdrop={!submitting}>
      <div className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-lg border border-outline bg-surface-card p-4 text-on-surface shadow-[var(--shadow-overlay)] sm:p-5">
        <header className="mb-4 flex items-start justify-between gap-2">
          <div>
            <h1 id={titleId} className="text-[1rem] font-semibold tracking-[-0.015em]">
              {mode === 'edit' ? 'Edit Akun Wali Kelas' : 'Tambah Akun Wali Kelas'}
            </h1>
            <p className="mt-0.5 text-[0.75rem] text-on-surface-muted">
              {mode === 'edit'
                ? 'Ubah nama tampilan, username login, atau penempatan kelas.'
                : 'Setiap kelas memiliki 1 akun login khusus untuk halaman wali kelas.'}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup form akun wali kelas"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-outline text-on-surface-muted hover:bg-surface-muted disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        {noAvailableClasses ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-2.5 rounded-sm border border-audit-border bg-audit-subtle px-3 py-3 text-[0.8125rem] text-on-audit-subtle">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="min-w-0">
                Semua kelas yang terdaftar saat ini sudah memiliki akun wali kelas (aturan 1 kelas = 1 akun).
                Untuk mengganti wali kelas, gunakan tombol <strong>Edit</strong> atau <strong>Reset Password</strong> pada kelas terkait.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="h-9 w-full rounded-sm bg-primary text-[0.8125rem] font-semibold text-on-primary hover:bg-primary-hover"
            >
              Mengerti
            </button>
          </div>
        ) : (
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
              <label htmlFor={classIdAttr} className="text-[0.75rem] font-medium text-on-surface">
                Kelas <span aria-hidden="true">*</span>
              </label>
              <select
                ref={classRef}
                id={classIdAttr}
                name="classId"
                required
                value={classId}
                aria-invalid={errors.classId ? 'true' : 'false'}
                aria-describedby={errors.classId ? classErrId : undefined}
                onChange={(e) => handleClassChange(e.target.value)}
                className={`h-9 w-full min-w-0 rounded-sm border bg-surface-card px-2.5 text-base focus:outline-none sm:text-[0.8125rem] ${
                  errors.classId
                    ? 'border-withdrawal focus:border-withdrawal'
                    : 'border-outline focus:border-primary'
                }`}
              >
                <option value="">Pilih kelas…</option>
                {isOrphanCurrentClass && account && (
                  <option value={account.classId}>
                    {account.classId} (tidak ditemukan di master kelas)
                  </option>
                )}
                {selectableClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                    {cls.teacherId && cls.teacherName !== 'Belum ditugaskan'
                      ? ` — ${cls.teacherName}`
                      : ''}
                  </option>
                ))}
              </select>
              {errors.classId && (
                <p id={classErrId} className="flex items-start gap-1 text-[0.75rem] text-on-withdrawal-subtle">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{errors.classId}</span>
                </p>
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-1">
              <label htmlFor={usernameId} className="text-[0.75rem] font-medium text-on-surface">
                Username Login <span aria-hidden="true">*</span>
              </label>
              <p id={usernameHintId} className="text-[0.75rem] text-on-surface-muted">
                Otomatis tanpa spasi. Email internal:{' '}
                <code className="font-mono text-on-surface">
                  {(normalizedPreview || 'kelas') + '@' + AUTH_EMAIL_DOMAIN}
                </code>
              </p>
              <input
                ref={usernameRef}
                id={usernameId}
                name="username"
                type="text"
                required
                maxLength={40}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="contoh: 1madinah"
                value={username}
                aria-invalid={errors.username ? 'true' : 'false'}
                aria-describedby={errors.username ? `${usernameHintId} ${usernameErrId}` : usernameHintId}
                onChange={(e) => {
                  setUsernameEditedManually(true)
                  setUsername(e.target.value)
                  if (errors.username || errors.form) {
                    setErrors((prev) => ({ ...prev, username: undefined, form: undefined }))
                  }
                }}
                onBlur={() => {
                  const err = validateWaliUsername(username)
                  setUsername((prev) => normalizeUsername(prev))
                  setErrors((prev) => ({ ...prev, username: err || undefined }))
                }}
                className={`h-9 w-full min-w-0 rounded-sm border bg-surface px-2.5 font-mono text-base focus:bg-surface-card focus:outline-none sm:text-[0.8125rem] ${
                  errors.username
                    ? 'border-withdrawal focus:border-withdrawal'
                    : 'border-outline focus:border-primary'
                }`}
              />
              {errors.username && (
                <p id={usernameErrId} className="flex items-start gap-1 text-[0.75rem] text-on-withdrawal-subtle">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{errors.username}</span>
                </p>
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-1">
              <label htmlFor={displayNameId} className="text-[0.75rem] font-medium text-on-surface">
                Nama Tampilan Wali Kelas <span aria-hidden="true">*</span>
              </label>
              <input
                ref={displayNameRef}
                id={displayNameId}
                name="displayName"
                type="text"
                required
                maxLength={80}
                placeholder="Contoh: Ustadzah Yesi"
                value={displayName}
                aria-invalid={errors.displayName ? 'true' : 'false'}
                aria-describedby={errors.displayName ? displayNameErrId : undefined}
                onChange={(e) => {
                  setDisplayNameEditedManually(true)
                  setDisplayName(e.target.value)
                  if (errors.displayName || errors.form) {
                    setErrors((prev) => ({ ...prev, displayName: undefined, form: undefined }))
                  }
                }}
                onBlur={() => {
                  if (!displayName) return
                  const err = validateWaliDisplayName(displayName)
                  setErrors((prev) => ({ ...prev, displayName: err || undefined }))
                }}
                className={`h-9 w-full min-w-0 rounded-sm border bg-surface px-2.5 text-base focus:bg-surface-card focus:outline-none sm:text-[0.8125rem] ${
                  errors.displayName
                    ? 'border-withdrawal focus:border-withdrawal'
                    : 'border-outline focus:border-primary'
                }`}
              />
              {errors.displayName && (
                <p id={displayNameErrId} className="flex items-start gap-1 text-[0.75rem] text-on-withdrawal-subtle">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{errors.displayName}</span>
                </p>
              )}
            </div>

            {mode === 'create' ? (
              <>
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor={passwordId} className="text-[0.75rem] font-medium text-on-surface">
                      Kata Sandi Awal <span aria-hidden="true">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleGeneratePassword}
                      className="press-scale inline-flex items-center gap-1 rounded-xs border border-outline bg-surface px-2 py-0.5 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
                    >
                      <RefreshCw className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>Acak Password</span>
                    </button>
                  </div>
                  <p id={passwordHintId} className="text-[0.75rem] text-on-surface-muted">
                    Minimal {WALI_PASSWORD_MIN_LENGTH} karakter. Bagikan ke wali kelas setelah akun dibuat.
                  </p>
                  <div className="relative flex items-center">
                    <input
                      ref={passwordRef}
                      id={passwordId}
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={WALI_PASSWORD_MIN_LENGTH}
                      maxLength={128}
                      autoComplete="new-password"
                      placeholder="Masukkan kata sandi awal"
                      value={password}
                      aria-invalid={errors.password ? 'true' : 'false'}
                      aria-describedby={
                        errors.password ? `${passwordHintId} ${passwordErrId}` : passwordHintId
                      }
                      onChange={(e) => {
                        setPassword(e.target.value)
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
                        if (!password) return
                        const err = validateWaliPassword(password)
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
                  <label htmlFor={confirmPasswordId} className="text-[0.75rem] font-medium text-on-surface">
                    Ulangi Kata Sandi <span aria-hidden="true">*</span>
                  </label>
                  <input
                    ref={confirmPasswordRef}
                    id={confirmPasswordId}
                    name="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={WALI_PASSWORD_MIN_LENGTH}
                    maxLength={128}
                    autoComplete="new-password"
                    placeholder="Ketik ulang kata sandi"
                    value={confirmPassword}
                    aria-invalid={errors.confirmPassword ? 'true' : 'false'}
                    aria-describedby={errors.confirmPassword ? confirmPasswordErrId : undefined}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value)
                      if (errors.confirmPassword || errors.form) {
                        setErrors((prev) => ({
                          ...prev,
                          confirmPassword: undefined,
                          form: undefined,
                        }))
                      }
                    }}
                    onBlur={() => {
                      if (!confirmPassword) return
                      const err = validateConfirm(password, confirmPassword)
                      setErrors((prev) => ({ ...prev, confirmPassword: err || undefined }))
                    }}
                    className={`h-9 w-full min-w-0 rounded-sm border bg-surface px-2.5 font-mono text-base focus:bg-surface-card focus:outline-none sm:text-[0.8125rem] ${
                      errors.confirmPassword
                        ? 'border-withdrawal focus:border-withdrawal'
                        : 'border-outline focus:border-primary'
                    }`}
                  />
                  {errors.confirmPassword && (
                    <p
                      id={confirmPasswordErrId}
                      className="flex items-start gap-1 text-[0.75rem] text-on-withdrawal-subtle"
                    >
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{errors.confirmPassword}</span>
                    </p>
                  )}
                </div>
              </>
            ) : (
              <p className="rounded-sm border border-outline bg-surface px-3 py-2 text-[0.75rem] text-on-surface-muted">
                Untuk mengganti kata sandi wali kelas ini, gunakan tombol <strong>Reset Password</strong> pada tabel akun.
              </p>
            )}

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
                <span>{mode === 'edit' ? 'Simpan Perubahan' : 'Buat Akun'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </NativeDialog>
  )
}
