import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createInitialState } from '@/data/seed'
import {
  combineDateWithCurrentTimeIso,
  combineDateWithTimeFromIso,
  DEMO_TODAY,
  getTransactionDateKey,
} from '@/lib/format'
import type {
  AuditLog,
  SavingsState,
  SchoolClass,
  Student,
  Teacher,
  Transaction,
  TransactionType,
} from '@/types/savings'

const STORAGE_KEY = 'tabungan_siswa_state_v1'

function loadState(): SavingsState {
  const fallback = createInitialState()
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavingsState>
      if (
        parsed &&
        Array.isArray(parsed.students) &&
        Array.isArray(parsed.transactions) &&
        Array.isArray(parsed.classes) &&
        parsed.classes.length > 0
      ) {
        return {
          academicYear: parsed.academicYear || fallback.academicYear,
          classes: parsed.classes,
          teachers: Array.isArray(parsed.teachers) ? parsed.teachers : fallback.teachers,
          students: parsed.students,
          transactions: parsed.transactions.map((t) => {
            const txDate = getTransactionDateKey(t)
            return {
              ...t,
              transactionDate: txDate,
              isToday: txDate === DEMO_TODAY,
            }
          }),
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
          activeTeacherClassId: parsed.classes.some((c) => c.id === parsed.activeTeacherClassId)
            ? (parsed.activeTeacherClassId as string)
            : parsed.classes[0].id,
          lastSyncedAt: parsed.lastSyncedAt || fallback.lastSyncedAt,
        }
      }
    }
  } catch {
    // Fallback to clean seed state if localStorage is unavailable or corrupted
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
  classId?: string // existing class to assign or update
  className: string
  grade: number
  room: string
  teacherName: string
  teacherShortName: string
  nip: string
  phone: string
}

export type ActionResult<T = void> =
  | (T extends void ? { ok: true } : { ok: true } & T)
  | { ok: false; error: string }

interface SavingsContextValue {
  state: SavingsState
  // Derived metrics
  totalSchoolBalance: number
  todayDeposits: number
  todayWithdrawals: number
  todayWithdrawalCount: number
  activeClassCountToday: number
  pendingCashAmount: number
  pendingTransactions: Transaction[]
  unreadAuditCount: number
  // Transaction CRUD
  recordTransaction: (input: AddTransactionInput) => ActionResult<{ tx: Transaction }>
  recordBulkDeposits: (
    classId: string,
    items: BulkDepositItem[],
    actorName: string,
    transactionDate?: string,
  ) => ActionResult<{ count: number; total: number; dateKey: string }>
  editTransaction: (input: EditTransactionInput) => ActionResult<{ tx: Transaction }>
  deleteTransaction: (input: DeleteTransactionInput) => ActionResult
  // Reconciliation & Audit
  verifyTransaction: (transactionId: string) => void
  verifyClassPending: (classId: string) => number
  verifyAllPending: () => number
  acknowledgeAudit: (auditId: string) => void
  acknowledgeAllAudits: () => void
  // Student CRUD
  addStudent: (input: AddStudentInput) => ActionResult<{ student: Student }>
  updateStudent: (input: UpdateStudentInput) => ActionResult<{ student: Student }>
  deleteStudent: (studentId: string) => ActionResult<{ student: Student; removedTxCount: number }>
  // Teacher & Class CRUD
  addTeacherClass: (input: SaveTeacherInput) => ActionResult<{ teacher: Teacher; schoolClass: SchoolClass }>
  updateTeacherClass: (
    teacherId: string | null,
    classId: string,
    input: SaveTeacherInput,
  ) => ActionResult<{ teacher: Teacher; schoolClass: SchoolClass }>
  deleteTeacher: (teacherId: string) => ActionResult
  deleteEmptyClass: (classId: string) => ActionResult
  // Promotion & Session
  runBatchPromotion: (mapping: Record<string, string | 'ALUMNI'>) => number
  setActiveTeacherClass: (classId: string) => void
  resetDemoData: () => void
}

const SavingsContext = createContext<SavingsContextValue | null>(null)

export function SavingsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SavingsState>(loadState)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // Ignore quota errors gracefully
    }
  }, [state])

  const recordTransaction = useCallback(
    (input: AddTransactionInput): ActionResult<{ tx: Transaction }> => {
      const cleanAmount = Math.round(input.amount)
      if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
        return { ok: false, error: 'Nominal harus lebih dari Rp 0.' }
      }
      const student = state.students.find((s) => s.id === input.studentId)
      if (!student) {
        return { ok: false, error: 'Data siswa tidak ditemukan.' }
      }
      if (!student.active) {
        return { ok: false, error: 'Siswa berstatus Alumni tidak dapat melakukan transaksi.' }
      }
      if (input.type === 'Tarik' && cleanAmount > student.balance) {
        return {
          ok: false,
          error: `Saldo ${student.name} tidak mencukupi untuk penarikan ini.`,
        }
      }

      const dateKey =
        input.transactionDate && /^\d{4}-\d{2}-\d{2}$/.test(input.transactionDate)
          ? input.transactionDate
          : DEMO_TODAY
      const timestamp = combineDateWithCurrentTimeIso(dateKey)
      const isTodayTx = dateKey === DEMO_TODAY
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
    [state.students, state.transactions],
  )

  const recordBulkDeposits = useCallback(
    (
      classId: string,
      items: BulkDepositItem[],
      actorName: string,
      transactionDate?: string,
    ): ActionResult<{ count: number; total: number; dateKey: string }> => {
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

      const dateKey =
        transactionDate && /^\d{4}-\d{2}-\d{2}$/.test(transactionDate)
          ? transactionDate
          : DEMO_TODAY
      const timestamp = combineDateWithCurrentTimeIso(dateKey)
      const isTodayTx = dateKey === DEMO_TODAY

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
    [state.students],
  )

  const editTransaction = useCallback(
    (input: EditTransactionInput): ActionResult<{ tx: Transaction }> => {
      const trimmedReason = input.reason.trim()
      const cleanAmount = Math.round(input.newAmount)
      if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
        return { ok: false, error: 'Nominal baru harus lebih dari Rp 0.' }
      }
      if (trimmedReason.length < 5) {
        return { ok: false, error: 'Alasan perubahan wajib diisi minimal 5 karakter.' }
      }

      const existing = state.transactions.find((t) => t.id === input.transactionId)
      if (!existing) {
        return { ok: false, error: 'Transaksi tidak ditemukan.' }
      }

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

      const student = state.students.find((s) => s.id === existing.studentId)
      if (!student) {
        return { ok: false, error: 'Data siswa terkait tidak ditemukan.' }
      }

      const delta = cleanAmount - existing.amount
      const updatedBalance = existing.type === 'Setor' ? student.balance + delta : student.balance - delta
      if (updatedBalance < 0) {
        return { ok: false, error: 'Perubahan ini membuat saldo siswa menjadi negatif.' }
      }

      const timestamp = new Date().toISOString()
      const updatedTx: Transaction = {
        ...existing,
        originalAmount: existing.edited && existing.originalAmount ? existing.originalAmount : existing.amount,
        amount: cleanAmount,
        note: nextNote,
        transactionDate: nextDate,
        createdAt: dateChanged ? combineDateWithTimeFromIso(nextDate, existing.createdAt) : existing.createdAt,
        isToday: nextDate === DEMO_TODAY,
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
              if (updatedTx.isToday) {
                savedToday = true
              } else if (existing.isToday) {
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
    [state.students, state.transactions],
  )

  const deleteTransaction = useCallback(
    (input: DeleteTransactionInput): ActionResult => {
      const trimmedReason = input.reason.trim()
      if (trimmedReason.length < 5) {
        return { ok: false, error: 'Alasan penghapusan wajib diisi minimal 5 karakter.' }
      }

      const existing = state.transactions.find((t) => t.id === input.transactionId)
      if (!existing) {
        return { ok: false, error: 'Transaksi tidak ditemukan.' }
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
    [state.students, state.transactions],
  )

  const verifyTransaction = useCallback((transactionId: string) => {
    const timestamp = new Date().toISOString()
    setState((prev) => ({
      ...prev,
      lastSyncedAt: timestamp,
      transactions: prev.transactions.map((t) => (t.id === transactionId ? { ...t, status: 'Diterima' } : t)),
    }))
  }, [])

  const verifyClassPending = useCallback(
    (classId: string) => {
      const count = state.transactions.filter((t) => t.classId === classId && t.status === 'Menunggu').length
      if (count === 0) return 0
      const timestamp = new Date().toISOString()
      setState((prev) => ({
        ...prev,
        lastSyncedAt: timestamp,
        transactions: prev.transactions.map((t) =>
          t.classId === classId && t.status === 'Menunggu' ? { ...t, status: 'Diterima' } : t,
        ),
      }))
      return count
    },
    [state.transactions],
  )

  const verifyAllPending = useCallback(() => {
    const count = state.transactions.filter((t) => t.status === 'Menunggu').length
    if (count === 0) return 0
    const timestamp = new Date().toISOString()
    setState((prev) => ({
      ...prev,
      lastSyncedAt: timestamp,
      transactions: prev.transactions.map((t) => (t.status === 'Menunggu' ? { ...t, status: 'Diterima' } : t)),
    }))
    return count
  }, [state.transactions])

  const acknowledgeAudit = useCallback((auditId: string) => {
    setState((prev) => ({
      ...prev,
      auditLogs: prev.auditLogs.map((a) => (a.id === auditId ? { ...a, acknowledged: true } : a)),
    }))
  }, [])

  const acknowledgeAllAudits = useCallback(() => {
    setState((prev) => ({
      ...prev,
      auditLogs: prev.auditLogs.map((a) => ({ ...a, acknowledged: true })),
    }))
  }, [])

  const addStudent = useCallback(
    (input: AddStudentInput): ActionResult<{ student: Student }> => {
      const cleanNis = input.nis.trim()
      const cleanName = input.name.trim()
      if (!/^\d{4,10}$/.test(cleanNis)) {
        return { ok: false, error: 'NIS harus terdiri dari 4–10 angka.' }
      }
      if (state.students.some((s) => s.nis === cleanNis)) {
        return { ok: false, error: `NIS ${cleanNis} sudah terdaftar.` }
      }
      if (cleanName.length < 2) {
        return { ok: false, error: 'Nama siswa wajib diisi.' }
      }
      const cls = state.classes.find((c) => c.id === input.classId)
      if (!cls) {
        return { ok: false, error: 'Kelas tidak valid.' }
      }

      const safeBalance =
        Number.isFinite(input.initialBalance) && input.initialBalance > 0
          ? Math.round(input.initialBalance)
          : 0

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

      const actorName = input.actorName ?? 'Ibu Ratna'
      const actorRole = input.actorRole ?? 'Admin TU'
      const status = input.status ?? (actorRole === 'Admin TU' ? 'Diterima' : 'Menunggu')
      const timestamp = combineDateWithCurrentTimeIso(DEMO_TODAY)

      setState((prev) => ({
        ...prev,
        lastSyncedAt: new Date().toISOString(),
        students: [newStudent, ...prev.students],
        transactions:
          newStudent.balance > 0
            ? [
                {
                  id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 5)}-init`,
                  receiptNo: makeNextReceiptNo(prev.transactions, DEMO_TODAY),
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
                  transactionDate: DEMO_TODAY,
                  createdAt: timestamp,
                  isToday: true,
                },
                ...prev.transactions,
              ]
            : prev.transactions,
      }))

      return { ok: true, student: newStudent }
    },
    [state.classes, state.students],
  )

  const updateStudent = useCallback(
    (input: UpdateStudentInput): ActionResult<{ student: Student }> => {
      const existing = state.students.find((s) => s.id === input.id)
      if (!existing) {
        return { ok: false, error: 'Data siswa tidak ditemukan.' }
      }
      const cleanNis = input.nis.trim()
      const cleanName = input.name.trim()
      if (!/^\d{4,10}$/.test(cleanNis)) {
        return { ok: false, error: 'NIS harus terdiri dari 4–10 angka.' }
      }
      if (state.students.some((s) => s.id !== input.id && s.nis === cleanNis)) {
        return { ok: false, error: `NIS ${cleanNis} sudah digunakan siswa lain.` }
      }
      if (cleanName.length < 2) {
        return { ok: false, error: 'Nama siswa wajib diisi minimal 2 karakter.' }
      }
      const cls = state.classes.find((c) => c.id === input.classId)
      if (!cls) {
        return { ok: false, error: 'Kelas tidak valid.' }
      }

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
    [state.classes, state.students],
  )

  const deleteStudent = useCallback(
    (studentId: string): ActionResult<{ student: Student; removedTxCount: number }> => {
      const existing = state.students.find((s) => s.id === studentId)
      if (!existing) {
        return { ok: false, error: 'Data siswa tidak ditemukan.' }
      }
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
    [state.students, state.transactions],
  )

  const addTeacherClass = useCallback(
    (input: SaveTeacherInput): ActionResult<{ teacher: Teacher; schoolClass: SchoolClass }> => {
      const cleanTeacherName = input.teacherName.trim()
      const cleanClassName = input.className.trim().toUpperCase()
      const cleanRoom = input.room.trim() || `R. ${input.grade}0${state.classes.length + 1}`
      const cleanNip = input.nip.trim() || '-'
      const cleanPhone = input.phone.trim() || '-'
      const cleanShortName = input.teacherShortName.trim() || deriveShortName(cleanTeacherName)

      if (cleanTeacherName.length < 2) {
        return { ok: false, error: 'Nama wali kelas wajib diisi minimal 2 karakter.' }
      }
      if (!cleanClassName) {
        return { ok: false, error: 'Nama kelas wajib diisi (contoh: 1C atau 7A).' }
      }
      if (state.classes.some((c) => c.name.toLowerCase() === cleanClassName.toLowerCase())) {
        return { ok: false, error: `Kelas ${cleanClassName} sudah terdaftar.` }
      }
      if (!Number.isFinite(input.grade) || input.grade < 1 || input.grade > 12) {
        return { ok: false, error: 'Tingkat kelas harus antara 1 sampai 12.' }
      }

      const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 4)}`
      const classId = cleanClassName.replace(/\s+/g, '-')
      const uniqueClassId = state.classes.some((c) => c.id === classId) ? `${classId}-${suffix}` : classId
      const teacherId = `t-${suffix}`

      const newTeacher: Teacher = {
        id: teacherId,
        name: cleanTeacherName,
        shortName: cleanShortName,
        nip: cleanNip,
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
    [state.classes],
  )

  const updateTeacherClass = useCallback(
    (
      teacherId: string | null,
      classId: string,
      input: SaveTeacherInput,
    ): ActionResult<{ teacher: Teacher; schoolClass: SchoolClass }> => {
      const existingClass = state.classes.find((c) => c.id === classId)
      if (!existingClass) {
        return { ok: false, error: 'Data kelas tidak ditemukan.' }
      }

      const cleanTeacherName = input.teacherName.trim()
      const cleanClassName = input.className.trim().toUpperCase()
      const cleanRoom = input.room.trim() || existingClass.room
      const cleanNip = input.nip.trim() || '-'
      const cleanPhone = input.phone.trim() || '-'
      const cleanShortName = input.teacherShortName.trim() || deriveShortName(cleanTeacherName)

      if (cleanTeacherName.length < 2) {
        return { ok: false, error: 'Nama wali kelas wajib diisi minimal 2 karakter.' }
      }
      if (!cleanClassName) {
        return { ok: false, error: 'Nama kelas wajib diisi.' }
      }
      if (
        state.classes.some(
          (c) => c.id !== classId && c.name.toLowerCase() === cleanClassName.toLowerCase(),
        )
      ) {
        return { ok: false, error: `Nama kelas ${cleanClassName} sudah digunakan kelas lain.` }
      }
      if (!Number.isFinite(input.grade) || input.grade < 1 || input.grade > 12) {
        return { ok: false, error: 'Tingkat kelas harus antara 1 sampai 12.' }
      }

      const existingTeacher = teacherId ? state.teachers.find((t) => t.id === teacherId) : undefined
      const resolvedTeacherId =
        existingTeacher?.id ?? `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 4)}`

      const savedTeacher: Teacher = {
        id: resolvedTeacherId,
        name: cleanTeacherName,
        shortName: cleanShortName,
        nip: cleanNip,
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
    [state.classes, state.teachers],
  )

  const deleteTeacher = useCallback(
    (teacherId: string): ActionResult => {
      const existing = state.teachers.find((t) => t.id === teacherId)
      if (!existing) {
        return { ok: false, error: 'Data wali kelas tidak ditemukan.' }
      }

      setState((prev) => ({
        ...prev,
        lastSyncedAt: new Date().toISOString(),
        teachers: prev.teachers.filter((t) => t.id !== teacherId),
        classes: prev.classes.map((c) =>
          c.teacherId === teacherId
            ? {
                ...c,
                teacherId: '',
                teacherName: 'Belum ditugaskan',
                teacherShortName: 'Belum ada',
              }
            : c,
        ),
      }))

      return { ok: true }
    },
    [state.teachers],
  )

  const deleteEmptyClass = useCallback(
    (classId: string): ActionResult => {
      const existing = state.classes.find((c) => c.id === classId)
      if (!existing) {
        return { ok: false, error: 'Data kelas tidak ditemukan.' }
      }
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
            prev.activeTeacherClassId === classId ? nextClasses[0].id : prev.activeTeacherClassId,
        }
      })

      return { ok: true }
    },
    [state.classes, state.students],
  )

  const runBatchPromotion = useCallback(
    (mapping: Record<string, string | 'ALUMNI'>) => {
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
          if (target === 'ALUMNI') {
            return { ...s, active: false, className: 'Alumni' }
          }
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

      return affected
    },
    [state.academicYear, state.students],
  )

  const setActiveTeacherClass = useCallback((classId: string) => {
    setState((prev) => ({ ...prev, activeTeacherClassId: classId }))
  }, [])

  const resetDemoData = useCallback(() => {
    const fresh = createInitialState()
    setState(fresh)
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      // Ignore
    }
  }, [])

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

    return {
      totalSchoolBalance,
      todayDeposits,
      todayWithdrawals,
      todayWithdrawalCount,
      activeClassCountToday: Math.max(activeClasses.size, 0),
      pendingCashAmount,
      pendingTransactions,
      unreadAuditCount,
    }
  }, [state.students, state.transactions, state.auditLogs])

  const value = useMemo<SavingsContextValue>(
    () => ({
      state,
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
      runBatchPromotion,
      setActiveTeacherClass,
      resetDemoData,
    }),
    [
      state,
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
