import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useAuth } from '@/context/AuthContext'
import { BASELINE_TX_MAP, createInitialState, EXCEL_TX_PREFIX, SEED_TRANSACTIONS } from '@/data/seed'
import {
  combineDateWithCurrentTimeIso,
  combineDateWithTimeFromIso,
  getTodayWib,
  getTransactionDateKey,
} from '@/lib/format'
import {
  compareTransactionsDesc,
  dbAddBankDeposit,
  dbDeleteBankDeposit,
  dbUpdateBankDeposit,
  fetchSavingsSnapshotProgressive,
  mapAuditLogRow,
  mapBankDepositRow,
  mapClassRow,
  mapStudentRow,
  mapTeacherRow,
  mapTransactionRow,
  rpcAcknowledgeAllAudits,
  rpcAcknowledgeAudit,
  rpcAddStudent,
  rpcAddTeacherClass,
  rpcDeleteEmptyClass,
  rpcDeleteStudent,
  rpcDeleteTeacher,
  rpcDeleteTransaction,
  rpcEditTransaction,
  rpcRecordBulkDeposits,
  rpcRecordTransaction,
  rpcRunBatchPromotion,
  rpcUpdateStudent,
  rpcUpdateTeacherClass,
  rpcVerifyAllPending,
  rpcVerifyClassPending,
  rpcVerifyTransaction,
  type AppSettingsRow,
  type AuditLogRow,
  type BankDepositRow,
  type ClassRow,
  type SavingsSnapshot,
  type StudentRow,
  type TeacherRow,
  type TransactionRow,
} from '@/lib/savingsDb'
import { loadSavingsCache, saveSavingsCache } from '@/lib/savingsCache'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import type {
  AuditLog,
  BankDeposit,
  SavingsState,
  SchoolClass,
  Student,
  Teacher,
  Transaction,
  TransactionType,
} from '@/types/savings'

const LEGACY_STORAGE_KEYS = [
  'tabungan_siswa_state_v1',
  'tabungan_siswa_state_v2_sdit_attin_2026',
]
const STORAGE_KEY = 'tabungan_siswa_state_v3_sdit_attin_full'

interface PersistedSavingsDelta {
  academicYear: string
  classes: SchoolClass[]
  teachers: Teacher[]
  students: Student[]
  auditLogs: AuditLog[]
  bankDeposits?: BankDeposit[]
  activeTeacherClassId: string
  lastSyncedAt: string
  customTransactions: Transaction[]
  editedExcelTransactions: Transaction[]
  deletedExcelTxIds: string[]
}

function createEmptySavingsState(): SavingsState {
  return {
    academicYear: 'TA 2026/2027',
    classes: [],
    teachers: [],
    students: [],
    transactions: [],
    auditLogs: [],
    bankDeposits: [],
    activeTeacherClassId: '',
    lastSyncedAt: new Date().toISOString(),
  }
}

function isTxModified(tx: Transaction, baseline: Transaction): boolean {
  return (
    tx.amount !== baseline.amount ||
    tx.type !== baseline.type ||
    tx.status !== baseline.status ||
    tx.edited !== baseline.edited ||
    tx.studentName !== baseline.studentName ||
    tx.studentNis !== baseline.studentNis ||
    tx.classId !== baseline.classId ||
    tx.className !== baseline.className ||
    (tx.note ?? '') !== (baseline.note ?? '') ||
    (tx.editReason ?? '') !== (baseline.editReason ?? '') ||
    (tx.transactionDate ?? '') !== (baseline.transactionDate ?? '') ||
    tx.createdAt !== baseline.createdAt
  )
}

function persistDevState(state: SavingsState): void {
  const customTransactions: Transaction[] = []
  const editedExcelTransactions: Transaction[] = []
  const presentExcelIds = new Set<string>()

  for (const tx of state.transactions) {
    if (tx.id.startsWith(EXCEL_TX_PREFIX)) {
      presentExcelIds.add(tx.id)
      const baseline = BASELINE_TX_MAP.get(tx.id)
      if (!baseline || isTxModified(tx, baseline)) {
        editedExcelTransactions.push(tx)
      }
    } else {
      customTransactions.push(tx)
    }
  }

  const deletedExcelTxIds: string[] = []
  for (const id of BASELINE_TX_MAP.keys()) {
    if (!presentExcelIds.has(id)) {
      deletedExcelTxIds.push(id)
    }
  }

  const payload: PersistedSavingsDelta = {
    academicYear: state.academicYear,
    classes: state.classes,
    teachers: state.teachers,
    students: state.students,
    auditLogs: state.auditLogs,
    bankDeposits: state.bankDeposits,
    activeTeacherClassId: state.activeTeacherClassId,
    lastSyncedAt: state.lastSyncedAt,
    customTransactions,
    editedExcelTransactions,
    deletedExcelTxIds,
  }

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
}

function normalizeTx(tx: Transaction, todayWib = getTodayWib()): Transaction {
  const txDate = getTransactionDateKey(tx)
  return {
    ...tx,
    transactionDate: txDate,
    isToday: txDate === todayWib,
  }
}

function loadDevState(): SavingsState {
  const fallback = createInitialState()
  const todayWib = getTodayWib()
  try {
    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      window.localStorage.removeItem(legacyKey)
    }
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedSavingsDelta>
      if (
        parsed &&
        Array.isArray(parsed.students) &&
        Array.isArray(parsed.classes) &&
        parsed.classes.length > 0
      ) {
        const deletedSet = new Set(Array.isArray(parsed.deletedExcelTxIds) ? parsed.deletedExcelTxIds : [])
        const editedMap = new Map<string, Transaction>()
        if (Array.isArray(parsed.editedExcelTransactions)) {
          for (const tx of parsed.editedExcelTransactions) {
            editedMap.set(tx.id, normalizeTx(tx, todayWib))
          }
        }
        const customList = Array.isArray(parsed.customTransactions)
          ? parsed.customTransactions.map((tx) => normalizeTx(tx, todayWib))
          : []

        const mergedExcel: Transaction[] = []
        for (const baseTx of SEED_TRANSACTIONS) {
          if (deletedSet.has(baseTx.id)) continue
          const override = editedMap.get(baseTx.id)
          mergedExcel.push(override ?? { ...baseTx, isToday: baseTx.transactionDate === todayWib })
        }

        return {
          academicYear: parsed.academicYear || fallback.academicYear,
          classes: parsed.classes,
          teachers: Array.isArray(parsed.teachers) ? parsed.teachers : fallback.teachers,
          students: parsed.students,
          transactions: [...customList, ...mergedExcel],
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
          bankDeposits: Array.isArray(parsed.bankDeposits) ? parsed.bankDeposits : [],
          activeTeacherClassId: parsed.classes.some((c) => c.id === parsed.activeTeacherClassId)
            ? (parsed.activeTeacherClassId as string)
            : parsed.classes[0].id,
          lastSyncedAt: parsed.lastSyncedAt || fallback.lastSyncedAt,
        }
      }
    }
  } catch {
    // Fallback to clean Excel baseline if localStorage is unavailable or corrupted
  }
  return fallback
}

function makeNextReceiptNo(txList: Transaction[], dateKey: string, offset = 0): string {
  const compactDate = dateKey.replace(/-/g, '')
  const prefix = `STR-${compactDate}-`
  let maxSeq = 0
  for (const t of txList) {
    if (t.receiptNo.startsWith(prefix)) {
      const num = parseInt(t.receiptNo.slice(prefix.length), 10)
      if (Number.isFinite(num) && num > maxSeq) maxSeq = num
    }
  }
  return `${prefix}${String(maxSeq + 1 + offset).padStart(3, '0')}`
}

function deriveShortName(fullName: string): string {
  const trimmed = fullName.trim()
  if (/^(Ibu|Pak|Bu|Ustadz|Ustadzah)\s+/i.test(trimmed)) {
    const parts = trimmed.split(/\s+/)
    const title = parts[0].toLowerCase() === 'ibu' ? 'Bu' : parts[0]
    return `${title} ${parts[1] ?? ''}`.trim()
  }
  const parts = trimmed.split(/\s+/)
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : parts[0] || 'Wali Kelas'
}

export interface AddTransactionInput {
  studentId: string
  type: TransactionType
  amount: number
  actorName: string
  actorRole: 'Wali Kelas' | 'Admin TU'
  status?: 'Diterima' | 'Menunggu'
  note?: string
  transactionDate?: string
}

export interface BulkDepositItem {
  studentId: string
  amount: number
}

export interface EditTransactionInput {
  transactionId: string
  newAmount: number
  note?: string
  transactionDate?: string
  reason: string
  actorName: string
  actorRole: 'Wali Kelas' | 'Admin TU'
}

export interface DeleteTransactionInput {
  transactionId: string
  reason: string
  actorName: string
  actorRole: 'Wali Kelas' | 'Admin TU'
}

export interface AddStudentInput {
  nis: string
  name: string
  classId: string
  parentName: string
  parentPhone: string
  initialBalance: number
  actorName?: string
  actorRole?: 'Admin TU' | 'Wali Kelas'
  status?: 'Diterima' | 'Menunggu'
}

export interface UpdateStudentInput {
  id: string
  nis: string
  name: string
  classId: string
  parentName: string
  parentPhone: string
  active: boolean
}

export interface SaveTeacherInput {
  classId?: string
  className: string
  grade: number
  room: string
  teacherName: string
  teacherShortName: string
  phone: string
}

export interface SaveBankDepositInput {
  monthKey: string
  depositDate: string
  amount: number
  bankName: string
  accountNumber?: string
  referenceNo?: string
  note?: string
  actorName?: string
}

export type ActionResult<T = void> =
  | (T extends void ? { ok: true } : { ok: true } & T)
  | { ok: false; error: string }

interface SavingsContextValue {
  state: SavingsState
  backendMode: 'supabase' | 'dev_preview'
  loading: boolean
  refreshing: boolean
  hasSynced: boolean
  error: string
  refresh: (opts?: { silent?: boolean }) => Promise<void>
  // Derived metrics
  totalSchoolBalance: number
  todayDeposits: number
  todayWithdrawals: number
  todayWithdrawalCount: number
  activeClassCountToday: number
  pendingCashAmount: number
  pendingTransactions: Transaction[]
  unreadAuditCount: number
  totalBankDeposited: number
  // Transaction CRUD
  recordTransaction: (input: AddTransactionInput) => Promise<ActionResult<{ tx: Transaction }>>
  recordBulkDeposits: (
    classId: string,
    items: BulkDepositItem[],
    actorName: string,
    transactionDate?: string,
  ) => Promise<ActionResult<{ count: number; total: number; dateKey: string }>>
  editTransaction: (input: EditTransactionInput) => Promise<ActionResult<{ tx: Transaction }>>
  deleteTransaction: (input: DeleteTransactionInput) => Promise<ActionResult>
  // Reconciliation & Audit
  verifyTransaction: (transactionId: string) => Promise<ActionResult>
  verifyClassPending: (classId: string) => Promise<ActionResult<{ count: number }>>
  verifyAllPending: () => Promise<ActionResult<{ count: number }>>
  acknowledgeAudit: (auditId: string) => Promise<ActionResult>
  acknowledgeAllAudits: () => Promise<ActionResult>
  // Student CRUD
  addStudent: (input: AddStudentInput) => Promise<ActionResult<{ student: Student }>>
  updateStudent: (input: UpdateStudentInput) => Promise<ActionResult<{ student: Student }>>
  deleteStudent: (studentId: string) => Promise<ActionResult<{ student: Student; removedTxCount: number }>>
  // Teacher & Class CRUD
  addTeacherClass: (
    input: SaveTeacherInput,
  ) => Promise<ActionResult<{ teacher: Teacher; schoolClass: SchoolClass }>>
  updateTeacherClass: (
    teacherId: string | null,
    classId: string,
    input: SaveTeacherInput,
  ) => Promise<ActionResult<{ teacher: Teacher; schoolClass: SchoolClass }>>
  deleteTeacher: (teacherId: string) => Promise<ActionResult>
  deleteEmptyClass: (classId: string) => Promise<ActionResult>
  // Bank Deposit CRUD (Admin)
  addBankDeposit: (input: SaveBankDepositInput) => Promise<ActionResult<{ deposit: BankDeposit }>>
  updateBankDeposit: (
    id: string,
    input: SaveBankDepositInput,
  ) => Promise<ActionResult<{ deposit: BankDeposit }>>
  deleteBankDeposit: (id: string) => Promise<ActionResult>
  // Promotion & Session
  runBatchPromotion: (
    mapping: Record<string, string | 'ALUMNI'>,
  ) => Promise<ActionResult<{ affectedCount: number }>>
  setActiveTeacherClass: (classId: string) => void
  resetDemoData: () => void
}

const SavingsContext = createContext<SavingsContextValue | null>(null)

function normalizeCachedSnapshot(cached: SavingsState): SavingsState {
  const todayWib = getTodayWib()
  const savedTodayIds = new Set<string>()
  const transactions = cached.transactions.map((tx) => {
    const txDate = getTransactionDateKey(tx)
    const isToday = txDate === todayWib
    if (isToday && tx.type === 'Setor') {
      savedTodayIds.add(tx.studentId)
    }
    return {
      ...tx,
      transactionDate: txDate,
      isToday,
    }
  })

  return {
    ...cached,
    students: cached.students.map((s) => ({
      ...s,
      savedToday: savedTodayIds.has(s.id),
    })),
    transactions,
  }
}

function applySnapshotToState(
  prev: SavingsState,
  snap: SavingsSnapshot,
  lockedClassId: string | null,
): SavingsState {
  const nextActiveClassId = lockedClassId
    ? lockedClassId
    : snap.classes.some((c) => c.id === prev.activeTeacherClassId)
      ? prev.activeTeacherClassId
      : (snap.classes[0]?.id ?? '')

  return {
    academicYear: snap.academicYear,
    classes: snap.classes,
    teachers: snap.teachers,
    students: snap.students,
    transactions: snap.transactions,
    auditLogs: snap.auditLogs,
    bankDeposits: snap.bankDeposits,
    activeTeacherClassId: nextActiveClassId,
    lastSyncedAt: snap.lastSyncedAt,
  }
}

function sortClassesAsc(list: SchoolClass[]): SchoolClass[] {
  return [...list].sort((a, b) => {
    if (a.grade !== b.grade) return a.grade - b.grade
    return a.name.localeCompare(b.name, 'id')
  })
}

function sortTeachersAsc(list: Teacher[]): Teacher[] {
  return [...list].sort((a, b) => a.className.localeCompare(b.className, 'id'))
}

function sortStudentsAsc(list: Student[]): Student[] {
  return [...list].sort((a, b) => {
    const clsCmp = a.className.localeCompare(b.className, 'id')
    if (clsCmp !== 0) return clsCmp
    const nameCmp = a.name.localeCompare(b.name, 'id')
    if (nameCmp !== 0) return nameCmp
    return a.id.localeCompare(b.id)
  })
}

function sortAuditsDesc(list: AuditLog[]): AuditLog[] {
  return [...list].sort((a, b) => {
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1
    return a.id < b.id ? 1 : a.id > b.id ? -1 : 0
  })
}

function sortBankDepositsDesc(list: BankDeposit[]): BankDeposit[] {
  return [...list].sort((a, b) => {
    if (a.depositDate !== b.depositDate) return a.depositDate < b.depositDate ? 1 : -1
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1
    return a.id < b.id ? 1 : a.id > b.id ? -1 : 0
  })
}

function computeSavedTodayForStudent(txs: Transaction[], studentId: string, todayWib: string): boolean {
  for (const tx of txs) {
    if (tx.studentId === studentId && tx.type === 'Setor' && (tx.transactionDate || tx.createdAt.slice(0, 10)) === todayWib) {
      return true
    }
  }
  return false
}

export function SavingsProvider({ children }: { children: ReactNode }) {
  const { profile, loading: authLoading } = useAuth()
  const isDevPreviewMode = Boolean(import.meta.env.DEV) && !isSupabaseConfigured
  const backendMode: 'supabase' | 'dev_preview' = isDevPreviewMode ? 'dev_preview' : 'supabase'

  const [state, setState] = useState<SavingsState>(() =>
    isDevPreviewMode ? loadDevState() : createEmptySavingsState(),
  )
  // Jangan pernah menahan layar penuh dengan spinner "Memuat data dari Supabase…"
  const [loading] = useState<boolean>(false)
  const [refreshing, setRefreshing] = useState<boolean>(false)
  const [hasSynced, setHasSynced] = useState<boolean>(isDevPreviewMode)
  const [error, setError] = useState<string>('')

  const mountedRef = useRef(true)
  const refreshTimerRef = useRef<number | null>(null)
  const cacheTimerRef = useRef<number | null>(null)
  const requestSeqRef = useRef(0)
  const hasCachedDataRef = useRef(false)
  const activeUserIdRef = useRef<string | null>(profile?.userId ?? null)
  const activeRoleRef = useRef(profile?.role ?? null)
  const activeClassRef = useRef(profile?.classId ?? null)
  activeUserIdRef.current = profile?.userId ?? null
  activeRoleRef.current = profile?.role ?? null
  activeClassRef.current = profile?.classId ?? null

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current)
      }
      if (cacheTimerRef.current !== null) {
        window.clearTimeout(cacheTimerRef.current)
      }
    }
  }, [])

  // Hanya simpan ke localStorage pada mode dev_preview (tanpa Supabase)
  useEffect(() => {
    if (!isDevPreviewMode) return
    try {
      persistDevState(state)
    } catch {
      // Ignore quota errors gracefully
    }
  }, [isDevPreviewMode, state])

  // Simpan snapshot tercache di IndexedDB secara non-blocking agar buka ulang instan (0ms)
  useEffect(() => {
    if (isDevPreviewMode || !profile || !hasSynced) return
    if (state.classes.length === 0) return

    if (cacheTimerRef.current !== null) {
      window.clearTimeout(cacheTimerRef.current)
    }
    const uid = profile.userId
    const role = profile.role
    const cid = profile.classId
    const snapshot = state

    cacheTimerRef.current = window.setTimeout(() => {
      cacheTimerRef.current = null
      void saveSavingsCache(uid, role, cid, snapshot)
    }, 300)
  }, [isDevPreviewMode, profile?.userId, profile?.role, profile?.classId, hasSynced, state])

  const loadFromSupabase = useCallback(async (_opts?: { silent?: boolean }) => {
    const role = activeRoleRef.current
    const userId = activeUserIdRef.current
    if (!role || !userId || !isSupabaseConfigured) {
      if (mountedRef.current) {
        setState(createEmptySavingsState())
        setError('')
        setRefreshing(false)
        setHasSynced(false)
        hasCachedDataRef.current = false
      }
      return
    }

    const seq = ++requestSeqRef.current
    const isCancelled = () => !mountedRef.current || requestSeqRef.current !== seq

    setRefreshing(true)
    setError('')

    const lockedClassId = role === 'wali_kelas' ? activeClassRef.current : null

    const res = await fetchSavingsSnapshotProgressive(role, {
      isCancelled,
      onPartialReady: (partial) => {
        if (isCancelled()) return
        // Saat cache lama sudah tampil & berisi riwayat historis lengkap,
        // tunggu tahap 2 agar grafik/laporan tidak berkedip lalu loncat.
        if (hasCachedDataRef.current) return
        setState((prev) => applySnapshotToState(prev, partial, lockedClassId))
        setHasSynced(true)
      },
    })

    if (isCancelled()) return

    if (!res.ok) {
      setError(res.error)
      setRefreshing(false)
      setHasSynced(true)
      return
    }

    hasCachedDataRef.current = true
    setState((prev) => applySnapshotToState(prev, res.data, lockedClassId))
    setError('')
    setRefreshing(false)
    setHasSynced(true)
  }, [])

  const scheduleSilentRefresh = useCallback(() => {
    if (isDevPreviewMode || !activeRoleRef.current) return
    if (refreshTimerRef.current !== null) {
      window.clearTimeout(refreshTimerRef.current)
    }
    refreshTimerRef.current = window.setTimeout(() => {
      refreshTimerRef.current = null
      void loadFromSupabase({ silent: true })
    }, 600)
  }, [isDevPreviewMode, loadFromSupabase])

  // Muat cache instan (0ms) lalu sinkronkan data real di latar belakang tanpa menahan UI
  useEffect(() => {
    if (isDevPreviewMode) {
      setHasSynced(true)
      setError('')
      return
    }
    if (authLoading) return
    if (!profile) {
      requestSeqRef.current += 1
      hasCachedDataRef.current = false
      setState(createEmptySavingsState())
      setError('')
      setRefreshing(false)
      setHasSynced(false)
      return
    }

    let cancelled = false
    hasCachedDataRef.current = false

    void loadSavingsCache(profile.userId, profile.role, profile.classId).then((cached) => {
      if (cancelled || !mountedRef.current) return
      if (cached && cached.classes.length > 0 && !hasCachedDataRef.current) {
        hasCachedDataRef.current = true
        setState(normalizeCachedSnapshot(cached))
        setHasSynced(true)
      }
    })

    void loadFromSupabase({ silent: true })

    return () => {
      cancelled = true
    }
  }, [isDevPreviewMode, authLoading, profile?.userId, profile?.role, profile?.classId, loadFromSupabase])

  // Langganan Supabase Realtime dengan delta patch langsung agar sinkronisasi
  // antar perangkat tampil instan tanpa mengunduh ulang seluruh 9.000+ transaksi.
  useEffect(() => {
    if (isDevPreviewMode || !supabase || !profile) return

    const client = supabase
    const isWali = profile.role === 'wali_kelas'
    const lockedClassKey = isWali && profile.classId ? profile.classId.trim().toUpperCase() : null
    const matchesWaliClass = (classId: unknown) => {
      if (!lockedClassKey) return true
      if (typeof classId !== 'string') return false
      return classId.trim().toUpperCase() === lockedClassKey
    }

    const channel = client.channel(`tabsis-sync-${profile.userId}`)

    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'app_settings' },
      (payload) => {
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          const row = payload.new as Partial<AppSettingsRow> | undefined
          if (!row) return
          setState((prev) => ({
            ...prev,
            academicYear: row.academic_year ?? prev.academicYear,
            lastSyncedAt: row.last_synced_at ?? prev.lastSyncedAt,
          }))
        }
      },
    )

    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'classes' },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          const oldId = (payload.old as { id?: string } | undefined)?.id
          if (!oldId) {
            scheduleSilentRefresh()
            return
          }
          setState((prev) => ({
            ...prev,
            classes: prev.classes.filter((c) => c.id !== oldId),
          }))
          return
        }
        const row = payload.new as ClassRow | undefined
        if (!row?.id) {
          scheduleSilentRefresh()
          return
        }
        if (!matchesWaliClass(row.id)) return
        const mapped = mapClassRow(row)
        setState((prev) => ({
          ...prev,
          classes: sortClassesAsc([...prev.classes.filter((c) => c.id !== mapped.id), mapped]),
        }))
      },
    )

    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'teachers' },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          const oldId = (payload.old as { id?: string } | undefined)?.id
          if (!oldId) {
            scheduleSilentRefresh()
            return
          }
          setState((prev) => ({
            ...prev,
            teachers: prev.teachers.filter((t) => t.id !== oldId),
          }))
          return
        }
        const row = payload.new as TeacherRow | undefined
        if (!row?.id) {
          scheduleSilentRefresh()
          return
        }
        if (!matchesWaliClass(row.class_id)) return
        const mapped = mapTeacherRow(row)
        setState((prev) => ({
          ...prev,
          teachers: sortTeachersAsc([...prev.teachers.filter((t) => t.id !== mapped.id), mapped]),
        }))
      },
    )

    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'students' },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          const oldId = (payload.old as { id?: string } | undefined)?.id
          if (!oldId) {
            scheduleSilentRefresh()
            return
          }
          setState((prev) => ({
            ...prev,
            students: prev.students.filter((s) => s.id !== oldId),
            transactions: prev.transactions.filter((tx) => tx.studentId !== oldId),
          }))
          return
        }
        const row = payload.new as StudentRow | undefined
        if (!row?.id) {
          scheduleSilentRefresh()
          return
        }
        if (!matchesWaliClass(row.class_id)) {
          setState((prev) => ({
            ...prev,
            students: prev.students.filter((s) => s.id !== row.id),
          }))
          return
        }
        const todayWib = getTodayWib()
        setState((prev) => {
          const existing = prev.students.find((s) => s.id === row.id)
          const savedToday = existing
            ? existing.savedToday
            : computeSavedTodayForStudent(prev.transactions, row.id, todayWib)
          const mapped = mapStudentRow(row, savedToday)
          return {
            ...prev,
            students: sortStudentsAsc([...prev.students.filter((s) => s.id !== mapped.id), mapped]),
          }
        })
      },
    )

    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'transactions' },
      (payload) => {
        const todayWib = getTodayWib()
        if (payload.eventType === 'DELETE') {
          const oldId = (payload.old as { id?: string } | undefined)?.id
          if (!oldId) {
            scheduleSilentRefresh()
            return
          }
          setState((prev) => {
            const removed = prev.transactions.find((t) => t.id === oldId)
            const nextTxs = prev.transactions.filter((t) => t.id !== oldId)
            const nextStudents = removed
              ? prev.students.map((s) =>
                  s.id === removed.studentId
                    ? { ...s, savedToday: computeSavedTodayForStudent(nextTxs, s.id, todayWib) }
                    : s,
                )
              : prev.students
            return {
              ...prev,
              lastSyncedAt: new Date().toISOString(),
              students: nextStudents,
              transactions: nextTxs,
            }
          })
          return
        }

        const row = payload.new as TransactionRow | undefined
        if (!row?.id) {
          scheduleSilentRefresh()
          return
        }
        if (!matchesWaliClass(row.class_id)) return
        const mapped = mapTransactionRow(row, todayWib)
        setState((prev) => {
          const nextTxs = [mapped, ...prev.transactions.filter((t) => t.id !== mapped.id)].sort(
            compareTransactionsDesc,
          )
          const nextStudents = prev.students.map((s) =>
            s.id === mapped.studentId
              ? { ...s, savedToday: computeSavedTodayForStudent(nextTxs, s.id, todayWib) }
              : s,
          )
          return {
            ...prev,
            lastSyncedAt: new Date().toISOString(),
            students: nextStudents,
            transactions: nextTxs,
          }
        })
      },
    )

    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'audit_logs' },
      (payload) => {
        if (payload.eventType === 'DELETE') return
        const row = payload.new as (AuditLogRow & { class_id?: string | null }) | undefined
        if (!row?.id) {
          scheduleSilentRefresh()
          return
        }
        if (isWali && row.class_id && !matchesWaliClass(row.class_id)) return
        const mapped = mapAuditLogRow(row)
        setState((prev) => ({
          ...prev,
          auditLogs: sortAuditsDesc([...prev.auditLogs.filter((a) => a.id !== mapped.id), mapped]),
        }))
      },
    )

    if (!isWali) {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bank_deposits' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string } | undefined)?.id
            if (!oldId) {
              scheduleSilentRefresh()
              return
            }
            setState((prev) => ({
              ...prev,
              bankDeposits: prev.bankDeposits.filter((b) => b.id !== oldId),
            }))
            return
          }
          const row = payload.new as BankDepositRow | undefined
          if (!row?.id) {
            scheduleSilentRefresh()
            return
          }
          const mapped = mapBankDepositRow(row)
          setState((prev) => ({
            ...prev,
            bankDeposits: sortBankDepositsDesc([
              ...prev.bankDeposits.filter((b) => b.id !== mapped.id),
              mapped,
            ]),
          }))
        },
      )
    }

    channel.subscribe()

    return () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current)
        refreshTimerRef.current = null
      }
      void client.removeChannel(channel)
    }
  }, [isDevPreviewMode, profile?.userId, profile?.role, profile?.classId, scheduleSilentRefresh])

  const refresh = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (isDevPreviewMode) return
      await loadFromSupabase(opts)
    },
    [isDevPreviewMode, loadFromSupabase],
  )

  const recordTransaction = useCallback(
    async (input: AddTransactionInput): Promise<ActionResult<{ tx: Transaction }>> => {
      const cleanAmount = Math.round(input.amount)
      if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
        return { ok: false, error: 'Nominal harus lebih dari Rp 0.' }
      }
      const student = state.students.find((s) => s.id === input.studentId)
      if (!student) return { ok: false, error: 'Data siswa tidak ditemukan.' }
      if (!student.active) return { ok: false, error: 'Siswa berstatus Alumni tidak dapat melakukan transaksi.' }
      if (input.type === 'Tarik' && cleanAmount > student.balance) {
        return { ok: false, error: `Saldo ${student.name} tidak mencukupi untuk penarikan ini.` }
      }

      const todayWib = getTodayWib()
      const dateKey =
        input.transactionDate && /^\d{4}-\d{2}-\d{2}$/.test(input.transactionDate)
          ? input.transactionDate
          : todayWib

      if (!isDevPreviewMode) {
        const res = await rpcRecordTransaction({
          studentId: student.id,
          type: input.type,
          amount: cleanAmount,
          note: input.note,
          transactionDate: dateKey,
          status: input.status,
        })
        if (!res.ok) return { ok: false, error: res.error }

        const { tx, studentBalance } = res.data
        setState((prev) => ({
          ...prev,
          lastSyncedAt: new Date().toISOString(),
          students: prev.students.map((s) =>
            s.id === student.id
              ? {
                  ...s,
                  balance: studentBalance,
                  savedToday: tx.type === 'Setor' && tx.isToday ? true : s.savedToday,
                }
              : s,
          ),
          transactions: [tx, ...prev.transactions.filter((item) => item.id !== tx.id)],
        }))
        return { ok: true, tx }
      }

      const timestamp = combineDateWithCurrentTimeIso(dateKey)
      const isTodayTx = dateKey === todayWib
      const newTx: Transaction = {
        id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        receiptNo: makeNextReceiptNo(state.transactions, dateKey),
        studentId: student.id,
        studentName: student.name,
        studentNis: student.nis,
        classId: student.classId,
        className: student.className,
        type: input.type,
        amount: cleanAmount,
        edited: false,
        actorName: input.actorName,
        actorRole: input.actorRole,
        status: input.status ?? (input.actorRole === 'Admin TU' ? 'Diterima' : 'Menunggu'),
        note: input.note?.trim() || undefined,
        transactionDate: dateKey,
        createdAt: timestamp,
        isToday: isTodayTx,
      }

      setState((prev) => {
        const currentStudent = prev.students.find((s) => s.id === student.id)
        if (!currentStudent || !currentStudent.active) return prev
        if (input.type === 'Tarik' && cleanAmount > currentStudent.balance) return prev
        const txToInsert: Transaction = {
          ...newTx,
          receiptNo: makeNextReceiptNo(prev.transactions, dateKey),
        }
        return {
          ...prev,
          lastSyncedAt: new Date().toISOString(),
          students: prev.students.map((s) =>
            s.id === student.id
              ? {
                  ...s,
                  balance: input.type === 'Setor' ? s.balance + cleanAmount : s.balance - cleanAmount,
                  savedToday: input.type === 'Setor' && isTodayTx ? true : s.savedToday,
                }
              : s,
          ),
          transactions: [txToInsert, ...prev.transactions],
        }
      })

      return { ok: true, tx: newTx }
    },
    [isDevPreviewMode, state.students, state.transactions],
  )

  const recordBulkDeposits = useCallback(
    async (
      classId: string,
      items: BulkDepositItem[],
      actorName: string,
      transactionDate?: string,
    ): Promise<ActionResult<{ count: number; total: number; dateKey: string }>> => {
      const validMap = new Map<string, number>()
      for (const item of items) {
        const clean = Math.round(item.amount)
        if (!Number.isFinite(clean) || clean <= 0) continue
        const target = state.students.find((s) => s.id === item.studentId && s.active && s.classId === classId)
        if (!target) continue
        validMap.set(target.id, clean)
      }

      if (validMap.size === 0) {
        return { ok: false, error: 'Masukkan minimal satu nominal setoran di atas Rp 0.' }
      }

      const todayWib = getTodayWib()
      const dateKey =
        transactionDate && /^\d{4}-\d{2}-\d{2}$/.test(transactionDate)
          ? transactionDate
          : todayWib

      if (!isDevPreviewMode) {
        const res = await rpcRecordBulkDeposits({
          classId,
          items: Array.from(validMap.entries()).map(([studentId, amount]) => ({ studentId, amount })),
          transactionDate: dateKey,
        })
        if (!res.ok) return { ok: false, error: res.error }
        await loadFromSupabase({ silent: true })
        return { ok: true, count: res.data.count, total: res.data.total, dateKey: res.data.dateKey }
      }

      const timestamp = combineDateWithCurrentTimeIso(dateKey)
      const isTodayTx = dateKey === todayWib
      let computedTotal = 0
      validMap.forEach((amount) => {
        computedTotal += amount
      })

      setState((prev) => {
        const createdTxs: Transaction[] = []
        const updatedStudents = prev.students.map((s) => {
          const addAmount = validMap.get(s.id)
          if (!addAmount || !s.active || s.classId !== classId) return s
          const receiptNo = makeNextReceiptNo(prev.transactions, dateKey, createdTxs.length)
          createdTxs.push({
            id: `tx-${Date.now()}-${createdTxs.length + 1}-${Math.random().toString(36).slice(2, 5)}`,
            receiptNo,
            studentId: s.id,
            studentName: s.name,
            studentNis: s.nis,
            classId: s.classId,
            className: s.className,
            type: 'Setor',
            amount: addAmount,
            edited: false,
            actorName,
            actorRole: 'Wali Kelas',
            status: 'Menunggu',
            note: `Input cepat kelas ${s.className}`,
            transactionDate: dateKey,
            createdAt: timestamp,
            isToday: isTodayTx,
          })
          return {
            ...s,
            balance: s.balance + addAmount,
            savedToday: isTodayTx ? true : s.savedToday,
          }
        })

        if (createdTxs.length === 0) return prev
        return {
          ...prev,
          lastSyncedAt: new Date().toISOString(),
          students: updatedStudents,
          transactions: [...createdTxs.reverse(), ...prev.transactions],
        }
      })

      return { ok: true, count: validMap.size, total: computedTotal, dateKey }
    },
    [isDevPreviewMode, loadFromSupabase, state.students],
  )

  const editTransaction = useCallback(
    async (input: EditTransactionInput): Promise<ActionResult<{ tx: Transaction }>> => {
      const trimmedReason = input.reason.trim()
      const cleanAmount = Math.round(input.newAmount)
      if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
        return { ok: false, error: 'Nominal baru harus lebih dari Rp 0.' }
      }
      if (trimmedReason.length < 5) {
        return { ok: false, error: 'Alasan perubahan wajib diisi minimal 5 karakter.' }
      }

      const existing = state.transactions.find((t) => t.id === input.transactionId)
      if (!existing) return { ok: false, error: 'Transaksi tidak ditemukan.' }

      const existingDate = getTransactionDateKey(existing)
      const nextDate =
        input.transactionDate && /^\d{4}-\d{2}-\d{2}$/.test(input.transactionDate)
          ? input.transactionDate
          : existingDate
      const nextNote = input.note !== undefined ? input.note.trim() || undefined : existing.note

      const amountChanged = existing.amount !== cleanAmount
      const dateChanged = nextDate !== existingDate
      const noteChanged = (nextNote ?? '') !== (existing.note ?? '')

      if (!amountChanged && !dateChanged && !noteChanged) {
        return { ok: false, error: 'Belum ada perubahan pada nominal, tanggal, atau catatan.' }
      }

      if (!isDevPreviewMode) {
        const res = await rpcEditTransaction({
          transactionId: input.transactionId,
          newAmount: cleanAmount,
          reason: trimmedReason,
          transactionDate: nextDate,
          note: input.note !== undefined ? input.note : undefined,
        })
        if (!res.ok) return { ok: false, error: res.error }

        await loadFromSupabase({ silent: true })
        return { ok: true, tx: res.data.tx }
      }

      const student = state.students.find((s) => s.id === existing.studentId)
      if (!student) return { ok: false, error: 'Data siswa terkait tidak ditemukan.' }

      const delta = cleanAmount - existing.amount
      const updatedBalance = existing.type === 'Setor' ? student.balance + delta : student.balance - delta
      if (updatedBalance < 0) {
        return { ok: false, error: 'Perubahan ini membuat saldo siswa menjadi negatif.' }
      }

      const todayWib = getTodayWib()
      const timestamp = new Date().toISOString()
      const updatedTx: Transaction = {
        ...existing,
        originalAmount: existing.edited && existing.originalAmount ? existing.originalAmount : existing.amount,
        amount: cleanAmount,
        note: nextNote,
        transactionDate: nextDate,
        createdAt: dateChanged ? combineDateWithTimeFromIso(nextDate, existing.createdAt) : existing.createdAt,
        isToday: nextDate === todayWib,
        edited: true,
        editReason: trimmedReason,
      }

      const auditEntry: AuditLog = {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        action: 'edit',
        transactionId: existing.id,
        receiptNo: existing.receiptNo,
        studentName: existing.studentName,
        studentNis: existing.studentNis,
        className: existing.className,
        actorName: input.actorName,
        actorRole: input.actorRole,
        previousAmount: existing.amount,
        newAmount: cleanAmount,
        reason: trimmedReason,
        createdAt: timestamp,
        acknowledged: false,
      }

      setState((prev) => {
        const nextTransactions = prev.transactions.map((t) => (t.id === existing.id ? updatedTx : t))
        return {
          ...prev,
          lastSyncedAt: timestamp,
          students: prev.students.map((s) => {
            if (s.id !== student.id) return s
            let savedToday = s.savedToday
            if (dateChanged && existing.type === 'Setor') {
              if (updatedTx.isToday) savedToday = true
              else if (existing.isToday) {
                savedToday = nextTransactions.some(
                  (t) => t.studentId === s.id && t.isToday && t.type === 'Setor',
                )
              }
            }
            return { ...s, balance: updatedBalance, savedToday }
          }),
          transactions: nextTransactions,
          auditLogs: [auditEntry, ...prev.auditLogs],
        }
      })

      return { ok: true, tx: updatedTx }
    },
    [isDevPreviewMode, loadFromSupabase, state.students, state.transactions],
  )

  const deleteTransaction = useCallback(
    async (input: DeleteTransactionInput): Promise<ActionResult> => {
      const trimmedReason = input.reason.trim()
      if (trimmedReason.length < 5) {
        return { ok: false, error: 'Alasan penghapusan wajib diisi minimal 5 karakter.' }
      }

      const existing = state.transactions.find((t) => t.id === input.transactionId)
      if (!existing) return { ok: false, error: 'Transaksi tidak ditemukan.' }

      if (!isDevPreviewMode) {
        const res = await rpcDeleteTransaction({
          transactionId: input.transactionId,
          reason: trimmedReason,
        })
        if (!res.ok) return { ok: false, error: res.error }

        await loadFromSupabase({ silent: true })
        return { ok: true }
      }

      const student = state.students.find((s) => s.id === existing.studentId)
      if (student && existing.type === 'Setor' && student.balance - existing.amount < 0) {
        return {
          ok: false,
          error: 'Setoran tidak dapat dihapus karena dana sudah ditarik sehingga saldo akan negatif.',
        }
      }

      const timestamp = new Date().toISOString()
      const auditEntry: AuditLog = {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        action: 'delete',
        transactionId: existing.id,
        receiptNo: existing.receiptNo,
        studentName: existing.studentName,
        studentNis: existing.studentNis,
        className: existing.className,
        actorName: input.actorName,
        actorRole: input.actorRole,
        previousAmount: existing.amount,
        newAmount: 0,
        reason: trimmedReason,
        createdAt: timestamp,
        acknowledged: false,
      }

      setState((prev) => {
        const remainingTxs = prev.transactions.filter((t) => t.id !== existing.id)
        const updatedStudents = prev.students.map((s) => {
          if (s.id !== existing.studentId) return s
          const nextBalance =
            existing.type === 'Setor' ? s.balance - existing.amount : s.balance + existing.amount
          const nextSavedToday =
            existing.isToday && existing.type === 'Setor'
              ? remainingTxs.some((t) => t.studentId === s.id && t.isToday && t.type === 'Setor')
              : s.savedToday
          return {
            ...s,
            balance: Math.max(0, nextBalance),
            savedToday: nextSavedToday,
          }
        })

        return {
          ...prev,
          lastSyncedAt: timestamp,
          students: updatedStudents,
          transactions: remainingTxs,
          auditLogs: [auditEntry, ...prev.auditLogs],
        }
      })

      return { ok: true }
    },
    [isDevPreviewMode, loadFromSupabase, state.students, state.transactions],
  )

  const verifyTransaction = useCallback(
    async (transactionId: string): Promise<ActionResult> => {
      if (!isDevPreviewMode) {
        const res = await rpcVerifyTransaction(transactionId)
        if (!res.ok) return { ok: false, error: res.error }
        setState((prev) => ({
          ...prev,
          lastSyncedAt: new Date().toISOString(),
          transactions: prev.transactions.map((t) => (t.id === transactionId ? res.data : t)),
        }))
        return { ok: true }
      }

      const timestamp = new Date().toISOString()
      setState((prev) => ({
        ...prev,
        lastSyncedAt: timestamp,
        transactions: prev.transactions.map((t) => (t.id === transactionId ? { ...t, status: 'Diterima' } : t)),
      }))
      return { ok: true }
    },
    [isDevPreviewMode],
  )

  const verifyClassPending = useCallback(
    async (classId: string): Promise<ActionResult<{ count: number }>> => {
      if (!isDevPreviewMode) {
        const res = await rpcVerifyClassPending(classId)
        if (!res.ok) return { ok: false, error: res.error }
        if (res.data > 0) {
          setState((prev) => ({
            ...prev,
            lastSyncedAt: new Date().toISOString(),
            transactions: prev.transactions.map((t) =>
              t.classId === classId && t.status === 'Menunggu' ? { ...t, status: 'Diterima' } : t,
            ),
          }))
        }
        return { ok: true, count: res.data }
      }

      const count = state.transactions.filter((t) => t.classId === classId && t.status === 'Menunggu').length
      if (count > 0) {
        const timestamp = new Date().toISOString()
        setState((prev) => ({
          ...prev,
          lastSyncedAt: timestamp,
          transactions: prev.transactions.map((t) =>
            t.classId === classId && t.status === 'Menunggu' ? { ...t, status: 'Diterima' } : t,
          ),
        }))
      }
      return { ok: true, count }
    },
    [isDevPreviewMode, state.transactions],
  )

  const verifyAllPending = useCallback(async (): Promise<ActionResult<{ count: number }>> => {
    if (!isDevPreviewMode) {
      const res = await rpcVerifyAllPending()
      if (!res.ok) return { ok: false, error: res.error }
      if (res.data > 0) {
        setState((prev) => ({
          ...prev,
          lastSyncedAt: new Date().toISOString(),
          transactions: prev.transactions.map((t) => (t.status === 'Menunggu' ? { ...t, status: 'Diterima' } : t)),
        }))
      }
      return { ok: true, count: res.data }
    }

    const count = state.transactions.filter((t) => t.status === 'Menunggu').length
    if (count > 0) {
      const timestamp = new Date().toISOString()
      setState((prev) => ({
        ...prev,
        lastSyncedAt: timestamp,
        transactions: prev.transactions.map((t) => (t.status === 'Menunggu' ? { ...t, status: 'Diterima' } : t)),
      }))
    }
    return { ok: true, count }
  }, [isDevPreviewMode, state.transactions])

  const acknowledgeAudit = useCallback(
    async (auditId: string): Promise<ActionResult> => {
      if (!isDevPreviewMode) {
        const res = await rpcAcknowledgeAudit(auditId)
        if (!res.ok) return { ok: false, error: res.error }
        setState((prev) => ({
          ...prev,
          auditLogs: prev.auditLogs.map((a) => (a.id === auditId ? res.data : a)),
        }))
        return { ok: true }
      }

      setState((prev) => ({
        ...prev,
        auditLogs: prev.auditLogs.map((a) => (a.id === auditId ? { ...a, acknowledged: true } : a)),
      }))
      return { ok: true }
    },
    [isDevPreviewMode],
  )

  const acknowledgeAllAudits = useCallback(async (): Promise<ActionResult> => {
    if (!isDevPreviewMode) {
      const res = await rpcAcknowledgeAllAudits()
      if (!res.ok) return { ok: false, error: res.error }
      setState((prev) => ({
        ...prev,
        auditLogs: prev.auditLogs.map((a) => ({ ...a, acknowledged: true })),
      }))
      return { ok: true }
    }

    setState((prev) => ({
      ...prev,
      auditLogs: prev.auditLogs.map((a) => ({ ...a, acknowledged: true })),
    }))
    return { ok: true }
  }, [isDevPreviewMode])

  const addStudent = useCallback(
    async (input: AddStudentInput): Promise<ActionResult<{ student: Student }>> => {
      const cleanNis = input.nis.trim()
      const cleanName = input.name.trim()
      if (!/^\d{4,10}$/.test(cleanNis)) return { ok: false, error: 'NIS harus terdiri dari 4–10 angka.' }
      if (cleanName.length < 2) return { ok: false, error: 'Nama siswa wajib diisi.' }

      const safeBalance =
        Number.isFinite(input.initialBalance) && input.initialBalance > 0
          ? Math.round(input.initialBalance)
          : 0

      if (!isDevPreviewMode) {
        const res = await rpcAddStudent({
          nis: cleanNis,
          name: cleanName,
          classId: input.classId,
          parentName: input.parentName,
          parentPhone: input.parentPhone,
          initialBalance: safeBalance,
          status: input.status,
        })
        if (!res.ok) return { ok: false, error: res.error }

        if (safeBalance > 0) {
          await loadFromSupabase({ silent: true })
        } else {
          setState((prev) => ({
            ...prev,
            lastSyncedAt: new Date().toISOString(),
            students: [res.data, ...prev.students],
          }))
        }
        return { ok: true, student: res.data }
      }

      if (state.students.some((s) => s.nis === cleanNis)) {
        return { ok: false, error: `NIS ${cleanNis} sudah terdaftar.` }
      }
      const cls = state.classes.find((c) => c.id === input.classId)
      if (!cls) return { ok: false, error: 'Kelas tidak valid.' }

      const todayWib = getTodayWib()
      const newStudent: Student = {
        id: `s-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        nis: cleanNis,
        name: cleanName,
        classId: cls.id,
        className: cls.name,
        balance: safeBalance,
        parentName: input.parentName.trim() || 'Wali Murid',
        parentPhone: input.parentPhone.trim() || '-',
        active: true,
        savedToday: safeBalance > 0,
      }

      const actorName = input.actorName ?? 'Admin Tata Usaha'
      const actorRole = input.actorRole ?? 'Admin TU'
      const status = input.status ?? (actorRole === 'Admin TU' ? 'Diterima' : 'Menunggu')
      const timestamp = combineDateWithCurrentTimeIso(todayWib)

      setState((prev) => ({
        ...prev,
        lastSyncedAt: new Date().toISOString(),
        students: [newStudent, ...prev.students],
        transactions:
          newStudent.balance > 0
            ? [
                {
                  id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 5)}-init`,
                  receiptNo: makeNextReceiptNo(prev.transactions, todayWib),
                  studentId: newStudent.id,
                  studentName: newStudent.name,
                  studentNis: newStudent.nis,
                  classId: cls.id,
                  className: cls.name,
                  type: 'Setor',
                  amount: newStudent.balance,
                  edited: false,
                  actorName,
                  actorRole,
                  status,
                  note: 'Saldo awal pendaftaran',
                  transactionDate: todayWib,
                  createdAt: timestamp,
                  isToday: true,
                },
                ...prev.transactions,
              ]
            : prev.transactions,
      }))

      return { ok: true, student: newStudent }
    },
    [isDevPreviewMode, loadFromSupabase, state.classes, state.students],
  )

  const updateStudent = useCallback(
    async (input: UpdateStudentInput): Promise<ActionResult<{ student: Student }>> => {
      const cleanNis = input.nis.trim()
      const cleanName = input.name.trim()
      if (!/^\d{4,10}$/.test(cleanNis)) return { ok: false, error: 'NIS harus terdiri dari 4–10 angka.' }
      if (cleanName.length < 2) return { ok: false, error: 'Nama siswa wajib diisi minimal 2 karakter.' }

      if (!isDevPreviewMode) {
        const res = await rpcUpdateStudent({
          id: input.id,
          nis: cleanNis,
          name: cleanName,
          classId: input.classId,
          parentName: input.parentName,
          parentPhone: input.parentPhone,
          active: input.active,
        })
        if (!res.ok) return { ok: false, error: res.error }

        const updated = res.data
        setState((prev) => ({
          ...prev,
          lastSyncedAt: new Date().toISOString(),
          students: prev.students.map((s) => (s.id === input.id ? updated : s)),
          transactions: prev.transactions.map((t) =>
            t.studentId === input.id
              ? { ...t, studentName: updated.name, studentNis: updated.nis }
              : t,
          ),
        }))
        return { ok: true, student: updated }
      }

      const existing = state.students.find((s) => s.id === input.id)
      if (!existing) return { ok: false, error: 'Data siswa tidak ditemukan.' }
      if (state.students.some((s) => s.id !== input.id && s.nis === cleanNis)) {
        return { ok: false, error: `NIS ${cleanNis} sudah digunakan siswa lain.` }
      }
      const cls = state.classes.find((c) => c.id === input.classId)
      if (!cls) return { ok: false, error: 'Kelas tidak valid.' }

      const updatedStudent: Student = {
        ...existing,
        nis: cleanNis,
        name: cleanName,
        classId: cls.id,
        className: input.active ? cls.name : 'Alumni',
        parentName: input.parentName.trim() || 'Wali Murid',
        parentPhone: input.parentPhone.trim() || '-',
        active: input.active,
      }

      const timestamp = new Date().toISOString()
      setState((prev) => ({
        ...prev,
        lastSyncedAt: timestamp,
        students: prev.students.map((s) => (s.id === input.id ? updatedStudent : s)),
        transactions: prev.transactions.map((t) =>
          t.studentId === input.id
            ? { ...t, studentName: updatedStudent.name, studentNis: updatedStudent.nis }
            : t,
        ),
      }))

      return { ok: true, student: updatedStudent }
    },
    [isDevPreviewMode, state.classes, state.students],
  )

  const deleteStudent = useCallback(
    async (studentId: string): Promise<ActionResult<{ student: Student; removedTxCount: number }>> => {
      if (!isDevPreviewMode) {
        const res = await rpcDeleteStudent(studentId)
        if (!res.ok) return { ok: false, error: res.error }

        setState((prev) => ({
          ...prev,
          lastSyncedAt: new Date().toISOString(),
          students: prev.students.filter((s) => s.id !== studentId),
          transactions: prev.transactions.filter((t) => t.studentId !== studentId),
        }))
        return { ok: true, student: res.data.student, removedTxCount: res.data.removedTxCount }
      }

      const existing = state.students.find((s) => s.id === studentId)
      if (!existing) return { ok: false, error: 'Data siswa tidak ditemukan.' }
      const removedTxCount = state.transactions.filter((t) => t.studentId === studentId).length
      const timestamp = new Date().toISOString()

      setState((prev) => ({
        ...prev,
        lastSyncedAt: timestamp,
        students: prev.students.filter((s) => s.id !== studentId),
        transactions: prev.transactions.filter((t) => t.studentId !== studentId),
      }))

      return { ok: true, student: existing, removedTxCount }
    },
    [isDevPreviewMode, state.students, state.transactions],
  )

  const addTeacherClass = useCallback(
    async (
      input: SaveTeacherInput,
    ): Promise<ActionResult<{ teacher: Teacher; schoolClass: SchoolClass }>> => {
      const cleanTeacherName = input.teacherName.trim()
      const cleanClassName = input.className.trim().toUpperCase()
      if (cleanTeacherName.length < 2) {
        return { ok: false, error: 'Nama wali kelas wajib diisi minimal 2 karakter.' }
      }
      if (!cleanClassName) {
        return { ok: false, error: 'Nama kelas wajib diisi (contoh: 1C atau 7A).' }
      }
      if (!Number.isFinite(input.grade) || input.grade < 1 || input.grade > 12) {
        return { ok: false, error: 'Tingkat kelas harus antara 1 sampai 12.' }
      }

      if (!isDevPreviewMode) {
        const res = await rpcAddTeacherClass({
          className: cleanClassName,
          grade: input.grade,
          room: input.room,
          teacherName: cleanTeacherName,
          teacherShortName: input.teacherShortName,
          phone: input.phone,
        })
        if (!res.ok) return { ok: false, error: res.error }

        setState((prev) => ({
          ...prev,
          lastSyncedAt: new Date().toISOString(),
          classes: [...prev.classes, res.data.schoolClass],
          teachers: [...prev.teachers, res.data.teacher],
        }))
        return { ok: true, teacher: res.data.teacher, schoolClass: res.data.schoolClass }
      }

      if (state.classes.some((c) => c.name.toLowerCase() === cleanClassName.toLowerCase())) {
        return { ok: false, error: `Kelas ${cleanClassName} sudah terdaftar.` }
      }

      const cleanRoom = input.room.trim() || `R. ${input.grade}0${state.classes.length + 1}`
      const cleanPhone = input.phone.trim() || '-'
      const cleanShortName = input.teacherShortName.trim() || deriveShortName(cleanTeacherName)
      const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 4)}`
      const classId = cleanClassName.replace(/\s+/g, '-')
      const uniqueClassId = state.classes.some((c) => c.id === classId) ? `${classId}-${suffix}` : classId
      const teacherId = `t-${suffix}`

      const newTeacher: Teacher = {
        id: teacherId,
        name: cleanTeacherName,
        shortName: cleanShortName,
        phone: cleanPhone,
        classId: uniqueClassId,
        className: cleanClassName,
      }
      const newClass: SchoolClass = {
        id: uniqueClassId,
        name: cleanClassName,
        grade: Math.round(input.grade),
        teacherId,
        teacherName: cleanTeacherName,
        teacherShortName: cleanShortName,
        room: cleanRoom,
      }

      setState((prev) => ({
        ...prev,
        lastSyncedAt: new Date().toISOString(),
        classes: [...prev.classes, newClass],
        teachers: [...prev.teachers, newTeacher],
      }))

      return { ok: true, teacher: newTeacher, schoolClass: newClass }
    },
    [isDevPreviewMode, state.classes],
  )

  const updateTeacherClass = useCallback(
    async (
      teacherId: string | null,
      classId: string,
      input: SaveTeacherInput,
    ): Promise<ActionResult<{ teacher: Teacher; schoolClass: SchoolClass }>> => {
      const cleanTeacherName = input.teacherName.trim()
      const cleanClassName = input.className.trim().toUpperCase()
      if (cleanTeacherName.length < 2) {
        return { ok: false, error: 'Nama wali kelas wajib diisi minimal 2 karakter.' }
      }
      if (!cleanClassName) {
        return { ok: false, error: 'Nama kelas wajib diisi.' }
      }
      if (!Number.isFinite(input.grade) || input.grade < 1 || input.grade > 12) {
        return { ok: false, error: 'Tingkat kelas harus antara 1 sampai 12.' }
      }

      if (!isDevPreviewMode) {
        const res = await rpcUpdateTeacherClass({
          teacherId,
          classId,
          className: cleanClassName,
          grade: input.grade,
          room: input.room,
          teacherName: cleanTeacherName,
          teacherShortName: input.teacherShortName,
          phone: input.phone,
        })
        if (!res.ok) return { ok: false, error: res.error }

        const { teacher: savedTeacher, schoolClass: savedClass } = res.data
        setState((prev) => {
          const hasTeacher = prev.teachers.some((t) => t.id === savedTeacher.id)
          return {
            ...prev,
            lastSyncedAt: new Date().toISOString(),
            classes: prev.classes.map((c) => (c.id === classId ? savedClass : c)),
            teachers: hasTeacher
              ? prev.teachers.map((t) => (t.id === savedTeacher.id ? savedTeacher : t))
              : [...prev.teachers, savedTeacher],
            students: prev.students.map((s) =>
              s.active && s.classId === classId ? { ...s, className: savedClass.name } : s,
            ),
            transactions: prev.transactions.map((tx) =>
              tx.classId === classId ? { ...tx, className: savedClass.name } : tx,
            ),
          }
        })
        return { ok: true, teacher: savedTeacher, schoolClass: savedClass }
      }

      const existingClass = state.classes.find((c) => c.id === classId)
      if (!existingClass) return { ok: false, error: 'Data kelas tidak ditemukan.' }
      if (state.classes.some((c) => c.id !== classId && c.name.toLowerCase() === cleanClassName.toLowerCase())) {
        return { ok: false, error: `Nama kelas ${cleanClassName} sudah digunakan kelas lain.` }
      }

      const cleanRoom = input.room.trim() || existingClass.room
      const cleanPhone = input.phone.trim() || '-'
      const cleanShortName = input.teacherShortName.trim() || deriveShortName(cleanTeacherName)
      const existingTeacher = teacherId ? state.teachers.find((t) => t.id === teacherId) : undefined
      const resolvedTeacherId =
        existingTeacher?.id ?? `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 4)}`

      const savedTeacher: Teacher = {
        id: resolvedTeacherId,
        name: cleanTeacherName,
        shortName: cleanShortName,
        phone: cleanPhone,
        classId: existingClass.id,
        className: cleanClassName,
      }
      const savedClass: SchoolClass = {
        ...existingClass,
        name: cleanClassName,
        grade: Math.round(input.grade),
        teacherId: resolvedTeacherId,
        teacherName: cleanTeacherName,
        teacherShortName: cleanShortName,
        room: cleanRoom,
      }

      const timestamp = new Date().toISOString()
      setState((prev) => {
        const hasTeacher = prev.teachers.some((t) => t.id === resolvedTeacherId)
        return {
          ...prev,
          lastSyncedAt: timestamp,
          classes: prev.classes.map((c) => (c.id === classId ? savedClass : c)),
          teachers: hasTeacher
            ? prev.teachers.map((t) => (t.id === resolvedTeacherId ? savedTeacher : t))
            : [...prev.teachers, savedTeacher],
          students: prev.students.map((s) =>
            s.active && s.classId === classId ? { ...s, className: cleanClassName } : s,
          ),
          transactions: prev.transactions.map((tx) =>
            tx.classId === classId ? { ...tx, className: cleanClassName } : tx,
          ),
        }
      })

      return { ok: true, teacher: savedTeacher, schoolClass: savedClass }
    },
    [isDevPreviewMode, state.classes, state.teachers],
  )

  const deleteTeacher = useCallback(
    async (teacherId: string): Promise<ActionResult> => {
      if (!isDevPreviewMode) {
        const res = await rpcDeleteTeacher(teacherId)
        if (!res.ok) return { ok: false, error: res.error }

        setState((prev) => ({
          ...prev,
          lastSyncedAt: new Date().toISOString(),
          teachers: prev.teachers.filter((t) => t.id !== teacherId),
          classes: prev.classes.map((c) =>
            c.teacherId === teacherId
              ? { ...c, teacherId: '', teacherName: 'Belum ditugaskan', teacherShortName: 'Belum ada' }
              : c,
          ),
        }))
        return { ok: true }
      }

      if (!state.teachers.some((t) => t.id === teacherId)) {
        return { ok: false, error: 'Data wali kelas tidak ditemukan.' }
      }
      setState((prev) => ({
        ...prev,
        lastSyncedAt: new Date().toISOString(),
        teachers: prev.teachers.filter((t) => t.id !== teacherId),
        classes: prev.classes.map((c) =>
          c.teacherId === teacherId
            ? { ...c, teacherId: '', teacherName: 'Belum ditugaskan', teacherShortName: 'Belum ada' }
            : c,
        ),
      }))
      return { ok: true }
    },
    [isDevPreviewMode, state.teachers],
  )

  const deleteEmptyClass = useCallback(
    async (classId: string): Promise<ActionResult> => {
      if (!isDevPreviewMode) {
        const res = await rpcDeleteEmptyClass(classId)
        if (!res.ok) return { ok: false, error: res.error }

        setState((prev) => {
          const nextClasses = prev.classes.filter((c) => c.id !== classId)
          return {
            ...prev,
            lastSyncedAt: new Date().toISOString(),
            classes: nextClasses,
            teachers: prev.teachers.filter((t) => t.classId !== classId),
            activeTeacherClassId:
              prev.activeTeacherClassId === classId
                ? (nextClasses[0]?.id ?? '')
                : prev.activeTeacherClassId,
          }
        })
        return { ok: true }
      }

      const existing = state.classes.find((c) => c.id === classId)
      if (!existing) return { ok: false, error: 'Data kelas tidak ditemukan.' }
      const activeCount = state.students.filter((s) => s.active && s.classId === classId).length
      if (activeCount > 0) {
        return {
          ok: false,
          error: `Kelas ${existing.name} masih memiliki ${activeCount} siswa aktif. Pindahkan siswa terlebih dahulu.`,
        }
      }
      if (state.classes.length <= 1) {
        return { ok: false, error: 'Minimal harus terdapat 1 kelas aktif.' }
      }

      setState((prev) => {
        const nextClasses = prev.classes.filter((c) => c.id !== classId)
        return {
          ...prev,
          lastSyncedAt: new Date().toISOString(),
          classes: nextClasses,
          teachers: prev.teachers.filter((t) => t.classId !== classId),
          activeTeacherClassId:
            prev.activeTeacherClassId === classId
              ? (nextClasses[0]?.id ?? '')
              : prev.activeTeacherClassId,
        }
      })

      return { ok: true }
    },
    [isDevPreviewMode, state.classes, state.students],
  )

  const runBatchPromotion = useCallback(
    async (
      mapping: Record<string, string | 'ALUMNI'>,
    ): Promise<ActionResult<{ affectedCount: number }>> => {
      if (!isDevPreviewMode) {
        const res = await rpcRunBatchPromotion(mapping)
        if (!res.ok) return { ok: false, error: res.error }
        await loadFromSupabase({ silent: true })
        return { ok: true, affectedCount: res.data.affectedCount }
      }

      const affected = state.students.filter((s) => {
        if (!s.active) return false
        const target = mapping[s.classId]
        return Boolean(target && target !== s.classId)
      }).length
      const timestamp = new Date().toISOString()
      const nextYearStart = parseInt(state.academicYear.match(/\d{4}/)?.[0] ?? '2026', 10) + 1
      const nextAcademicYear = `TA ${nextYearStart}/${nextYearStart + 1}`

      setState((prev) => {
        const classById = new Map(prev.classes.map((c) => [c.id, c]))
        const updatedStudents = prev.students.map((s) => {
          if (!s.active) return s
          const target = mapping[s.classId]
          if (!target || target === s.classId) return s
          if (target === 'ALUMNI') return { ...s, active: false, className: 'Alumni' }
          const targetClass = classById.get(target)
          if (!targetClass) return s
          return { ...s, classId: targetClass.id, className: targetClass.name }
        })

        return {
          ...prev,
          academicYear: affected > 0 ? nextAcademicYear : prev.academicYear,
          lastSyncedAt: timestamp,
          students: updatedStudents,
        }
      })

      return { ok: true, affectedCount: affected }
    },
    [isDevPreviewMode, loadFromSupabase, state.academicYear, state.students],
  )

  const addBankDeposit = useCallback(
    async (input: SaveBankDepositInput): Promise<ActionResult<{ deposit: BankDeposit }>> => {
      const cleanMonth = input.monthKey.trim()
      const cleanDate = input.depositDate.trim()
      const cleanBank = input.bankName.trim()
      const cleanAmount = Math.round(input.amount)

      if (!/^\d{4}-\d{2}$/.test(cleanMonth)) {
        return { ok: false, error: 'Bulan tabungan tidak valid (format YYYY-MM).' }
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
        return { ok: false, error: 'Tanggal setor ke bank wajib diisi.' }
      }
      if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
        return { ok: false, error: 'Nominal setoran ke bank harus lebih dari Rp 0.' }
      }
      if (cleanBank.length < 2) {
        return { ok: false, error: 'Nama bank tujuan wajib diisi.' }
      }

      const actorName = input.actorName?.trim() || profile?.displayName || 'Admin Tata Usaha'

      if (!isDevPreviewMode) {
        const res = await dbAddBankDeposit({
          monthKey: cleanMonth,
          depositDate: cleanDate,
          amount: cleanAmount,
          bankName: cleanBank,
          accountNumber: input.accountNumber,
          referenceNo: input.referenceNo,
          note: input.note,
          actorName,
        })
        if (!res.ok) return { ok: false, error: res.error }

        setState((prev) => ({
          ...prev,
          lastSyncedAt: new Date().toISOString(),
          bankDeposits: [res.data, ...prev.bankDeposits],
        }))
        return { ok: true, deposit: res.data }
      }

      const timestamp = new Date().toISOString()
      const deposit: BankDeposit = {
        id: `bd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        monthKey: cleanMonth,
        depositDate: cleanDate,
        amount: cleanAmount,
        bankName: cleanBank,
        accountNumber: input.accountNumber?.trim() || undefined,
        referenceNo: input.referenceNo?.trim() || undefined,
        note: input.note?.trim() || undefined,
        actorName,
        createdAt: timestamp,
      }

      setState((prev) => ({
        ...prev,
        lastSyncedAt: timestamp,
        bankDeposits: [deposit, ...prev.bankDeposits],
      }))

      return { ok: true, deposit }
    },
    [isDevPreviewMode, profile?.displayName],
  )

  const updateBankDeposit = useCallback(
    async (
      id: string,
      input: SaveBankDepositInput,
    ): Promise<ActionResult<{ deposit: BankDeposit }>> => {
      const cleanMonth = input.monthKey.trim()
      const cleanDate = input.depositDate.trim()
      const cleanBank = input.bankName.trim()
      const cleanAmount = Math.round(input.amount)

      if (!/^\d{4}-\d{2}$/.test(cleanMonth)) {
        return { ok: false, error: 'Bulan tabungan tidak valid (format YYYY-MM).' }
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
        return { ok: false, error: 'Tanggal setor ke bank wajib diisi.' }
      }
      if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
        return { ok: false, error: 'Nominal setoran ke bank harus lebih dari Rp 0.' }
      }
      if (cleanBank.length < 2) {
        return { ok: false, error: 'Nama bank tujuan wajib diisi.' }
      }

      const existing = state.bankDeposits.find((b) => b.id === id)
      if (!existing) return { ok: false, error: 'Data setoran bank tidak ditemukan.' }

      const actorName = input.actorName?.trim() || existing.actorName

      if (!isDevPreviewMode) {
        const res = await dbUpdateBankDeposit(id, {
          monthKey: cleanMonth,
          depositDate: cleanDate,
          amount: cleanAmount,
          bankName: cleanBank,
          accountNumber: input.accountNumber,
          referenceNo: input.referenceNo,
          note: input.note,
          actorName,
        })
        if (!res.ok) return { ok: false, error: res.error }

        setState((prev) => ({
          ...prev,
          lastSyncedAt: new Date().toISOString(),
          bankDeposits: prev.bankDeposits.map((b) => (b.id === id ? res.data : b)),
        }))
        return { ok: true, deposit: res.data }
      }

      const timestamp = new Date().toISOString()
      const updated: BankDeposit = {
        ...existing,
        monthKey: cleanMonth,
        depositDate: cleanDate,
        amount: cleanAmount,
        bankName: cleanBank,
        accountNumber: input.accountNumber?.trim() || undefined,
        referenceNo: input.referenceNo?.trim() || undefined,
        note: input.note?.trim() || undefined,
        actorName,
        updatedAt: timestamp,
      }

      setState((prev) => ({
        ...prev,
        lastSyncedAt: timestamp,
        bankDeposits: prev.bankDeposits.map((b) => (b.id === id ? updated : b)),
      }))

      return { ok: true, deposit: updated }
    },
    [isDevPreviewMode, state.bankDeposits],
  )

  const deleteBankDeposit = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (!isDevPreviewMode) {
        const res = await dbDeleteBankDeposit(id)
        if (!res.ok) return { ok: false, error: res.error }

        setState((prev) => ({
          ...prev,
          lastSyncedAt: new Date().toISOString(),
          bankDeposits: prev.bankDeposits.filter((b) => b.id !== id),
        }))
        return { ok: true }
      }

      if (!state.bankDeposits.some((b) => b.id === id)) {
        return { ok: false, error: 'Data setoran bank tidak ditemukan.' }
      }
      setState((prev) => ({
        ...prev,
        lastSyncedAt: new Date().toISOString(),
        bankDeposits: prev.bankDeposits.filter((b) => b.id !== id),
      }))
      return { ok: true }
    },
    [isDevPreviewMode, state.bankDeposits],
  )

  const setActiveTeacherClass = useCallback((classId: string) => {
    setState((prev) => ({ ...prev, activeTeacherClassId: classId }))
  }, [])

  const resetDemoData = useCallback(() => {
    if (!isDevPreviewMode) return
    const fresh = createInitialState()
    setState(fresh)
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      // Ignore
    }
  }, [isDevPreviewMode])

  const derived = useMemo(() => {
    let totalSchoolBalance = 0
    for (const s of state.students) {
      if (s.active) totalSchoolBalance += s.balance
    }

    let todayDeposits = 0
    let todayWithdrawals = 0
    let todayWithdrawalCount = 0
    let pendingCashAmount = 0
    const pendingTransactions: Transaction[] = []
    const activeClasses = new Set<string>()

    for (const t of state.transactions) {
      if (t.isToday) {
        if (t.type === 'Setor') {
          todayDeposits += t.amount
          activeClasses.add(t.classId)
        } else {
          todayWithdrawals += t.amount
          todayWithdrawalCount += 1
        }
      }
      if (t.status === 'Menunggu') {
        pendingCashAmount += t.amount
        pendingTransactions.push(t)
      }
    }

    const unreadAuditCount = state.auditLogs.reduce((acc, a) => acc + (a.acknowledged ? 0 : 1), 0)
    const totalBankDeposited = state.bankDeposits.reduce((acc, b) => acc + b.amount, 0)

    return {
      totalSchoolBalance,
      todayDeposits,
      todayWithdrawals,
      todayWithdrawalCount,
      activeClassCountToday: Math.max(activeClasses.size, 0),
      pendingCashAmount,
      pendingTransactions,
      unreadAuditCount,
      totalBankDeposited,
    }
  }, [state.students, state.transactions, state.auditLogs, state.bankDeposits])

  const value = useMemo<SavingsContextValue>(
    () => ({
      state,
      backendMode,
      loading,
      refreshing,
      hasSynced,
      error,
      refresh,
      ...derived,
      recordTransaction,
      recordBulkDeposits,
      editTransaction,
      deleteTransaction,
      verifyTransaction,
      verifyClassPending,
      verifyAllPending,
      acknowledgeAudit,
      acknowledgeAllAudits,
      addStudent,
      updateStudent,
      deleteStudent,
      addTeacherClass,
      updateTeacherClass,
      deleteTeacher,
      deleteEmptyClass,
      addBankDeposit,
      updateBankDeposit,
      deleteBankDeposit,
      runBatchPromotion,
      setActiveTeacherClass,
      resetDemoData,
    }),
    [
      state,
      backendMode,
      loading,
      refreshing,
      hasSynced,
      error,
      refresh,
      derived,
      recordTransaction,
      recordBulkDeposits,
      editTransaction,
      deleteTransaction,
      verifyTransaction,
      verifyClassPending,
      verifyAllPending,
      acknowledgeAudit,
      acknowledgeAllAudits,
      addStudent,
      updateStudent,
      deleteStudent,
      addTeacherClass,
      updateTeacherClass,
      deleteTeacher,
      deleteEmptyClass,
      addBankDeposit,
      updateBankDeposit,
      deleteBankDeposit,
      runBatchPromotion,
      setActiveTeacherClass,
      resetDemoData,
    ],
  )

  return <SavingsContext.Provider value={value}>{children}</SavingsContext.Provider>
}

export function useSavings(): SavingsContextValue {
  const ctx = useContext(SavingsContext)
  if (!ctx) throw new Error('useSavings must be used within SavingsProvider')
  return ctx
}
