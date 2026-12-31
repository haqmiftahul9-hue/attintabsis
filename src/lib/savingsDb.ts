import { getTodayWib } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import type { UserRole } from '@/context/AuthContext'
import type {
  AuditAction,
  AuditLog,
  BankDeposit,
  SchoolClass,
  Student,
  Teacher,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '@/types/savings'

const PAGE_BATCH_SIZE = 1000

export interface DbOk<T = undefined> {
  ok: true
  data: T
}

export interface DbErr {
  ok: false
  error: string
  code?: string
}

export type DbResult<T = undefined> = DbOk<T> | DbErr

export interface AppSettingsRow {
  school_name: string
  academic_year: string
  last_synced_at: string
}

export interface ClassRow {
  id: string
  name: string
  grade: number
  teacher_id: string | null
  teacher_name: string
  teacher_short_name: string
  room: string
}

export interface TeacherRow {
  id: string
  name: string
  short_name: string
  phone: string
  class_id: string
  class_name: string
}

export interface StudentRow {
  id: string
  nis: string
  name: string
  class_id: string
  class_name: string
  balance: number | string
  parent_name: string
  parent_phone: string
  active: boolean
  saved_today?: boolean
}

export interface TransactionRow {
  id: string
  receipt_no: string
  student_id: string
  student_name: string
  student_nis: string
  class_id: string
  class_name: string
  type: TransactionType
  amount: number | string
  original_amount: number | string | null
  edited: boolean
  edit_reason: string | null
  actor_name: string
  actor_role: 'Wali Kelas' | 'Admin TU'
  status: TransactionStatus
  note: string | null
  transaction_date: string
  created_at: string
  is_today?: boolean
}

export interface AuditLogRow {
  id: string
  action: AuditAction
  transaction_id: string
  receipt_no: string
  student_name: string
  student_nis: string
  class_name: string
  actor_name: string
  actor_role: 'Wali Kelas' | 'Admin TU'
  previous_amount: number | string
  new_amount: number | string
  reason: string
  created_at: string
  acknowledged: boolean
}

export interface BankDepositRow {
  id: string
  month_key: string
  deposit_date: string
  amount: number | string
  bank_name: string
  account_number: string | null
  reference_no: string | null
  note: string | null
  actor_name: string
  created_at: string
  updated_at: string | null
}

export interface SavingsSnapshot {
  academicYear: string
  lastSyncedAt: string
  classes: SchoolClass[]
  teachers: Teacher[]
  students: Student[]
  transactions: Transaction[]
  auditLogs: AuditLog[]
  bankDeposits: BankDeposit[]
}

export function mapClassRow(r: ClassRow): SchoolClass {
  return {
    id: r.id,
    name: r.name,
    grade: Number(r.grade),
    teacherId: r.teacher_id ?? '',
    teacherName: r.teacher_name,
    teacherShortName: r.teacher_short_name,
    room: r.room,
  }
}

export function mapTeacherRow(r: TeacherRow): Teacher {
  return {
    id: r.id,
    name: r.name,
    shortName: r.short_name,
    phone: r.phone,
    classId: r.class_id,
    className: r.class_name,
  }
}

export function mapStudentRow(r: StudentRow, savedTodayOverride?: boolean): Student {
  return {
    id: r.id,
    nis: r.nis,
    name: r.name,
    classId: r.class_id,
    className: r.class_name,
    balance: Number(r.balance ?? 0),
    parentName: r.parent_name,
    parentPhone: r.parent_phone,
    active: Boolean(r.active),
    savedToday: savedTodayOverride !== undefined ? savedTodayOverride : Boolean(r.saved_today),
  }
}

export function compareTransactionsDesc(a: Transaction, b: Transaction): number {
  const da = a.transactionDate || a.createdAt.slice(0, 10)
  const db = b.transactionDate || b.createdAt.slice(0, 10)
  if (da !== db) return da < db ? 1 : -1
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1
  if (a.id !== b.id) return a.id < b.id ? 1 : -1
  return 0
}

function buildSavedTodaySet(txs: Transaction[], todayWib: string): Set<string> {
  const set = new Set<string>()
  for (const tx of txs) {
    if (tx.type === 'Setor' && (tx.transactionDate || tx.createdAt.slice(0, 10)) === todayWib) {
      set.add(tx.studentId)
    }
  }
  return set
}

function mergeTransactionsUnique(groups: Transaction[][]): Transaction[] {
  const map = new Map<string, Transaction>()
  for (const list of groups) {
    for (const tx of list) {
      map.set(tx.id, tx)
    }
  }
  return Array.from(map.values()).sort(compareTransactionsDesc)
}

export function mapTransactionRow(r: TransactionRow, todayWib = getTodayWib()): Transaction {
  const txDate = r.transaction_date
  return {
    id: r.id,
    receiptNo: r.receipt_no,
    studentId: r.student_id,
    studentName: r.student_name,
    studentNis: r.student_nis,
    classId: r.class_id,
    className: r.class_name,
    type: r.type,
    amount: Number(r.amount ?? 0),
    originalAmount: r.original_amount !== null && r.original_amount !== undefined ? Number(r.original_amount) : undefined,
    edited: Boolean(r.edited),
    editReason: r.edit_reason ?? undefined,
    actorName: r.actor_name,
    actorRole: r.actor_role,
    status: r.status,
    note: r.note ?? undefined,
    transactionDate: txDate,
    createdAt: r.created_at,
    isToday: typeof r.is_today === 'boolean' ? r.is_today : txDate === todayWib,
  }
}

export function mapAuditLogRow(r: AuditLogRow): AuditLog {
  return {
    id: r.id,
    action: r.action,
    transactionId: r.transaction_id,
    receiptNo: r.receipt_no,
    studentName: r.student_name,
    studentNis: r.student_nis,
    className: r.class_name,
    actorName: r.actor_name,
    actorRole: r.actor_role,
    previousAmount: Number(r.previous_amount ?? 0),
    newAmount: Number(r.new_amount ?? 0),
    reason: r.reason,
    createdAt: r.created_at,
    acknowledged: Boolean(r.acknowledged),
  }
}

export function mapBankDepositRow(r: BankDepositRow): BankDeposit {
  return {
    id: r.id,
    monthKey: r.month_key,
    depositDate: r.deposit_date,
    amount: Number(r.amount ?? 0),
    bankName: r.bank_name,
    accountNumber: r.account_number ?? undefined,
    referenceNo: r.reference_no ?? undefined,
    note: r.note ?? undefined,
    actorName: r.actor_name,
    createdAt: r.created_at,
    updatedAt: r.updated_at ?? undefined,
  }
}

function formatDbError(err: unknown, fallback: string): DbErr {
  if (!err || typeof err !== 'object') {
    return { ok: false, error: fallback }
  }
  const pgErr = err as { code?: string; message?: string; details?: string; hint?: string }
  const code = pgErr.code
  const message = typeof pgErr.message === 'string' ? pgErr.message.trim() : ''

  if (code === 'PGRST205' || /Could not find the table/i.test(message)) {
    return {
      ok: false,
      code,
      error: 'Tabel database belum tersedia di Supabase. Jalankan file supabase/schema.sql di SQL Editor terlebih dahulu.',
    }
  }
  if (code === 'PGRST202' || /Could not find the function/i.test(message)) {
    return {
      ok: false,
      code,
      error: 'Fungsi RPC database belum tersedia di Supabase. Jalankan file supabase/schema.sql di SQL Editor terlebih dahulu.',
    }
  }
  if (code === '42501') {
    return {
      ok: false,
      code,
      error: message && !/permission denied for/i.test(message)
        ? message
        : 'Akses ditolak. Pastikan schema.sql sudah dijalankan dan akun Anda memiliki hak akses yang sesuai.',
    }
  }
  if (message) {
    return { ok: false, code, error: message }
  }
  return { ok: false, code, error: fallback }
}

/**
 * Mengambil seluruh baris tabel secara paralel per 1.000 baris (batch 0 dengan
 * count: 'exact', lalu seluruh sisa halaman diambil serentak via Promise.all)
 * agar tidak memblokir loading dengan loop berurutan.
 */
async function fetchAllRows<T>(
  table: string,
  selectColumns: string,
  orders: Array<{ column: string; ascending: boolean }>,
): Promise<DbResult<T[]>> {
  if (!supabase) {
    return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  }

  let firstQuery = supabase.from(table).select(selectColumns, { count: 'exact' })
  for (const ord of orders) {
    firstQuery = firstQuery.order(ord.column, { ascending: ord.ascending })
  }
  const { data: firstData, error: firstError, count } = await firstQuery.range(0, PAGE_BATCH_SIZE - 1)
  if (firstError) {
    return formatDbError(firstError, `Gagal memuat data dari ${table}.`)
  }

  const firstBatch = (firstData ?? []) as unknown as T[]
  if (firstBatch.length < PAGE_BATCH_SIZE) {
    return { ok: true, data: firstBatch }
  }

  const totalCount = typeof count === 'number' && count > firstBatch.length ? count : null
  if (totalCount !== null) {
    const remainingStarts: number[] = []
    for (let from = PAGE_BATCH_SIZE; from < totalCount; from += PAGE_BATCH_SIZE) {
      remainingStarts.push(from)
    }

    const client = supabase
    const restResults = await Promise.all(
      remainingStarts.map(async (from) => {
        let query = client.from(table).select(selectColumns)
        for (const ord of orders) {
          query = query.order(ord.column, { ascending: ord.ascending })
        }
        const { data, error } = await query.range(from, from + PAGE_BATCH_SIZE - 1)
        if (error) {
          return formatDbError(error, `Gagal memuat data dari ${table}.`)
        }
        return { ok: true as const, data: (data ?? []) as unknown as T[] }
      }),
    )

    const all = [...firstBatch]
    for (const res of restResults) {
      if (!res.ok) return res
      all.push(...res.data)
    }
    return { ok: true, data: all }
  }

  // Fallback jika header count tidak tersedia
  const all = [...firstBatch]
  let from = PAGE_BATCH_SIZE
  while (true) {
    let query = supabase.from(table).select(selectColumns)
    for (const ord of orders) {
      query = query.order(ord.column, { ascending: ord.ascending })
    }
    const { data, error } = await query.range(from, from + PAGE_BATCH_SIZE - 1)
    if (error) {
      return formatDbError(error, `Gagal memuat data dari ${table}.`)
    }
    const batch = (data ?? []) as unknown as T[]
    all.push(...batch)
    if (batch.length < PAGE_BATCH_SIZE) break
    from += PAGE_BATCH_SIZE
  }
  return { ok: true, data: all }
}

const TRANSACTION_SELECT_COLUMNS =
  'id, receipt_no, student_id, student_name, student_nis, class_id, class_name, type, amount, original_amount, edited, edit_reason, actor_name, actor_role, status, note, transaction_date, created_at'

const STUDENT_SELECT_COLUMNS =
  'id, nis, name, class_id, class_name, balance, parent_name, parent_phone, active'

/**
 * Pengambilan data 2 tahap agar UI tampil secepat mungkin:
 * 1) Tahap awal (onPartialReady): semua master data (kelas, wali, siswa, audit,
 *    setor bank), 1.000 transaksi terbaru, serta transaksi berstatus Menunggu.
 * 2) Tahap akhir (return): seluruh riwayat transaksi diambil paralel (Promise.all)
 *    lalu digabungkan tanpa duplikasi.
 */
export async function fetchSavingsSnapshotProgressive(
  role: UserRole,
  opts?: {
    onPartialReady?: (partial: SavingsSnapshot) => void
    isCancelled?: () => boolean
  },
): Promise<DbResult<SavingsSnapshot>> {
  if (!supabase) {
    return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  }
  const client = supabase
  const todayWib = getTodayWib()

  const [
    settingsRes,
    classesRes,
    teachersRes,
    studentsRes,
    txFirstRes,
    pendingTxRes,
    auditLogsRes,
    bankDepositsRes,
  ] = await Promise.all([
    client
      .from('app_settings')
      .select('school_name, academic_year, last_synced_at')
      .eq('id', 1)
      .maybeSingle<AppSettingsRow>(),
    fetchAllRows<ClassRow>(
      'classes',
      'id, name, grade, teacher_id, teacher_name, teacher_short_name, room',
      [
        { column: 'grade', ascending: true },
        { column: 'name', ascending: true },
      ],
    ),
    fetchAllRows<TeacherRow>(
      'teachers',
      'id, name, short_name, phone, class_id, class_name',
      [{ column: 'class_name', ascending: true }],
    ),
    fetchAllRows<StudentRow>(
      'students',
      STUDENT_SELECT_COLUMNS,
      [
        { column: 'class_name', ascending: true },
        { column: 'name', ascending: true },
        { column: 'id', ascending: true },
      ],
    ),
    client
      .from('transactions')
      .select(TRANSACTION_SELECT_COLUMNS, { count: 'exact' })
      .order('transaction_date', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(0, PAGE_BATCH_SIZE - 1),
    client
      .from('transactions')
      .select(TRANSACTION_SELECT_COLUMNS)
      .eq('status', 'Menunggu')
      .order('transaction_date', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false }),
    fetchAllRows<AuditLogRow>(
      'audit_logs',
      'id, action, transaction_id, receipt_no, student_name, student_nis, class_name, actor_name, actor_role, previous_amount, new_amount, reason, created_at, acknowledged',
      [
        { column: 'created_at', ascending: false },
        { column: 'id', ascending: false },
      ],
    ),
    role === 'admin_tu'
      ? fetchAllRows<BankDepositRow>(
          'bank_deposits',
          'id, month_key, deposit_date, amount, bank_name, account_number, reference_no, note, actor_name, created_at, updated_at',
          [
            { column: 'deposit_date', ascending: false },
            { column: 'created_at', ascending: false },
            { column: 'id', ascending: false },
          ],
        )
      : Promise.resolve<DbResult<BankDepositRow[]>>({ ok: true, data: [] }),
  ])

  if (opts?.isCancelled?.()) {
    return { ok: false, error: 'Dibatalkan.' }
  }

  if (settingsRes.error) {
    return formatDbError(settingsRes.error, 'Gagal memuat pengaturan sekolah dari Supabase.')
  }
  if (!classesRes.ok) return classesRes
  if (!teachersRes.ok) return teachersRes
  if (!studentsRes.ok) return studentsRes
  if (txFirstRes.error) {
    return formatDbError(txFirstRes.error, 'Gagal memuat transaksi dari Supabase.')
  }
  if (!auditLogsRes.ok) return auditLogsRes
  if (!bankDepositsRes.ok) return bankDepositsRes

  const academicYear = settingsRes.data?.academic_year ?? 'TA 2026/2027'
  const lastSyncedAt = settingsRes.data?.last_synced_at ?? new Date().toISOString()
  const classes = classesRes.data.map(mapClassRow)
  const teachers = teachersRes.data.map(mapTeacherRow)
  const auditLogs = auditLogsRes.data.map(mapAuditLogRow)
  const bankDeposits = bankDepositsRes.data.map(mapBankDepositRow)

  const firstTxRows = (txFirstRes.data ?? []) as unknown as TransactionRow[]
  const pendingRows = pendingTxRes.error
    ? []
    : ((pendingTxRes.data ?? []) as unknown as TransactionRow[])
  const initialTxs = mergeTransactionsUnique([
    firstTxRows.map((r) => mapTransactionRow(r, todayWib)),
    pendingRows.map((r) => mapTransactionRow(r, todayWib)),
  ])
  const savedTodayIds = buildSavedTodaySet(initialTxs, todayWib)
  const students = studentsRes.data.map((r) => mapStudentRow(r, savedTodayIds.has(r.id)))

  const totalTxCount = typeof txFirstRes.count === 'number' ? txFirstRes.count : firstTxRows.length
  const hasMoreTx = firstTxRows.length >= PAGE_BATCH_SIZE && totalTxCount > firstTxRows.length

  const partialSnapshot: SavingsSnapshot = {
    academicYear,
    lastSyncedAt,
    classes,
    teachers,
    students,
    transactions: initialTxs,
    auditLogs,
    bankDeposits,
  }

  if (!hasMoreTx) {
    return { ok: true, data: partialSnapshot }
  }

  // Kirim data tahap 1 segera agar halaman tidak menunggu sisa batch transaksi historis
  opts?.onPartialReady?.(partialSnapshot)

  const remainingStarts: number[] = []
  for (let from = PAGE_BATCH_SIZE; from < totalTxCount; from += PAGE_BATCH_SIZE) {
    remainingStarts.push(from)
  }

  const restResults = await Promise.all(
    remainingStarts.map(async (from) => {
      const { data, error } = await client
        .from('transactions')
        .select(TRANSACTION_SELECT_COLUMNS)
        .order('transaction_date', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, from + PAGE_BATCH_SIZE - 1)
      if (error) {
        return formatDbError(error, 'Gagal memuat riwayat transaksi lanjutan.')
      }
      return {
        ok: true as const,
        data: ((data ?? []) as unknown as TransactionRow[]).map((r) => mapTransactionRow(r, todayWib)),
      }
    }),
  )

  if (opts?.isCancelled?.()) {
    return { ok: false, error: 'Dibatalkan.' }
  }

  const restGroups: Transaction[][] = [initialTxs]
  for (const res of restResults) {
    if (!res.ok) return res
    restGroups.push(res.data)
  }

  const allTransactions = mergeTransactionsUnique(restGroups)
  const fullSavedTodayIds = buildSavedTodaySet(allTransactions, todayWib)

  return {
    ok: true,
    data: {
      ...partialSnapshot,
      students: studentsRes.data.map((r) => mapStudentRow(r, fullSavedTodayIds.has(r.id))),
      transactions: allTransactions,
    },
  }
}

export async function fetchSavingsSnapshot(role: UserRole): Promise<DbResult<SavingsSnapshot>> {
  return fetchSavingsSnapshotProgressive(role)
}

export async function rpcRecordTransaction(params: {
  studentId: string
  type: TransactionType
  amount: number
  note?: string
  transactionDate?: string
  status?: TransactionStatus
}): Promise<DbResult<{ tx: Transaction; studentBalance: number }>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { data, error } = await supabase.rpc('record_transaction', {
    p_student_id: params.studentId,
    p_type: params.type,
    p_amount: Math.round(params.amount),
    p_note: params.note?.trim() || null,
    p_transaction_date: params.transactionDate || null,
    p_status: params.status || null,
  })
  if (error) return formatDbError(error, 'Gagal mencatat transaksi.')
  const row = data as TransactionRow & { student_balance?: number | string }
  return {
    ok: true,
    data: {
      tx: mapTransactionRow(row),
      studentBalance: Number(row.student_balance ?? 0),
    },
  }
}

export async function rpcRecordBulkDeposits(params: {
  classId: string
  items: Array<{ studentId: string; amount: number }>
  transactionDate?: string
}): Promise<DbResult<{ count: number; total: number; dateKey: string }>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { data, error } = await supabase.rpc('record_bulk_deposits', {
    p_class_id: params.classId,
    p_items: params.items.map((i) => ({ student_id: i.studentId, amount: Math.round(i.amount) })),
    p_transaction_date: params.transactionDate || null,
  })
  if (error) return formatDbError(error, 'Gagal menyimpan setoran massal.')
  const res = data as { count: number; total: number | string; date_key: string }
  return {
    ok: true,
    data: {
      count: Number(res.count ?? 0),
      total: Number(res.total ?? 0),
      dateKey: res.date_key,
    },
  }
}

export async function rpcEditTransaction(params: {
  transactionId: string
  newAmount: number
  reason: string
  transactionDate?: string
  note?: string
}): Promise<DbResult<{ tx: Transaction; studentBalance: number }>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { data, error } = await supabase.rpc('edit_transaction', {
    p_transaction_id: params.transactionId,
    p_new_amount: Math.round(params.newAmount),
    p_reason: params.reason.trim(),
    p_transaction_date: params.transactionDate || null,
    // Kirim '' (bukan null) ketika user sengaja mengosongkan catatan
    p_note: params.note !== undefined ? params.note : null,
  })
  if (error) return formatDbError(error, 'Gagal memperbarui transaksi.')
  const row = data as TransactionRow & { student_balance?: number | string }
  return {
    ok: true,
    data: {
      tx: mapTransactionRow(row),
      studentBalance: Number(row.student_balance ?? 0),
    },
  }
}

export async function rpcDeleteTransaction(params: {
  transactionId: string
  reason: string
}): Promise<DbResult<{ deletedTransactionId: string }>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { data, error } = await supabase.rpc('delete_transaction', {
    p_transaction_id: params.transactionId,
    p_reason: params.reason.trim(),
  })
  if (error) return formatDbError(error, 'Gagal menghapus transaksi.')
  const res = data as { deleted_transaction_id: string }
  return { ok: true, data: { deletedTransactionId: res.deleted_transaction_id } }
}

export async function rpcVerifyTransaction(transactionId: string): Promise<DbResult<Transaction>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { data, error } = await supabase.rpc('verify_transaction', {
    p_transaction_id: transactionId,
  })
  if (error) return formatDbError(error, 'Gagal memverifikasi transaksi.')
  return { ok: true, data: mapTransactionRow(data as TransactionRow) }
}

export async function rpcVerifyClassPending(classId: string): Promise<DbResult<number>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { data, error } = await supabase.rpc('verify_class_pending', {
    p_class_id: classId,
  })
  if (error) return formatDbError(error, 'Gagal memverifikasi kas kelas.')
  return { ok: true, data: Number(data ?? 0) }
}

export async function rpcVerifyAllPending(): Promise<DbResult<number>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { data, error } = await supabase.rpc('verify_all_pending')
  if (error) return formatDbError(error, 'Gagal memverifikasi seluruh kas.')
  return { ok: true, data: Number(data ?? 0) }
}

export async function rpcAcknowledgeAudit(auditId: string): Promise<DbResult<AuditLog>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { data, error } = await supabase.rpc('acknowledge_audit', {
    p_audit_id: auditId,
  })
  if (error) return formatDbError(error, 'Gagal menandai log audit.')
  return { ok: true, data: mapAuditLogRow(data as AuditLogRow) }
}

export async function rpcAcknowledgeAllAudits(): Promise<DbResult<number>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { data, error } = await supabase.rpc('acknowledge_all_audits')
  if (error) return formatDbError(error, 'Gagal menandai seluruh log audit.')
  return { ok: true, data: Number(data ?? 0) }
}

export async function rpcAddStudent(params: {
  nis: string
  name: string
  classId: string
  parentName: string
  parentPhone: string
  initialBalance: number
  status?: TransactionStatus
}): Promise<DbResult<Student>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { data, error } = await supabase.rpc('add_student', {
    p_nis: params.nis.trim(),
    p_name: params.name.trim(),
    p_class_id: params.classId,
    p_parent_name: params.parentName.trim() || 'Wali Murid',
    p_parent_phone: params.parentPhone.trim() || '-',
    p_initial_balance: Math.max(0, Math.round(params.initialBalance || 0)),
    p_status: params.status || null,
  })
  if (error) return formatDbError(error, 'Gagal menambahkan siswa.')
  return { ok: true, data: mapStudentRow(data as StudentRow) }
}

export async function rpcUpdateStudent(params: {
  id: string
  nis: string
  name: string
  classId: string
  parentName: string
  parentPhone: string
  active: boolean
}): Promise<DbResult<Student>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { data, error } = await supabase.rpc('update_student', {
    p_id: params.id,
    p_nis: params.nis.trim(),
    p_name: params.name.trim(),
    p_class_id: params.classId,
    p_parent_name: params.parentName.trim() || 'Wali Murid',
    p_parent_phone: params.parentPhone.trim() || '-',
    p_active: params.active,
  })
  if (error) return formatDbError(error, 'Gagal memperbarui data siswa.')
  return { ok: true, data: mapStudentRow(data as StudentRow) }
}

export async function rpcDeleteStudent(
  studentId: string,
): Promise<DbResult<{ student: Student; removedTxCount: number }>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { data, error } = await supabase.rpc('delete_student', {
    p_student_id: studentId,
  })
  if (error) return formatDbError(error, 'Gagal menghapus siswa.')
  const res = data as { student: StudentRow; removed_tx_count: number }
  return {
    ok: true,
    data: {
      student: mapStudentRow(res.student),
      removedTxCount: Number(res.removed_tx_count ?? 0),
    },
  }
}

export async function rpcAddTeacherClass(params: {
  className: string
  grade: number
  room: string
  teacherName: string
  teacherShortName: string
  phone: string
}): Promise<DbResult<{ teacher: Teacher; schoolClass: SchoolClass }>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { data, error } = await supabase.rpc('add_teacher_class', {
    p_class_name: params.className.trim(),
    p_grade: Math.round(params.grade),
    p_room: params.room.trim() || '',
    p_teacher_name: params.teacherName.trim(),
    p_teacher_short_name: params.teacherShortName.trim() || null,
    p_phone: params.phone.trim() || '-',
  })
  if (error) return formatDbError(error, 'Gagal menambahkan wali kelas dan kelas.')
  const res = data as { teacher: TeacherRow; school_class: ClassRow }
  return {
    ok: true,
    data: {
      teacher: mapTeacherRow(res.teacher),
      schoolClass: mapClassRow(res.school_class),
    },
  }
}

export async function rpcUpdateTeacherClass(params: {
  teacherId: string | null
  classId: string
  className: string
  grade: number
  room: string
  teacherName: string
  teacherShortName: string
  phone: string
}): Promise<DbResult<{ teacher: Teacher; schoolClass: SchoolClass }>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { data, error } = await supabase.rpc('update_teacher_class', {
    p_teacher_id: params.teacherId,
    p_class_id: params.classId,
    p_class_name: params.className.trim(),
    p_grade: Math.round(params.grade),
    p_room: params.room.trim() || '',
    p_teacher_name: params.teacherName.trim(),
    p_teacher_short_name: params.teacherShortName.trim() || null,
    p_phone: params.phone.trim() || '-',
  })
  if (error) return formatDbError(error, 'Gagal memperbarui wali kelas dan kelas.')
  const res = data as { teacher: TeacherRow; school_class: ClassRow }
  return {
    ok: true,
    data: {
      teacher: mapTeacherRow(res.teacher),
      schoolClass: mapClassRow(res.school_class),
    },
  }
}

export async function rpcDeleteTeacher(teacherId: string): Promise<DbResult<boolean>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { data, error } = await supabase.rpc('delete_teacher', {
    p_teacher_id: teacherId,
  })
  if (error) return formatDbError(error, 'Gagal menghapus wali kelas.')
  return { ok: true, data: Boolean(data) }
}

export async function rpcDeleteEmptyClass(classId: string): Promise<DbResult<boolean>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { data, error } = await supabase.rpc('delete_empty_class', {
    p_class_id: classId,
  })
  if (error) return formatDbError(error, 'Gagal menghapus kelas.')
  return { ok: true, data: Boolean(data) }
}

export async function rpcRunBatchPromotion(
  mapping: Record<string, string | 'ALUMNI'>,
): Promise<DbResult<{ affectedCount: number; toAcademicYear: string }>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { data, error } = await supabase.rpc('run_batch_promotion', {
    p_mapping: mapping,
  })
  if (error) return formatDbError(error, 'Gagal memproses kenaikan kelas massal.')
  const res = data as { affected_count: number; to_academic_year: string }
  return {
    ok: true,
    data: {
      affectedCount: Number(res.affected_count ?? 0),
      toAcademicYear: res.to_academic_year,
    },
  }
}

export async function dbAddBankDeposit(params: {
  monthKey: string
  depositDate: string
  amount: number
  bankName: string
  accountNumber?: string
  referenceNo?: string
  note?: string
  actorName: string
}): Promise<DbResult<BankDeposit>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const id = `bd-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
  const { data, error } = await supabase
    .from('bank_deposits')
    .insert({
      id,
      month_key: params.monthKey.trim(),
      deposit_date: params.depositDate.trim(),
      amount: Math.round(params.amount),
      bank_name: params.bankName.trim(),
      account_number: params.accountNumber?.trim() || null,
      reference_no: params.referenceNo?.trim() || null,
      note: params.note?.trim() || null,
      actor_name: params.actorName.trim() || 'Admin Tata Usaha',
    })
    .select(
      'id, month_key, deposit_date, amount, bank_name, account_number, reference_no, note, actor_name, created_at, updated_at',
    )
    .single<BankDepositRow>()

  if (error) return formatDbError(error, 'Gagal mencatat setoran ke bank.')
  return { ok: true, data: mapBankDepositRow(data) }
}

export async function dbUpdateBankDeposit(
  id: string,
  params: {
    monthKey: string
    depositDate: string
    amount: number
    bankName: string
    accountNumber?: string
    referenceNo?: string
    note?: string
    actorName: string
  },
): Promise<DbResult<BankDeposit>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { data, error } = await supabase
    .from('bank_deposits')
    .update({
      month_key: params.monthKey.trim(),
      deposit_date: params.depositDate.trim(),
      amount: Math.round(params.amount),
      bank_name: params.bankName.trim(),
      account_number: params.accountNumber?.trim() || null,
      reference_no: params.referenceNo?.trim() || null,
      note: params.note?.trim() || null,
      actor_name: params.actorName.trim() || 'Admin Tata Usaha',
    })
    .eq('id', id)
    .select(
      'id, month_key, deposit_date, amount, bank_name, account_number, reference_no, note, actor_name, created_at, updated_at',
    )
    .single<BankDepositRow>()

  if (error) return formatDbError(error, 'Gagal memperbarui catatan setoran bank.')
  return { ok: true, data: mapBankDepositRow(data) }
}

export async function dbDeleteBankDeposit(id: string): Promise<DbResult<string>> {
  if (!supabase) return { ok: false, error: 'Koneksi Supabase belum dikonfigurasi.' }
  const { error } = await supabase.from('bank_deposits').delete().eq('id', id)
  if (error) return formatDbError(error, 'Gagal menghapus catatan setoran bank.')
  return { ok: true, data: id }
}
