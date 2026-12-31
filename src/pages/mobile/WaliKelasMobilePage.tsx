import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Bell,
  Search,
  CheckCircle2,
  Home,
  PlusCircle,
  History,
  BarChart3,
  PencilLine,
  Calendar,
  Download,
  X,
  Trash2,
  Users,
  Plus,
  BookOpen,
  Loader2,
  LogOut,
  AlertCircle,
  RefreshCw,
} from 'lucide-react'
import { EditTransactionSheet } from '@/components/ui/EditTransactionSheet'
import { DeleteTransactionDialog } from '@/components/ui/DeleteTransactionDialog'
import { StudentFormDialog } from '@/components/ui/StudentFormDialog'
import { DeleteStudentDialog } from '@/components/ui/DeleteStudentDialog'
import { StudentLedgerDialog } from '@/components/ui/StudentLedgerDialog'
import { Pagination, DEFAULT_PAGE_SIZE } from '@/components/ui/Pagination'
import { LogoutConfirmDialog } from '@/components/ui/LogoutConfirmDialog'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { CashStatusBadge, TransactionTypeBadge } from '@/components/ui/StatusBadge'
import { useAuth } from '@/context/AuthContext'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import { exportSingleClassWorkbook } from '@/lib/excelExport'
import {
  getTodayWib,
  formatDateKeyShort,
  formatDateKeyWithDay,
  formatMonthKey,
  formatRupiah,
  formatRupiahInput,
  formatTimeWib,
  getTransactionDateKey,
  parseRupiahInput,
} from '@/lib/format'
import type { Student, Transaction } from '@/types/savings'

type WaliTab = 'beranda' | 'input' | 'riwayat' | 'siswa' | 'rekap'

export function WaliKelasMobilePage() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  const { state, hasSynced, error, refresh, recordBulkDeposits, setActiveTeacherClass } = useSavings()
  const { notify } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()

  const todayWib = getTodayWib()
  const isLockedToClass = profile?.role === 'wali_kelas' && Boolean(profile.classId)
  const effectiveClassId = isLockedToClass ? (profile?.classId as string) : state.activeTeacherClassId
  const fallbackClass = {
    id: effectiveClassId || '',
    name: effectiveClassId || 'Kelas',
    grade: 1,
    teacherId: '',
    teacherName: profile?.displayName ?? 'Wali Kelas',
    teacherShortName: profile?.displayName ?? 'Wali Kelas',
    room: '-',
  }
  const activeClass =
    state.classes.find((c) => c.id.toUpperCase() === effectiveClassId.toUpperCase()) ??
    (isLockedToClass ? fallbackClass : state.classes[0] ?? fallbackClass)
  const actorName = profile?.role === 'wali_kelas' ? profile.displayName : activeClass.teacherShortName
  const hasRealClass = state.classes.some((c) => c.id === activeClass.id)

  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const inputListTopRef = useRef<HTMLDivElement>(null)
  const historyListTopRef = useRef<HTMLDivElement>(null)
  const studentListTopRef = useRef<HTMLDivElement>(null)
  const monthlyListTopRef = useRef<HTMLDivElement>(null)
  const dailyListTopRef = useRef<HTMLDivElement>(null)

  const handleConfirmLogout = async () => {
    setLogoutConfirmOpen(false)
    await signOut()
    notify({
      message: profile ? 'Berhasil keluar dari akun' : 'Menuju halaman login',
      tone: 'info',
    })
    navigate('/login', { replace: true })
  }

  const switchTab = (nextTab: WaliTab) => {
    if (tab === nextTab) return
    setTab(nextTab)
    window.scrollTo(0, 0)
  }

  const [tab, setTab] = useState<WaliTab>('beranda')
  const [search, setSearch] = useState('')
  const [inputPage, setInputPage] = useState(1)
  const [selectedDate, setSelectedDate] = useState<string>(todayWib)
  const [savingBulk, setSavingBulk] = useState(false)
  const [historyMonthFilter, setHistoryMonthFilter] = useState<string>('Semua')
  const [historyDateFilter, setHistoryDateFilter] = useState<string>('')
  const [historySearch, setHistorySearch] = useState<string>('')
  const [historyPage, setHistoryPage] = useState(1)
  const [studentSearch, setStudentSearch] = useState('')
  const [studentPage, setStudentPage] = useState(1)
  const [monthlyPage, setMonthlyPage] = useState(1)
  const [summaryPage, setSummaryPage] = useState(1)

  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [editingTx, setEditingTx] = useState<Transaction | null>(null)
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null)
  const [studentForm, setStudentForm] = useState<{
    open: boolean
    mode: 'create' | 'edit'
    student: Student | null
  }>({ open: false, mode: 'create', student: null })
  const [deletingStudent, setDeletingStudent] = useState<Student | null>(null)
  const [ledgerStudent, setLedgerStudent] = useState<Student | null>(null)
  const [notifOpen, setNotifOpen] = useState(false)
  const [classPickerOpen, setClassPickerOpen] = useState(false)
  const [exportingClass, setExportingClass] = useState(false)

  useEffect(() => {
    document.title = `${activeClass.teacherShortName} — Wali Kelas ${activeClass.name}`
  }, [activeClass.teacherShortName, activeClass.name])

  // Deep-link support: /wali-kelas?edit=tx-1 opens the exact Edit Transaksi Bottom Sheet
  useEffect(() => {
    const editId = searchParams.get('edit')
    if (editId) {
      const found = state.transactions.find((t) => t.id === editId)
      if (found) setEditingTx(found)
    }
  }, [searchParams, state.transactions])

  const classStudents = useMemo(
    () => state.students.filter((s) => s.active && s.classId === activeClass.id),
    [state.students, activeClass.id],
  )

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return classStudents
    return classStudents.filter((s) => s.name.toLowerCase().includes(q) || s.nis.includes(q))
  }, [classStudents, search])

  const totalInputPages = Math.max(1, Math.ceil(filteredStudents.length / DEFAULT_PAGE_SIZE))
  const safeInputPage = Math.min(inputPage, totalInputPages)
  const visibleStudents = filteredStudents.slice(
    (safeInputPage - 1) * DEFAULT_PAGE_SIZE,
    safeInputPage * DEFAULT_PAGE_SIZE,
  )

  const managedStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase()
    if (!q) return classStudents
    return classStudents.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.nis.includes(q) ||
        s.parentName.toLowerCase().includes(q),
    )
  }, [classStudents, studentSearch])

  const totalStudentPages = Math.max(1, Math.ceil(managedStudents.length / DEFAULT_PAGE_SIZE))
  const safeStudentPage = Math.min(studentPage, totalStudentPages)
  const pagedManagedStudents = managedStudents.slice(
    (safeStudentPage - 1) * DEFAULT_PAGE_SIZE,
    safeStudentPage * DEFAULT_PAGE_SIZE,
  )

  const classBalance = useMemo(
    () => classStudents.reduce((sum, s) => sum + s.balance, 0),
    [classStudents],
  )

  const classTransactions = useMemo(
    () => state.transactions.filter((t) => t.classId === activeClass.id),
    [state.transactions, activeClass.id],
  )

  const monthlySummary = useMemo(() => {
    const map = new Map<string, { monthKey: string; totalSetor: number; totalTarik: number; count: number }>()
    for (const tx of classTransactions) {
      const monthKey = getTransactionDateKey(tx).slice(0, 7)
      const current = map.get(monthKey) ?? { monthKey, totalSetor: 0, totalTarik: 0, count: 0 }
      if (tx.type === 'Setor') current.totalSetor += tx.amount
      else current.totalTarik += tx.amount
      current.count += 1
      map.set(monthKey, current)
    }
    return Array.from(map.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey))
  }, [classTransactions])

  const filteredHistoryTransactions = useMemo(() => {
    const q = historySearch.trim().toLowerCase()
    return classTransactions.filter((t) => {
      const txDate = getTransactionDateKey(t)
      if (historyMonthFilter !== 'Semua' && !txDate.startsWith(historyMonthFilter)) return false
      if (historyDateFilter && txDate !== historyDateFilter) return false
      if (
        q &&
        !t.studentName.toLowerCase().includes(q) &&
        !t.studentNis.toLowerCase().includes(q) &&
        !t.receiptNo.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [classTransactions, historyMonthFilter, historyDateFilter, historySearch])

  const historyTotals = useMemo(() => {
    let deposit = 0
    let withdrawal = 0
    for (const tx of filteredHistoryTransactions) {
      if (tx.type === 'Setor') deposit += tx.amount
      else withdrawal += tx.amount
    }
    return { deposit, withdrawal }
  }, [filteredHistoryTransactions])

  const totalHistoryPages = Math.max(1, Math.ceil(filteredHistoryTransactions.length / DEFAULT_PAGE_SIZE))
  const safeHistoryPage = Math.min(historyPage, totalHistoryPages)
  const pagedHistoryTransactions = filteredHistoryTransactions.slice(
    (safeHistoryPage - 1) * DEFAULT_PAGE_SIZE,
    safeHistoryPage * DEFAULT_PAGE_SIZE,
  )

  const dailySummary = useMemo(() => {
    const map = new Map<string, { dateKey: string; totalSetor: number; totalTarik: number; count: number }>()
    for (const tx of classTransactions) {
      const dateKey = getTransactionDateKey(tx)
      const current = map.get(dateKey) ?? { dateKey, totalSetor: 0, totalTarik: 0, count: 0 }
      if (tx.type === 'Setor') current.totalSetor += tx.amount
      else current.totalTarik += tx.amount
      current.count += 1
      map.set(dateKey, current)
    }
    return Array.from(map.values()).sort((a, b) => b.dateKey.localeCompare(a.dateKey))
  }, [classTransactions])

  const totalMonthlyPages = Math.max(1, Math.ceil(monthlySummary.length / DEFAULT_PAGE_SIZE))
  const safeMonthlyPage = Math.min(monthlyPage, totalMonthlyPages)
  const pagedMonthlySummary = monthlySummary.slice(
    (safeMonthlyPage - 1) * DEFAULT_PAGE_SIZE,
    safeMonthlyPage * DEFAULT_PAGE_SIZE,
  )

  const totalSummaryPages = Math.max(1, Math.ceil(dailySummary.length / DEFAULT_PAGE_SIZE))
  const safeSummaryPage = Math.min(summaryPage, totalSummaryPages)
  const pagedDailySummary = dailySummary.slice(
    (safeSummaryPage - 1) * DEFAULT_PAGE_SIZE,
    safeSummaryPage * DEFAULT_PAGE_SIZE,
  )

  const selectedDateTotal = useMemo(
    () =>
      classTransactions
        .filter((t) => getTransactionDateKey(t) === selectedDate && t.type === 'Setor')
        .reduce((sum, t) => sum + t.amount, 0),
    [classTransactions, selectedDate],
  )

  const savedTodayCount = useMemo(
    () => classStudents.filter((s) => s.savedToday).length,
    [classStudents],
  )

  const activeStudentIds = useMemo(() => new Set(classStudents.map((s) => s.id)), [classStudents])

  const draftEntries = useMemo(() => {
    return Object.entries(drafts)
      .filter(([studentId]) => activeStudentIds.has(studentId))
      .map(([studentId, raw]) => ({ studentId, amount: parseRupiahInput(raw) }))
      .filter((entry) => entry.amount > 0)
  }, [drafts, activeStudentIds])

  const draftTotal = useMemo(
    () => draftEntries.reduce((sum, e) => sum + e.amount, 0),
    [draftEntries],
  )

  const classAudits = useMemo(
    () => state.auditLogs.filter((a) => a.className === activeClass.name),
    [state.auditLogs, activeClass.name],
  )

  const handleSaveBulk = async () => {
    if (savingBulk) return
    if (draftEntries.length === 0) {
      notify({
        message: 'Belum ada nominal setoran',
        description: 'Isi minimal satu kolom nominal siswa di atas Rp 0.',
        tone: 'info',
      })
      return
    }

    setSavingBulk(true)
    try {
      const res = await recordBulkDeposits(activeClass.id, draftEntries, actorName, selectedDate)
      if (!res.ok) {
        notify({ message: res.error, tone: 'error' })
        return
      }

      setDrafts({})
      notify({
        message: `Setoran ${res.count} siswa tersimpan`,
        description: `Tanggal ${formatDateKeyShort(res.dateKey)} — Kelas ${activeClass.name}: ${formatRupiah(res.total, { signed: true })}`,
        tone: 'success',
      })
    } finally {
      setSavingBulk(false)
    }
  }

  const handleCloseEdit = () => {
    setEditingTx(null)
    if (searchParams.has('edit')) {
      const next = new URLSearchParams(searchParams)
      next.delete('edit')
      setSearchParams(next, { replace: true })
    }
  }

  const handleExportClass = async () => {
    if (exportingClass) return
    setExportingClass(true)
    try {
      const res = await exportSingleClassWorkbook(activeClass, state)
      notify({
        message: `Rekap Kelas ${activeClass.name} diekspor (Excel)`,
        description: `${res.studentCount} siswa & ${res.txCount} transaksi.`,
        tone: 'success',
      })
    } catch {
      notify({
        message: 'Gagal mengekspor Excel kelas',
        tone: 'error',
      })
    } finally {
      setExportingClass(false)
    }
  }

  const handleSwitchClass = (classId: string) => {
    if (isLockedToClass) return
    setActiveTeacherClass(classId)
    setDrafts({})
    setSearch('')
    setHistorySearch('')
    setHistoryMonthFilter('Semua')
    setHistoryDateFilter('')
    setStudentSearch('')
    setInputPage(1)
    setHistoryPage(1)
    setStudentPage(1)
    setMonthlyPage(1)
    setSummaryPage(1)
    setClassPickerOpen(false)
  }

  const showQuickList = tab === 'beranda' || tab === 'input'

  return (
    <div className="min-h-dvh w-full bg-[#F9F9FB] sm:py-6">
      <div className="card-shadow mx-auto flex min-h-dvh w-full max-w-md flex-col justify-between bg-[#F9F9FB] sm:min-h-[52rem] sm:overflow-hidden sm:rounded-[32px] sm:border sm:border-slate-100">
        {/* TOP HEADER */}
        <header
          className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-slate-100 bg-white/95 backdrop-blur-sm px-4 py-3.5"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#4c0519] text-white shadow-md shadow-rose-900/15">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <rect x="2" y="3.5" width="12" height="9" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
                <path d="M2 6.5H14" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="11.25" cy="9.5" r="1" fill="currentColor" />
              </svg>
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[0.875rem] font-bold tracking-tight text-slate-900">
                Halo, {activeClass.teacherShortName}
              </h1>
              {isLockedToClass ? (
                <span className="inline-block whitespace-nowrap text-[0.6875rem] font-semibold text-rose-700">
                  Wali Kelas {activeClass.name}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setClassPickerOpen(true)}
                  aria-label={`Ganti kelas, saat ini Wali Kelas ${activeClass.name}`}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-rose-50 px-2 py-0.5 text-[0.6875rem] font-bold text-[#4c0519] transition-colors hover:bg-rose-100"
                >
                  Kelas {activeClass.name}
                </button>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label={`Notifikasi, ${classAudits.length} log aktivitas`}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-100 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {classAudits.length > 0 && (
                <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setLogoutConfirmOpen(true)}
              aria-label="Keluar dari akun"
              title="Keluar"
              className="press-scale inline-flex h-9 w-9 items-center justify-center rounded-full bg-rose-50 text-rose-600 transition-colors hover:bg-rose-100"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* MAIN CONTENT */}
        <main className="flex flex-1 flex-col gap-4 px-4 py-4">
          {error && (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-md border border-withdrawal-border bg-withdrawal-subtle px-3.5 py-2.5 text-[0.75rem] text-on-withdrawal-subtle"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>{error}</p>
              </div>
              <button
                type="button"
                onClick={() => void refresh()}
                className="inline-flex h-8 w-fit items-center gap-1.5 rounded-sm border border-withdrawal-border bg-surface-card px-2.5 font-medium text-on-surface"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Coba Lagi</span>
              </button>
            </div>
          )}

          <div key={tab} className="tab-enter flex flex-1 flex-col gap-4">
          {hasSynced && !hasRealClass ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 card-shadow rounded-[24px] border border-slate-100 bg-white px-6 py-16 text-center">
              <Users className="h-7 w-7 text-muted" aria-hidden="true" />
              <p className="text-[0.875rem] font-semibold text-on-surface">
                Data kelas belum tersedia
              </p>
              <p className="text-[0.75rem] text-on-surface-muted">
                Pastikan master kelas sudah diimpor ke Supabase dan sesuai dengan akun Anda.
              </p>
            </div>
          ) : (
            <>
          {tab === 'beranda' && (
            <section
              aria-label={`Ringkasan Saldo Kelas ${activeClass.name}`}
              className="brand-gradient relative flex flex-col gap-4 overflow-hidden rounded-[28px] p-5 text-white shadow-xl shadow-rose-950/15"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-10 -right-10 h-36 w-36 rounded-full bg-rose-400/20 blur-2xl"
              />
              <div className="relative z-10 flex items-start justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-[0.6875rem] font-bold uppercase tracking-widest text-rose-200/80">
                    Total Saldo Kelas {activeClass.name}
                  </span>
                  <p className="text-[1.75rem] font-bold leading-[1.15] tracking-tight text-white tabular-nums">
                    {formatRupiah(classBalance)}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[0.6875rem] font-semibold text-white tabular-nums backdrop-blur-sm">
                  {formatDateKeyShort(selectedDate)}
                </span>
              </div>

              <div className="relative z-10 grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-0.5 rounded-2xl border border-white/10 bg-white/10 p-3 backdrop-blur-sm">
                  <span className="text-[0.6875rem] font-medium text-rose-100/80">
                    {selectedDate === todayWib ? 'Setoran Hari Ini' : `Setoran ${formatDateKeyShort(selectedDate)}`}
                  </span>
                  <span className="text-[0.9375rem] font-bold text-emerald-200 tabular-nums">
                    {formatRupiah(selectedDateTotal, { signed: true })}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5 rounded-2xl border border-white/10 bg-white/10 p-3 backdrop-blur-sm">
                  <span className="text-[0.6875rem] font-medium text-rose-100/80">Siswa Menabung</span>
                  <span className="text-[0.9375rem] font-bold text-white tabular-nums">
                    {savedTodayCount} / {classStudents.length}
                  </span>
                </div>
              </div>
            </section>
          )}

          {showQuickList && (
            <section aria-label="Input Setoran Tabungan" className="flex flex-col gap-2.5">
              <div ref={inputListTopRef} className="flex scroll-mt-20 items-center justify-between gap-2">
                <h2 className="text-[0.875rem] font-semibold text-on-surface">
                  {selectedDate === todayWib ? 'Input Cepat Hari Ini' : 'Input Setoran per Tanggal'}
                </h2>
                <span className="text-[0.75rem] text-muted tabular-nums">{classStudents.length} Siswa</span>
              </div>

              {/* Saving Date Picker */}
              <div className="flex flex-col gap-1.5 card-shadow rounded-[24px] border border-slate-100 bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="wali-saving-date"
                    className="inline-flex items-center gap-1.5 text-[0.75rem] font-medium text-on-surface"
                  >
                    <Calendar className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                    Tanggal Menabung
                  </label>
                  {selectedDate !== todayWib && (
                    <button
                      type="button"
                      onClick={() => setSelectedDate(todayWib)}
                      className="text-[0.75rem] font-medium text-on-surface underline"
                    >
                      Ke hari ini
                    </button>
                  )}
                </div>
                <input
                  id="wali-saving-date"
                  type="date"
                  value={selectedDate}
                  max={todayWib}
                  onChange={(e) => {
                    if (e.target.value) setSelectedDate(e.target.value)
                  }}
                  className="h-9 w-full rounded-sm border border-outline bg-surface px-2.5 text-base font-medium text-on-surface tabular-nums focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
                />
                <p
                  className={`text-[0.75rem] ${
                    selectedDate === todayWib ? 'text-muted' : 'font-medium text-on-audit-subtle'
                  }`}
                >
                  {selectedDate === todayWib
                    ? `Tercatat untuk hari ini (${formatDateKeyWithDay(selectedDate)})`
                    : `Input susulan / tanggal lain: ${formatDateKeyWithDay(selectedDate)}`}
                </p>
              </div>

              <label className="flex w-full items-center rounded-sm border border-outline bg-surface-card px-3 py-2 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary">
                <Search className="mr-2 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setInputPage(1)
                  }}
                  placeholder="Cari nama siswa atau NIS…"
                  aria-label="Cari nama siswa atau NIS"
                  className="w-full border-0 bg-transparent p-0 text-base text-on-surface placeholder:text-muted focus:outline-none sm:text-[0.8125rem]"
                />
              </label>

              <div className="flex items-center justify-between gap-2 text-[0.75rem]">
                <span className="text-on-surface-muted">
                  Total draf:{' '}
                  <strong className="font-semibold text-on-deposit-subtle tabular-nums">
                    {formatRupiah(draftTotal)}
                  </strong>
                  {draftEntries.length > 0 && (
                    <span className="text-muted"> ({draftEntries.length} siswa)</span>
                  )}
                </span>
                {draftEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDrafts({})}
                    className="font-medium text-on-surface-muted underline hover:text-on-surface"
                  >
                    Kosongkan
                  </button>
                )}
              </div>

              {/* Inset Grouped List (Paginated 10/page) */}
              <div className="card-shadow overflow-hidden rounded-[24px] border border-slate-100 bg-white">
                {visibleStudents.length === 0 ? (
                  <p className="px-4 py-8 text-center text-[0.8125rem] text-muted">
                    Siswa tidak ditemukan.
                  </p>
                ) : (
                  <div className="divide-y divide-outline">
                    {visibleStudents.map((student) => {
                      const value = drafts[student.id] ?? ''
                      const numeric = parseRupiahInput(value)
                      const hasValue = numeric > 0
                      return (
                        <div
                          key={student.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                        >
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <button
                              type="button"
                              onClick={() => setLedgerStudent(student)}
                              className="flex flex-wrap items-baseline gap-1.5 text-start"
                            >
                              <span className="truncate text-[0.8125rem] font-medium text-on-surface underline-offset-2 hover:underline">
                                {student.name}
                              </span>
                              <span className="font-mono text-[0.75rem] text-muted tabular-nums">
                                {student.nis}
                              </span>
                            </button>
                            <span className="text-[0.75rem] text-muted tabular-nums">
                              Saldo: {formatRupiah(student.balance)}
                            </span>
                          </div>

                          <label
                            className={`flex w-[7.25rem] shrink-0 items-center rounded-sm border px-2.5 py-1.5 transition-colors focus-within:border-primary focus-within:bg-surface-card focus-within:ring-1 focus-within:ring-primary ${
                              hasValue ? 'border-deposit-border bg-deposit-subtle/40' : 'border-outline bg-surface'
                            }`}
                          >
                            <span className="mr-1 text-[0.75rem] text-muted">Rp</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              placeholder="0"
                              value={value}
                              aria-label={`Nominal setoran ${student.name}`}
                              onChange={(e) => {
                                const formatted = formatRupiahInput(e.target.value)
                                setDrafts((prev) => ({
                                  ...prev,
                                  [student.id]: formatted,
                                }))
                              }}
                              className={`w-full border-0 bg-transparent p-0 text-right text-base tabular-nums placeholder:text-muted focus:outline-none sm:text-[0.8125rem] ${
                                hasValue ? 'font-semibold text-on-deposit-subtle' : 'text-muted'
                              }`}
                            />
                          </label>
                        </div>
                      )
                    })}
                  </div>
                )}

                <Pagination
                  currentPage={safeInputPage}
                  totalItems={filteredStudents.length}
                  pageSize={DEFAULT_PAGE_SIZE}
                  onPageChange={(nextPage) => {
                    setInputPage(nextPage)
                    inputListTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }}
                  itemLabel="siswa"
                  compact
                />
              </div>
            </section>
          )}

          {tab === 'riwayat' && (
            <section aria-label="Riwayat transaksi kelas" className="flex flex-col gap-2.5">
              <div ref={historyListTopRef} className="flex scroll-mt-20 items-center justify-between gap-2">
                <h2 className="text-[0.875rem] font-semibold text-on-surface">
                  Riwayat Kelas {activeClass.name}
                </h2>
                <span className="text-[0.75rem] text-muted tabular-nums">
                  {filteredHistoryTransactions.length} transaksi
                </span>
              </div>

              <label className="flex items-center rounded-sm border border-outline bg-surface-card px-2.5 py-2 focus-within:border-primary">
                <Search className="mr-2 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={historySearch}
                  onChange={(e) => {
                    setHistorySearch(e.target.value)
                    setHistoryPage(1)
                  }}
                  placeholder="Cari nama siswa, NIS, atau struk…"
                  aria-label="Cari riwayat transaksi"
                  className="w-full border-0 bg-transparent p-0 text-base text-on-surface placeholder:text-muted focus:outline-none sm:text-[0.75rem]"
                />
              </label>

              {/* Month & Date Filter on History */}
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Filter riwayat berdasarkan bulan"
                  value={historyMonthFilter}
                  onChange={(e) => {
                    const nextMonth = e.target.value
                    setHistoryMonthFilter(nextMonth)
                    if (nextMonth !== 'Semua' && historyDateFilter && !historyDateFilter.startsWith(nextMonth)) {
                      setHistoryDateFilter('')
                    }
                    setHistoryPage(1)
                  }}
                  className="h-9 rounded-sm border border-outline bg-surface-card px-2.5 text-[0.75rem] font-medium text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="Semua">Semua Bulan</option>
                  {monthlySummary.map((m) => (
                    <option key={m.monthKey} value={m.monthKey}>
                      {formatMonthKey(m.monthKey, { annotateOpening: true })}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  aria-label="Filter riwayat berdasarkan tanggal menabung"
                  value={historyDateFilter}
                  onChange={(e) => {
                    const nextDate = e.target.value
                    setHistoryDateFilter(nextDate)
                    if (nextDate && historyMonthFilter !== 'Semua' && !nextDate.startsWith(historyMonthFilter)) {
                      setHistoryMonthFilter(nextDate.slice(0, 7))
                    }
                    setHistoryPage(1)
                  }}
                  className="h-9 rounded-sm border border-outline bg-surface-card px-2 text-[0.75rem] font-medium text-on-surface tabular-nums focus:border-primary focus:outline-none"
                />
              </div>

              {(historyMonthFilter !== 'Semua' || historyDateFilter || historySearch || historyTotals.deposit > 0 || historyTotals.withdrawal > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[0.75rem] tabular-nums">
                  <div className="flex flex-wrap items-center gap-2 font-semibold">
                    {historyTotals.deposit > 0 && (
                      <span className="text-on-deposit-subtle">
                        {formatRupiah(historyTotals.deposit, { signed: true })}
                      </span>
                    )}
                    {historyTotals.withdrawal > 0 && (
                      <span className="text-on-withdrawal-subtle">
                        {formatRupiah(-historyTotals.withdrawal, { signed: true })}
                      </span>
                    )}
                  </div>
                  {(historyMonthFilter !== 'Semua' || historyDateFilter || historySearch) && (
                    <button
                      type="button"
                      onClick={() => {
                        setHistoryMonthFilter('Semua')
                        setHistoryDateFilter('')
                        setHistorySearch('')
                        setHistoryPage(1)
                      }}
                      className="rounded-sm border border-outline bg-surface-card px-2.5 py-1 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
                    >
                      Reset
                    </button>
                  )}
                </div>
              )}

              <p className="text-[0.75rem] text-on-surface-muted">
                Ketuk <strong>Edit</strong> atau <strong>Hapus</strong> untuk koreksi. Setiap perubahan tercatat di Log Aktivitas TU.
              </p>

              <div className="overflow-hidden card-shadow rounded-[24px] border border-slate-100 bg-white">
                {pagedHistoryTransactions.length === 0 ? (
                  <p className="px-4 py-8 text-center text-[0.8125rem] text-muted">
                    {historyDateFilter || historySearch
                      ? 'Tidak ada transaksi yang sesuai filter.'
                      : 'Belum ada transaksi pada kelas ini.'}
                  </p>
                ) : (
                  <div className="divide-y divide-outline">
                    {pagedHistoryTransactions.map((tx) => {
                      const txDate = getTransactionDateKey(tx)
                      return (
                        <div key={tx.id} className="flex flex-col gap-2 px-3.5 py-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => {
                                  const found = state.students.find((s) => s.id === tx.studentId)
                                  if (found) setLedgerStudent(found)
                                }}
                                className="block max-w-full truncate text-start text-[0.8125rem] font-semibold text-on-surface hover:underline"
                              >
                                {tx.studentName}
                              </button>
                              <p className="text-[0.75rem] text-muted tabular-nums">
                                <span className={tx.isToday ? 'text-on-surface-muted' : 'font-semibold text-on-audit-subtle'}>
                                  {formatDateKeyShort(txDate)}
                                </span>
                                {' | '}
                                {formatTimeWib(tx.createdAt)} | NIS <span className="font-mono">{tx.studentNis}</span>
                              </p>
                            </div>
                            <span
                              className={`shrink-0 text-[0.8125rem] font-bold tabular-nums ${
                                tx.type === 'Setor' ? 'text-on-deposit-subtle' : 'text-on-withdrawal-subtle'
                              }`}
                            >
                              {formatRupiah(tx.type === 'Setor' ? tx.amount : -tx.amount, { signed: true })}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <TransactionTypeBadge type={tx.type} edited={tx.edited} />
                              <CashStatusBadge status={tx.status} />
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setEditingTx(tx)}
                                className="press-scale inline-flex items-center gap-1 rounded-sm border border-outline bg-surface-card px-2 py-1 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
                              >
                                <PencilLine className="h-3 w-3" aria-hidden="true" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingTx(tx)}
                                aria-label={`Hapus transaksi ${tx.studentName}`}
                                className="press-scale inline-flex items-center gap-1 rounded-sm border border-outline bg-surface-card px-2 py-1 text-[0.75rem] font-medium text-on-withdrawal-subtle hover:bg-withdrawal-subtle"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                                Hapus
                              </button>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}

                <Pagination
                  currentPage={safeHistoryPage}
                  totalItems={filteredHistoryTransactions.length}
                  pageSize={DEFAULT_PAGE_SIZE}
                  onPageChange={(nextPage) => {
                    setHistoryPage(nextPage)
                    historyListTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }}
                  itemLabel="transaksi"
                  compact
                />
              </div>
            </section>
          )}

          {tab === 'siswa' && (
            <section aria-label={`Data Siswa Kelas ${activeClass.name}`} className="flex flex-col gap-2.5">
              <div ref={studentListTopRef} className="flex scroll-mt-20 items-center justify-between gap-2">
                <div>
                  <h2 className="text-[0.875rem] font-semibold text-on-surface">
                    Siswa Kelas {activeClass.name}
                  </h2>
                  <p className="text-[0.75rem] text-muted tabular-nums">
                    {classStudents.length} siswa aktif
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStudentForm({ open: true, mode: 'create', student: null })}
                  className="press-scale inline-flex h-8 items-center gap-1 rounded-sm bg-primary px-2.5 text-[0.75rem] font-semibold text-on-primary hover:bg-primary-hover"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Tambah Siswa
                </button>
              </div>

              <label className="flex items-center rounded-sm border border-outline bg-surface-card px-3 py-2 focus-within:border-primary">
                <Search className="mr-2 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={studentSearch}
                  onChange={(e) => {
                    setStudentSearch(e.target.value)
                    setStudentPage(1)
                  }}
                  placeholder="Cari nama, NIS, atau orang tua…"
                  aria-label="Cari siswa kelas"
                  className="w-full border-0 bg-transparent p-0 text-base text-on-surface placeholder:text-muted focus:outline-none sm:text-[0.8125rem]"
                />
              </label>

              <div className="overflow-hidden card-shadow rounded-[24px] border border-slate-100 bg-white">
                {pagedManagedStudents.length === 0 ? (
                  <p className="px-4 py-8 text-center text-[0.8125rem] text-muted">
                    Tidak ada siswa yang sesuai pencarian.
                  </p>
                ) : (
                  <div className="divide-y divide-outline">
                    {pagedManagedStudents.map((student) => (
                      <div key={student.id} className="flex flex-col gap-2 px-3.5 py-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[0.8125rem] font-semibold text-on-surface">
                              {student.name}
                            </p>
                            <p className="text-[0.75rem] text-muted tabular-nums">
                              NIS <span className="font-mono">{student.nis}</span> | {student.parentName}
                            </p>
                          </div>
                          <span className="shrink-0 text-[0.8125rem] font-bold text-on-surface tabular-nums">
                            {formatRupiah(student.balance)}
                          </span>
                        </div>

                        <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setLedgerStudent(student)}
                              className="inline-flex items-center gap-1 rounded-sm border border-outline bg-surface-card px-2 py-1 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
                            >
                              <BookOpen className="h-3 w-3" aria-hidden="true" />
                              Riwayat
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSearch(student.nis)
                                setInputPage(1)
                                switchTab('input')
                              }}
                              className="rounded-sm border border-outline bg-surface-card px-2 py-1 text-[0.75rem] font-medium text-on-deposit-subtle hover:bg-deposit-subtle"
                            >
                              + Setor
                            </button>
                          <button
                            type="button"
                            onClick={() => setStudentForm({ open: true, mode: 'edit', student })}
                            aria-label={`Edit siswa ${student.name}`}
                            className="inline-flex items-center gap-1 rounded-sm border border-outline bg-surface-card px-2 py-1 text-[0.75rem] font-medium text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
                          >
                            <PencilLine className="h-3 w-3" aria-hidden="true" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingStudent(student)}
                            aria-label={`Hapus siswa ${student.name}`}
                            className="inline-flex items-center gap-1 rounded-sm border border-outline bg-surface-card px-2 py-1 text-[0.75rem] font-medium text-on-withdrawal-subtle hover:bg-withdrawal-subtle"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            Hapus
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <Pagination
                  currentPage={safeStudentPage}
                  totalItems={managedStudents.length}
                  pageSize={DEFAULT_PAGE_SIZE}
                  onPageChange={(nextPage) => {
                    setStudentPage(nextPage)
                    studentListTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }}
                  itemLabel="siswa"
                  compact
                />
              </div>
            </section>
          )}

          {tab === 'rekap' && (
            <section aria-label="Rekap tabungan kelas" className="flex flex-col gap-3">
              <div className="card-shadow rounded-[24px] border border-slate-100 bg-white p-4">
                <p className="text-[0.75rem] text-on-surface-muted">Partisipasi Menabung Hari Ini</p>
                <p className="mt-1 text-[1.25rem] font-bold text-on-surface tabular-nums">
                  {Math.round((savedTodayCount / Math.max(1, classStudents.length)) * 100)}% siswa
                </p>
                <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full rounded-full bg-deposit"
                    style={{
                      width: `${Math.min(100, Math.round((savedTodayCount / Math.max(1, classStudents.length)) * 100))}%`,
                    }}
                  />
                </div>
                <p className="mt-2 text-[0.75rem] text-muted tabular-nums">
                  {savedTodayCount} dari {classStudents.length} siswa sudah setor hari ini.
                </p>
              </div>

              {/* Rekap per Bulan */}
              <div ref={monthlyListTopRef} className="scroll-mt-20 overflow-hidden card-shadow rounded-[24px] border border-slate-100 bg-white">
                <header className="border-b border-outline px-3.5 py-2.5">
                  <h2 className="text-[0.8125rem] font-semibold text-on-surface">Ringkasan per Bulan</h2>
                </header>
                {pagedMonthlySummary.length === 0 ? (
                  <p className="px-3.5 py-4 text-center text-[0.75rem] text-muted">
                    Belum ada catatan tabungan.
                  </p>
                ) : (
                  <div className="divide-y divide-outline">
                    {pagedMonthlySummary.map((m) => (
                      <button
                        key={m.monthKey}
                        type="button"
                        onClick={() => {
                          setHistoryMonthFilter(m.monthKey)
                          setHistoryDateFilter('')
                          setHistoryPage(1)
                          switchTab('riwayat')
                        }}
                        className="flex w-full items-center justify-between px-3.5 py-2.5 text-start transition-colors hover:bg-surface"
                      >
                        <div className="min-w-0">
                          <p className="text-[0.8125rem] font-medium text-on-surface">
                            {formatMonthKey(m.monthKey, { annotateOpening: true })}
                          </p>
                          <p className="text-[0.75rem] text-muted tabular-nums">
                            {m.count} transaksi
                          </p>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          {m.totalSetor > 0 && (
                            <p className="text-[0.8125rem] font-semibold text-on-deposit-subtle">
                              {formatRupiah(m.totalSetor, { signed: true })}
                            </p>
                          )}
                          {m.totalTarik > 0 && (
                            <p className="text-[0.75rem] font-medium text-on-withdrawal-subtle">
                              {formatRupiah(-m.totalTarik, { signed: true })}
                            </p>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                <Pagination
                  currentPage={safeMonthlyPage}
                  totalItems={monthlySummary.length}
                  pageSize={DEFAULT_PAGE_SIZE}
                  onPageChange={(nextPage) => {
                    setMonthlyPage(nextPage)
                    monthlyListTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }}
                  itemLabel="bulan"
                  compact
                />
              </div>

              {/* Rekap per Tanggal Menabung */}
              <div ref={dailyListTopRef} className="scroll-mt-20 overflow-hidden card-shadow rounded-[24px] border border-slate-100 bg-white">
                <header className="border-b border-outline px-3.5 py-2.5">
                  <h2 className="text-[0.8125rem] font-semibold text-on-surface">Ringkasan per Tanggal</h2>
                </header>
                {pagedDailySummary.length === 0 ? (
                  <p className="px-3.5 py-4 text-center text-[0.75rem] text-muted">
                    Belum ada catatan setoran.
                  </p>
                ) : (
                  <div className="divide-y divide-outline">
                    {pagedDailySummary.map((d) => (
                      <button
                        key={d.dateKey}
                        type="button"
                        onClick={() => {
                          setHistoryMonthFilter(d.dateKey.slice(0, 7))
                          setHistoryDateFilter(d.dateKey)
                          setHistoryPage(1)
                          switchTab('riwayat')
                        }}
                        className="flex w-full items-center justify-between px-3.5 py-2.5 text-start transition-colors hover:bg-surface"
                      >
                        <div className="min-w-0">
                          <p className="text-[0.8125rem] font-medium text-on-surface">
                            {formatDateKeyWithDay(d.dateKey)}
                          </p>
                          <p className="text-[0.75rem] text-muted tabular-nums">
                            {d.count} transaksi
                          </p>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          {d.totalSetor > 0 && (
                            <p className="text-[0.8125rem] font-semibold text-on-deposit-subtle">
                              {formatRupiah(d.totalSetor, { signed: true })}
                            </p>
                          )}
                          {d.totalTarik > 0 && (
                            <p className="text-[0.75rem] font-medium text-on-withdrawal-subtle">
                              {formatRupiah(-d.totalTarik, { signed: true })}
                            </p>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                <Pagination
                  currentPage={safeSummaryPage}
                  totalItems={dailySummary.length}
                  pageSize={DEFAULT_PAGE_SIZE}
                  onPageChange={(nextPage) => {
                    setSummaryPage(nextPage)
                    dailyListTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }}
                  itemLabel="tanggal"
                  compact
                />
              </div>

              <div className="overflow-hidden card-shadow rounded-[24px] border border-slate-100 bg-white">
                <header className="flex items-center justify-between border-b border-outline px-3.5 py-2.5">
                  <h2 className="text-[0.8125rem] font-semibold text-on-surface">Saldo Tertinggi</h2>
                  <button
                    type="button"
                    disabled={exportingClass}
                    onClick={handleExportClass}
                    className="inline-flex items-center gap-1 text-[0.75rem] font-medium text-on-surface-muted hover:text-on-surface disabled:cursor-wait disabled:opacity-65"
                  >
                    {exportingClass ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {exportingClass ? 'Excel…' : 'Excel'}
                  </button>
                </header>
                <div className="divide-y divide-outline">
                  {[...classStudents]
                    .sort((a, b) => b.balance - a.balance)
                    .slice(0, 5)
                    .map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setLedgerStudent(s)}
                        className="flex w-full items-center justify-between px-3.5 py-2.5 text-start transition-colors hover:bg-surface"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[0.8125rem] font-medium text-on-surface">{s.name}</p>
                          <p className="font-mono text-[0.75rem] text-muted">{s.nis}</p>
                        </div>
                        <span className="shrink-0 text-[0.8125rem] font-semibold text-on-surface tabular-nums">
                          {formatRupiah(s.balance)}
                        </span>
                      </button>
                    ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setLogoutConfirmOpen(true)}
                className="press-scale inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-rose-50 px-4 text-[0.8125rem] font-bold text-rose-600 transition-colors hover:bg-rose-100"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Keluar dari Akun</span>
              </button>
            </section>
          )}
            </>
          )}
          </div>
        </main>

        {/* STICKY CTA + BOTTOM NAVIGATION BAR */}
        <div className="sticky bottom-0 z-20 flex flex-col">
          {showQuickList && hasRealClass && (
            <div className="border-t border-slate-100 bg-[#F9F9FB]/95 px-4 pt-2.5 pb-2.5 backdrop-blur-sm">
              <button
                type="button"
                disabled={savingBulk}
                onClick={() => void handleSaveBulk()}
                className="press-scale inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#4c0519] px-4 text-[0.8125rem] font-bold text-white shadow-lg shadow-rose-900/20 hover:bg-[#3d0414] disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span className="tabular-nums">
                  {savingBulk
                    ? 'Menyimpan Setoran…'
                    : `Simpan Setoran ${formatDateKeyShort(selectedDate)} (${draftEntries.length} Siswa)`}
                </span>
              </button>
            </div>
          )}

          <nav
            aria-label="Navigasi Utama Wali Kelas"
            className="grid grid-cols-5 border-t border-slate-100 bg-white px-2 pt-2 pb-[max(0.625rem,env(safe-area-inset-bottom))]"
          >
            {(
              [
                { id: 'beranda', label: 'Beranda', icon: Home },
                { id: 'input', label: 'Input', icon: PlusCircle },
                { id: 'riwayat', label: 'Riwayat', icon: History },
                { id: 'siswa', label: 'Siswa', icon: Users },
                { id: 'rekap', label: 'Rekap', icon: BarChart3 },
              ] as const
            ).map((item) => {
              const Icon = item.icon
              const active = tab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => switchTab(item.id)}
                  className={`flex min-h-[2.875rem] flex-col items-center justify-center gap-1 rounded-xl transition-colors ${
                    active ? 'font-bold text-[#4c0519]' : 'font-semibold text-slate-400 hover:text-slate-700'
                  }`}
                >
                  <span
                    className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                      active ? 'bg-rose-50 text-[#4c0519]' : 'bg-transparent'
                    }`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
                  </span>
                  <span className="text-[0.6875rem] leading-[1.1]">{item.label}</span>
                </button>
              )
            })}
          </nav>
        </div>
      </div>

      {/* Edit Transaksi Bottom Sheet */}
      <EditTransactionSheet
        transaction={editingTx}
        variant="sheet"
        actorName={actorName}
        actorRole="Wali Kelas"
        onClose={handleCloseEdit}
      />

      {/* Delete Transaksi Dialog */}
      <DeleteTransactionDialog
        transaction={deletingTx}
        actorName={actorName}
        actorRole="Wali Kelas"
        onClose={() => setDeletingTx(null)}
      />

      {/* Add / Edit Student Dialog (locked to Wali Kelas's class) */}
      <StudentFormDialog
        open={studentForm.open}
        mode={studentForm.mode}
        student={studentForm.student}
        defaultClassId={activeClass.id}
        lockClass
        actorName={actorName}
        actorRole="Wali Kelas"
        onClose={() => setStudentForm((prev) => ({ ...prev, open: false }))}
      />

      {/* Delete / Archive Student Dialog */}
      <DeleteStudentDialog
        student={deletingStudent}
        onClose={() => setDeletingStudent(null)}
      />

      {/* Per-Student Buku Tabungan Dialog */}
      <StudentLedgerDialog
        student={ledgerStudent}
        compact
        onClose={() => setLedgerStudent(null)}
      />

      {/* Notifications Dialog */}
      <NativeDialog open={notifOpen} onClose={() => setNotifOpen(false)} labelledBy="wali-notif-title">
        <div className="rounded-lg border border-outline bg-surface-card p-4 text-on-surface shadow-[var(--shadow-overlay)]">
          <header className="mb-3 flex items-center justify-between">
            <h1 id="wali-notif-title" className="text-[0.9375rem] font-semibold">
              Aktivitas &amp; Notifikasi Kelas {activeClass.name}
            </h1>
            <button
              type="button"
              onClick={() => setNotifOpen(false)}
              aria-label="Tutup notifikasi"
              className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-outline text-on-surface-muted hover:bg-surface-muted"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>
          {classAudits.length === 0 ? (
            <p className="py-4 text-center text-[0.8125rem] text-muted">
              Belum ada notifikasi koreksi untuk kelas ini.
            </p>
          ) : (
            <div className="max-h-80 divide-y divide-outline overflow-y-auto">
              {classAudits.map((log) => (
                <div key={log.id} className="py-2.5 text-[0.75rem]">
                  <p className="font-semibold text-on-surface">{log.studentName}</p>
                  <p className="tabular-nums text-on-surface-muted">
                    {log.action === 'delete' ? (
                      <>
                        <span className="mr-1 rounded-xs bg-withdrawal-subtle px-1 py-0.5 text-on-withdrawal-subtle">
                          Dihapus
                        </span>
                        <span className="line-through">{formatRupiah(log.previousAmount)}</span>
                      </>
                    ) : (
                      <>
                        {formatRupiah(log.previousAmount)} → {formatRupiah(log.newAmount)}
                      </>
                    )}
                  </p>
                  <p className="text-muted">Alasan: {log.reason}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </NativeDialog>

      {/* Class Switcher Dialog (hanya untuk Admin / pratinjau dev, dikunci bagi Wali Kelas) */}
      {!isLockedToClass && (
      <NativeDialog open={classPickerOpen} onClose={() => setClassPickerOpen(false)} labelledBy="wali-class-title">
        <div className="rounded-lg border border-outline bg-surface-card p-4 text-on-surface shadow-[var(--shadow-overlay)]">
          <header className="mb-3 flex items-center justify-between">
            <h1 id="wali-class-title" className="text-[0.9375rem] font-semibold">
              Pilih Kelas Wali
            </h1>
            <button
              type="button"
              onClick={() => setClassPickerOpen(false)}
              aria-label="Tutup pemilih kelas"
              className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-outline text-on-surface-muted hover:bg-surface-muted"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>
          <div className="grid grid-cols-2 gap-2">
            {state.classes.map((c) => {
              const selected = c.id === activeClass.id
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSwitchClass(c.id)}
                  className={`min-w-0 rounded-sm border px-2.5 py-2.5 text-center transition-colors ${
                    selected
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-outline bg-surface-card text-on-surface hover:bg-surface-muted'
                  }`}
                >
                  <p className="truncate whitespace-nowrap font-sans text-[0.75rem] font-semibold">
                    {c.name}
                  </p>
                  <p className={`mt-0.5 truncate text-[0.6875rem] ${selected ? 'text-outline' : 'text-muted'}`}>
                    {c.teacherShortName}
                  </p>
                </button>
              )
            })}
          </div>
        </div>
      </NativeDialog>
      )}

      <LogoutConfirmDialog
        open={logoutConfirmOpen}
        userName={actorName}
        roleLabel={`Wali Kelas ${activeClass.name}`}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={handleConfirmLogout}
      />
    </div>
  )
}
