import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Info,
  KeyRound,
  Loader2,
  PencilLine,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldOff,
  Terminal,
  Trash2,
  UserPlus,
} from 'lucide-react'
import { Pagination, DEFAULT_PAGE_SIZE } from '@/components/ui/Pagination'
import { ResetWaliPasswordDialog } from '@/components/ui/ResetWaliPasswordDialog'
import {
  WaliAccountConfirmDialog,
  type ConfirmAccountAction,
} from '@/components/ui/WaliAccountConfirmDialog'
import { WaliAccountFormDialog } from '@/components/ui/WaliAccountFormDialog'
import { WaliCredentialsDialog } from '@/components/ui/WaliCredentialsDialog'
import { useAuth } from '@/context/AuthContext'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import { formatFullDateTime } from '@/lib/format'
import {
  copyTextSafe,
  createWaliAccount,
  deleteWaliAccount,
  EDGE_FUNCTION_NAME,
  fetchWaliAccounts,
  normalizeClassKey,
  resetWaliPassword,
  setWaliAccountStatus,
  suggestUsernameFromClass,
  updateWaliAccount,
} from '@/lib/waliAccounts'
import { supabaseProjectRef } from '@/lib/supabase'
import type {
  CreateWaliAccountInput,
  ServiceResult,
  UpdateWaliAccountInput,
  WaliAccount,
  WaliAccountCredentials,
} from '@/types/accounts'
import type { SchoolClass } from '@/types/savings'

type AccountFilter = 'Semua' | 'Aktif' | 'Nonaktif' | 'BelumAda'

interface ClassAccountRow {
  key: string
  classId: string
  className: string
  room: string
  schoolClass: SchoolClass | null
  account: WaliAccount | null
  isOrphanAccount: boolean
}

export function WaliAccountsPage() {
  const { isDevPreviewMode } = useAuth()
  const { state } = useSavings()
  const { notify } = useToast()
  const [searchParams] = useSearchParams()

  const backendMode = isDevPreviewMode ? 'dev_preview' : 'supabase'

  const [accounts, setAccounts] = useState<WaliAccount[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [loadErrorCode, setLoadErrorCode] = useState<string | undefined>(undefined)

  const deployCommand = useMemo(() => {
    const ref = supabaseProjectRef || '<project-ref>'
    return [
      'npx supabase login',
      `npx supabase link --project-ref ${ref}`,
      `npx supabase functions deploy ${EDGE_FUNCTION_NAME} --no-verify-jwt`,
    ].join('\n')
  }, [])

  const [search, setSearch] = useState(() => searchParams.get('kelas') ?? '')
  const [statusFilter, setStatusFilter] = useState<AccountFilter>('Semua')
  const [page, setPage] = useState(1)

  const [formState, setFormState] = useState<{
    open: boolean
    mode: 'create' | 'edit'
    initialClassId: string | null
    account: WaliAccount | null
  }>({ open: false, mode: 'create', initialClassId: null, account: null })

  const [resetTarget, setResetTarget] = useState<WaliAccount | null>(null)
  const [credentialsModal, setCredentialsModal] = useState<WaliAccountCredentials | null>(null)
  const [confirmState, setConfirmState] = useState<{
    account: WaliAccount | null
    action: ConfirmAccountAction | null
  }>({ account: null, action: null })

  useEffect(() => {
    const kelasParam = searchParams.get('kelas')
    if (kelasParam) {
      setSearch(kelasParam)
      setPage(1)
    }
  }, [searchParams])

  const loadAccounts = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (opts?.silent) setRefreshing(true)
      else setLoading(true)
      setLoadError('')
      setLoadErrorCode(undefined)

      try {
        const res = await fetchWaliAccounts(backendMode)
        if (!res.ok) {
          setLoadError(res.error)
          setLoadErrorCode(res.code)
          return
        }
        setAccounts(res.data)
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [backendMode],
  )

  useEffect(() => {
    void loadAccounts()
  }, [loadAccounts])

  const allRows = useMemo<ClassAccountRow[]>(() => {
    const accountByClass = new Map<string, WaliAccount>()
    for (const acc of accounts) {
      accountByClass.set(normalizeClassKey(acc.classId), acc)
    }

    const matchedAccountIds = new Set<string>()
    const rows: ClassAccountRow[] = state.classes.map((cls) => {
      const acc = accountByClass.get(normalizeClassKey(cls.id)) ?? null
      if (acc) matchedAccountIds.add(acc.userId)
      return {
        key: `class-${cls.id}`,
        classId: cls.id,
        className: cls.name,
        room: cls.room && cls.room !== '-' ? cls.room : '',
        schoolClass: cls,
        account: acc,
        isOrphanAccount: false,
      }
    })

    // Tetap tampilkan akun wali kelas yang kelasnya tidak lagi ada di master kelas
    for (const acc of accounts) {
      if (matchedAccountIds.has(acc.userId)) continue
      rows.push({
        key: `orphan-${acc.userId}`,
        classId: acc.classId,
        className: acc.classId,
        room: '',
        schoolClass: null,
        account: acc,
        isOrphanAccount: true,
      })
    }

    return rows
  }, [state.classes, accounts])

  const summary = useMemo(() => {
    const totalClasses = state.classes.length
    let activeCount = 0
    let disabledCount = 0
    let missingCount = 0

    for (const row of allRows) {
      if (!row.account) {
        missingCount += 1
      } else if (row.account.status === 'active') {
        activeCount += 1
      } else {
        disabledCount += 1
      }
    }

    return { totalClasses, activeCount, disabledCount, missingCount }
  }, [state.classes.length, allRows])

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return allRows.filter((row) => {
      if (statusFilter === 'Aktif' && row.account?.status !== 'active') return false
      if (statusFilter === 'Nonaktif' && row.account?.status !== 'disabled') return false
      if (statusFilter === 'BelumAda' && row.account !== null) return false

      if (!q) return true
      const teacherName = row.schoolClass?.teacherName?.toLowerCase() ?? ''
      return (
        row.className.toLowerCase().includes(q) ||
        row.classId.toLowerCase().includes(q) ||
        teacherName.includes(q) ||
        (row.account?.username.toLowerCase().includes(q) ?? false) ||
        (row.account?.displayName.toLowerCase().includes(q) ?? false) ||
        (row.account?.email.toLowerCase().includes(q) ?? false)
      )
    })
  }, [allRows, search, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / DEFAULT_PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const visibleRows = filteredRows.slice(
    (safePage - 1) * DEFAULT_PAGE_SIZE,
    safePage * DEFAULT_PAGE_SIZE,
  )

  const handleCreate = async (input: CreateWaliAccountInput): Promise<ServiceResult<unknown>> => {
    const res = await createWaliAccount(input, backendMode)
    if (!res.ok) return res
    setAccounts((prev) =>
      [...prev, res.data.account].sort((a, b) => a.classId.localeCompare(b.classId, 'id')),
    )
    setCredentialsModal(res.data.credentials)
    notify({
      message: 'Akun wali kelas berhasil dibuat',
      description: `${res.data.account.displayName} (${res.data.account.username}) — Kelas ${res.data.account.classId}.`,
      tone: 'success',
    })
    return res
  }

  const handleUpdate = async (input: UpdateWaliAccountInput): Promise<ServiceResult<unknown>> => {
    const res = await updateWaliAccount(input, backendMode)
    if (!res.ok) return res
    setAccounts((prev) =>
      prev
        .map((acc) => (acc.userId === res.data.userId ? res.data : acc))
        .sort((a, b) => a.classId.localeCompare(b.classId, 'id')),
    )
    notify({
      message: 'Akun wali kelas diperbarui',
      description: `${res.data.displayName} (${res.data.username}) — Kelas ${res.data.classId}.`,
      tone: 'success',
    })
    return res
  }

  const handleResetPassword = async (
    userId: string,
    newPassword: string,
  ): Promise<ServiceResult<unknown>> => {
    const res = await resetWaliPassword({ userId, newPassword }, backendMode)
    if (!res.ok) return res
    setAccounts((prev) =>
      prev.map((acc) => (acc.userId === res.data.account.userId ? res.data.account : acc)),
    )
    setCredentialsModal(res.data.credentials)
    notify({
      message: 'Kata sandi wali kelas direset',
      description: `Kata sandi baru untuk ${res.data.account.username} siap disalin dan dikirim.`,
      tone: 'success',
    })
    return res
  }

  const handleConfirmAction = async (
    account: WaliAccount,
    action: ConfirmAccountAction,
  ): Promise<ServiceResult<unknown>> => {
    if (action === 'delete') {
      const res = await deleteWaliAccount(account.userId, backendMode)
      if (!res.ok) return res
      setAccounts((prev) => prev.filter((item) => item.userId !== account.userId))
      notify({
        message: 'Akun wali kelas dihapus',
        description: `Akun ${account.username} (${account.classId}) telah dihapus.`,
        tone: 'info',
      })
      return res
    }

    const nextStatus = action === 'disable' ? 'disabled' : 'active'
    const res = await setWaliAccountStatus(account.userId, nextStatus, backendMode)
    if (!res.ok) return res
    setAccounts((prev) => prev.map((item) => (item.userId === res.data.userId ? res.data : item)))
    notify({
      message: nextStatus === 'active' ? 'Akun wali kelas diaktifkan' : 'Akun wali kelas dinonaktifkan',
      description: `${res.data.displayName} (${res.data.username}) — Kelas ${res.data.classId}.`,
      tone: nextStatus === 'active' ? 'success' : 'info',
    })
    return res
  }

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[1.5rem] font-bold tracking-tight text-slate-900">
            Akun Wali Kelas
          </h1>
          <p className="mt-0.5 text-[0.875rem] text-slate-500 tabular-nums">
            {summary.activeCount} akun aktif dari {summary.totalClasses} kelas (1 kelas = 1 akun login).
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <button
            type="button"
            disabled={loading || refreshing}
            onClick={() => void loadAccounts({ silent: true })}
            className="press-scale inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-sm border border-outline bg-surface-card px-3 text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted disabled:opacity-60 sm:flex-none"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Muat Ulang</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() =>
              setFormState({ open: true, mode: 'create', initialClassId: null, account: null })
            }
            className="press-scale inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-sm bg-primary px-3 text-[0.8125rem] font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60 sm:flex-none"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Tambah Akun</span>
          </button>
        </div>
      </header>

      {isDevPreviewMode && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-md border border-audit-border bg-audit-subtle px-3.5 py-2.5 text-[0.75rem] leading-[1.45] text-on-audit-subtle"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="min-w-0">
            <strong>Mode Pratinjau Lokal:</strong> file <code className="font-mono">.env</code> Supabase belum terhubung.
            Daftar akun disimulasikan di browser tanpa menyimpan kata sandi. Untuk login nyata wali kelas, hubungkan Supabase
            dan deploy Edge Function <code className="font-mono">manage-wali-accounts</code> (lihat{' '}
            <code className="font-mono">supabase/README.md</code>).
          </p>
        </div>
      )}

      {/* Compact KPI Row */}
      <section aria-label="Ringkasan akun wali kelas" className="kpi-grid--compact">
        <article className="kpi-card--compact">
          <div className="kpi-card__header">
            <span className="text-[0.75rem] font-medium text-on-surface-muted">Total Kelas</span>
          </div>
          <p className="kpi-card__value text-on-surface">{summary.totalClasses}</p>
        </article>

        <article className="kpi-card--compact">
          <div className="kpi-card__header">
            <span className="text-[0.75rem] font-medium text-on-surface-muted">Akun Aktif</span>
            <span className="inline-block h-2 w-2 rounded-full bg-deposit" aria-hidden="true" />
          </div>
          <p className="kpi-card__value text-on-deposit-subtle">{summary.activeCount}</p>
        </article>

        <article className="kpi-card--compact">
          <div className="kpi-card__header">
            <span className="text-[0.75rem] font-medium text-on-surface-muted">Akun Nonaktif</span>
            <span className="inline-block h-2 w-2 rounded-full bg-audit" aria-hidden="true" />
          </div>
          <p className="kpi-card__value text-on-audit-subtle">{summary.disabledCount}</p>
        </article>

        <article className="kpi-card--compact">
          <div className="kpi-card__header">
            <span className="text-[0.75rem] font-medium text-on-surface-muted">Belum Ada Akun</span>
          </div>
          <p
            className={`kpi-card__value ${
              summary.missingCount > 0 ? 'text-on-surface' : 'text-on-deposit-subtle'
            }`}
          >
            {summary.missingCount}
          </p>
        </article>
      </section>

      <section className="card-shadow overflow-hidden rounded-[32px] border border-slate-100 bg-white">
        <search className="flex flex-wrap items-center justify-between gap-3 border-b border-outline px-4 py-3">
          <div className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <label className="relative flex h-9 w-full min-w-0 items-center rounded-sm border border-outline bg-surface px-2.5 focus-within:border-primary focus-within:bg-surface-card sm:h-8 sm:w-64">
              <Search className="mr-1.5 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Cari kelas, username, atau nama…"
                className="w-full min-w-0 border-0 bg-transparent p-0 text-base text-on-surface placeholder:text-muted focus:outline-none sm:text-[0.75rem]"
              />
            </label>

            <select
              aria-label="Filter status akun wali kelas"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as AccountFilter)
                setPage(1)
              }}
              className="h-9 w-full min-w-0 rounded-sm border border-outline bg-surface-card px-2.5 text-base font-medium focus:border-primary focus:outline-none sm:h-8 sm:w-auto sm:text-[0.75rem]"
            >
              <option value="Semua">Semua Kelas</option>
              <option value="Aktif">Akun Aktif</option>
              <option value="Nonaktif">Akun Nonaktif</option>
              <option value="BelumAda">Belum Ada Akun</option>
            </select>
          </div>

          <span className="text-[0.75rem] text-on-surface-muted tabular-nums">
            Total {filteredRows.length} baris
          </span>
        </search>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2.5 px-6 py-14 text-on-surface-muted">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            <p role="status" className="text-[0.8125rem] font-medium">
              Memuat daftar akun wali kelas…
            </p>
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center gap-4 px-6 py-10 text-center">
            <div className="flex w-full max-w-xl items-start gap-2.5 rounded-2xl border border-withdrawal-border bg-withdrawal-subtle px-4 py-3.5 text-start text-[0.8125rem] leading-[1.5] text-on-withdrawal-subtle">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>{loadError}</p>
            </div>

            {(loadErrorCode === 'network' || loadErrorCode === 'function_not_found') && (
              <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-slate-50 p-4 text-start">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[0.8125rem] font-bold text-slate-900">
                    <Terminal className="h-4 w-4 shrink-0 text-[#4c0519]" aria-hidden="true" />
                    <span>Langkah Deploy Edge Function</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyTextSafe(deployCommand)
                      notify({
                        message: ok ? 'Perintah deploy disalin' : 'Gagal menyalin perintah',
                        tone: ok ? 'success' : 'error',
                      })
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[0.75rem] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Salin</span>
                  </button>
                </div>
                <p className="mt-1.5 text-[0.75rem] leading-[1.5] text-slate-600">
                  Jalankan perintah berikut dari terminal root proyek untuk men-deploy{' '}
                  <code className="rounded bg-white px-1 py-0.5 font-mono text-slate-800">
                    {EDGE_FUNCTION_NAME}
                  </code>{' '}
                  ke proyek Supabase{' '}
                  {supabaseProjectRef && (
                    <code className="rounded bg-white px-1 py-0.5 font-mono font-semibold text-slate-800">
                      {supabaseProjectRef}
                    </code>
                  )}
                  :
                </p>
                <pre className="mt-2.5 overflow-x-auto rounded-xl border border-slate-200 bg-slate-900 p-3 font-mono text-[0.75rem] leading-[1.6] text-slate-100">
                  {deployCommand}
                </pre>
                <p className="mt-2 text-[0.75rem] text-slate-500">
                  Atau deploy langsung lewat Dashboard Supabase → <strong>Edge Functions</strong> → unggah file{' '}
                  <code className="font-mono text-slate-700">
                    supabase/functions/{EDGE_FUNCTION_NAME}/index.ts
                  </code>{' '}
                  dengan opsi <strong>Verify JWT</strong> dimatikan.
                </p>
              </div>
            )}

            <button
              type="button"
              disabled={refreshing}
              onClick={() => void loadAccounts({ silent: true })}
              className="press-scale inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-[0.8125rem] font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-65"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{refreshing ? 'Memeriksa koneksi…' : 'Coba Muat Ulang'}</span>
            </button>
          </div>
        ) : (
          <div tabIndex={0} role="region" aria-label="Daftar akun wali kelas" className="table-scroll-region">
            {visibleRows.length === 0 ? (
              <p className="px-6 py-12 text-center text-[0.8125rem] text-muted">
                Tidak ada kelas atau akun wali kelas yang sesuai pencarian dan filter.
              </p>
            ) : (
              <table className="responsive-table responsive-table--stackable">
                <thead>
                  <tr className="text-[0.75rem] font-medium text-on-surface-muted">
                    <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 ps-4 text-start font-medium">
                      Kelas
                    </th>
                    <th scope="col" className="px-3.5 py-2.5 text-start font-medium">
                      Akun &amp; Wali Kelas
                    </th>
                    <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-start font-medium">
                      Status
                    </th>
                    <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-start font-medium">
                      Login Terakhir
                    </th>
                    <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 pe-4 text-end font-medium">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="text-[0.8125rem]">
                  {visibleRows.map((row) => {
                    const acc = row.account
                    const suggestedUser = suggestUsernameFromClass(row.className)
                    const masterTeacher =
                      row.schoolClass?.teacherId &&
                      row.schoolClass.teacherName !== 'Belum ditugaskan'
                        ? row.schoolClass.teacherName
                        : null

                    return (
                      <tr key={row.key}>
                        <td
                          data-label="Kelas"
                          data-stack-hide-label="true"
                          className="whitespace-nowrap px-3.5 py-3 ps-4"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="class-badge font-semibold text-on-surface">
                              {row.className}
                            </span>
                            {row.room && (
                              <span className="text-[0.75rem] text-muted">{row.room}</span>
                            )}
                            {row.isOrphanAccount && (
                              <span className="rounded-xs border border-audit-border bg-audit-subtle px-1.5 py-0.5 text-[0.75rem] font-medium text-on-audit-subtle">
                                Di luar master
                              </span>
                            )}
                          </div>
                        </td>

                        <td
                          data-label="Akun"
                          data-stack-span="full"
                          className="min-w-[14rem] px-3.5 py-3"
                        >
                          {acc ? (
                            <div className="flex min-w-0 flex-col gap-0.5">
                              <span className="break-words font-semibold text-on-surface">
                                {acc.displayName}
                              </span>
                              <span className="break-all font-mono text-[0.75rem] text-on-surface-muted">
                                {acc.username}
                              </span>
                            </div>
                          ) : (
                            <div className="flex min-w-0 flex-col gap-0.5">
                              <span className="text-on-surface-muted">
                                {masterTeacher ?? 'Wali belum ditugaskan'}
                              </span>
                              <span className="font-mono text-[0.75rem] text-muted">
                                Saran username: {suggestedUser || '-'}
                              </span>
                            </div>
                          )}
                        </td>

                        <td
                          data-label="Status"
                          data-stack-hide-label="true"
                          data-stack-align="end"
                          className="whitespace-nowrap px-3.5 py-3"
                        >
                          {!acc ? (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-xs border border-outline bg-surface-muted px-2 py-0.5 text-[0.75rem] font-medium leading-[1.2] text-on-surface-muted">
                              <span>Belum Ada Akun</span>
                            </span>
                          ) : acc.status === 'active' ? (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-xs border border-deposit-border bg-deposit-subtle px-2 py-0.5 text-[0.75rem] font-medium leading-[1.2] text-on-deposit-subtle">
                              <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>Aktif</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-xs border border-audit-border bg-audit-subtle px-2 py-0.5 text-[0.75rem] font-medium leading-[1.2] text-on-audit-subtle">
                              <ShieldOff className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>Nonaktif</span>
                            </span>
                          )}
                        </td>

                        <td
                          data-label="Login terakhir"
                          className="whitespace-nowrap px-3.5 py-3 text-[0.75rem] text-on-surface-muted tabular-nums"
                        >
                          {!acc
                            ? '—'
                            : acc.lastSignInAt
                              ? formatFullDateTime(acc.lastSignInAt)
                              : 'Belum pernah masuk'}
                        </td>

                        <td
                          data-label="Aksi"
                          data-stack-hide-label="true"
                          data-stack-span="full"
                          className="whitespace-nowrap px-3.5 py-3 pe-4 text-end"
                        >
                          {!acc ? (
                            <div className="flex items-center justify-start gap-1.5 sm:justify-end">
                              <button
                                type="button"
                                onClick={() =>
                                  setFormState({
                                    open: true,
                                    mode: 'create',
                                    initialClassId: row.classId,
                                    account: null,
                                  })
                                }
                                className="press-scale inline-flex h-8 items-center gap-1.5 rounded-sm bg-primary px-2.5 text-[0.75rem] font-semibold text-on-primary hover:bg-primary-hover"
                              >
                                <UserPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>Buat Akun</span>
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center justify-start gap-1.5 sm:justify-end">
                              <button
                                type="button"
                                onClick={() => setResetTarget(acc)}
                                className="press-scale inline-flex h-8 items-center gap-1 rounded-sm border border-outline bg-surface-card px-2.5 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
                              >
                                <KeyRound className="h-3.5 w-3.5 shrink-0 text-on-surface-muted" aria-hidden="true" />
                                <span>Reset Password</span>
                              </button>

                              <button
                                type="button"
                                aria-label={`Edit akun ${acc.username}`}
                                onClick={() =>
                                  setFormState({
                                    open: true,
                                    mode: 'edit',
                                    initialClassId: acc.classId,
                                    account: acc,
                                  })
                                }
                                className="inline-flex h-8 items-center gap-1 rounded-sm border border-outline bg-surface-card px-2 text-[0.75rem] font-medium text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
                              >
                                <PencilLine className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>Edit</span>
                              </button>

                              <button
                                type="button"
                                aria-label={
                                  acc.status === 'active'
                                    ? `Nonaktifkan akun ${acc.username}`
                                    : `Aktifkan akun ${acc.username}`
                                }
                                onClick={() =>
                                  setConfirmState({
                                    account: acc,
                                    action: acc.status === 'active' ? 'disable' : 'enable',
                                  })
                                }
                                className={`inline-flex h-8 items-center gap-1 rounded-sm border border-outline bg-surface-card px-2 text-[0.75rem] font-medium transition-colors ${
                                  acc.status === 'active'
                                    ? 'text-on-audit-subtle hover:border-audit-border hover:bg-audit-subtle'
                                    : 'text-on-deposit-subtle hover:border-deposit-border hover:bg-deposit-subtle'
                                }`}
                              >
                                {acc.status === 'active' ? (
                                  <>
                                    <ShieldOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    <span>Nonaktifkan</span>
                                  </>
                                ) : (
                                  <>
                                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    <span>Aktifkan</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                aria-label={`Hapus akun ${acc.username}`}
                                onClick={() => setConfirmState({ account: acc, action: 'delete' })}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-outline bg-surface-card text-on-withdrawal-subtle hover:border-withdrawal-border hover:bg-withdrawal-subtle"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {!loading && !loadError && (
          <Pagination
            currentPage={safePage}
            totalItems={filteredRows.length}
            pageSize={DEFAULT_PAGE_SIZE}
            onPageChange={setPage}
            itemLabel="kelas"
          />
        )}
      </section>

      <WaliAccountFormDialog
        open={formState.open}
        mode={formState.mode}
        classes={state.classes}
        accounts={accounts}
        initialClassId={formState.initialClassId}
        account={formState.account}
        onClose={() => setFormState((prev) => ({ ...prev, open: false }))}
        onCreate={handleCreate}
        onUpdate={handleUpdate}
      />

      <ResetWaliPasswordDialog
        account={resetTarget}
        onClose={() => setResetTarget(null)}
        onReset={handleResetPassword}
      />

      <WaliCredentialsDialog
        credentials={credentialsModal}
        onClose={() => setCredentialsModal(null)}
      />

      <WaliAccountConfirmDialog
        account={confirmState.account}
        action={confirmState.action}
        onClose={() => setConfirmState({ account: null, action: null })}
        onConfirm={handleConfirmAction}
      />
    </>
  )
}
