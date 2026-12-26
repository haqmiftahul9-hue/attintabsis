import excelData from '@/data/excelSeedData.json'
import type {
  AuditLog,
  ChartPeriod,
  SavingsState,
  SchoolClass,
  Student,
  Teacher,
  Transaction,
} from '@/types/savings'

export const SCHOOL_NAME = excelData.schoolName
export const SOURCE_EXCEL_FILE = excelData.sourceFile
export const EXCEL_LATEST_DATE = excelData.latestDate

export const SEED_CLASSES: SchoolClass[] = excelData.classes as SchoolClass[]
export const SEED_TEACHERS: Teacher[] = excelData.teachers as Teacher[]
export const SEED_STUDENTS: Student[] = excelData.students as Student[]
export const SEED_AUDIT_LOGS: AuditLog[] = []

type RawTuple = [number, number, number, number, number]

function buildSeedTransactions(): Transaction[] {
  const classesById = new Map(SEED_CLASSES.map((c) => [c.id, c]))
  const txDates = excelData.txDates as string[]
  const txNotes = excelData.txNotes as string[]
  const tuples = excelData.txTuples as RawTuple[]

  const dateSeq = new Map<string, number>()
  const result: Transaction[] = new Array(tuples.length)

  for (let i = 0; i < tuples.length; i++) {
    const [studentIdx, dateIdx, amount, kind, noteIdx] = tuples[i]
    const student = SEED_STUDENTS[studentIdx]
    const cls = classesById.get(student.classId)
    const txDate = txDates[dateIdx]
    const seq = (dateSeq.get(txDate) ?? 0) + 1
    dateSeq.set(txDate, seq)

    const isDeposit = kind === 0 || kind === 3
    const compactDate = txDate.replace(/-/g, '')
    // Deterministic time between 07:30 and 11:29 WIB so same-day ordering stays clean
    const minutesOffset = (seq * 2) % 240
    const hh = String(7 + Math.floor((30 + minutesOffset) / 60)).padStart(2, '0')
    const mm = String((30 + minutesOffset) % 60).padStart(2, '0')
    const ss = String(seq % 60).padStart(2, '0')

    const actorIsAdmin = kind === 2 || kind === 3 || !cls?.teacherId
    result[i] = {
      id: `tx-xl-${i + 1}`,
      receiptNo: `STR-${compactDate}-${String(seq).padStart(3, '0')}`,
      studentId: student.id,
      studentName: student.name,
      studentNis: student.nis,
      classId: student.classId,
      className: student.className,
      type: isDeposit ? 'Setor' : 'Tarik',
      amount,
      edited: false,
      actorName: actorIsAdmin ? 'Admin TU' : cls.teacherShortName,
      actorRole: actorIsAdmin ? 'Admin TU' : 'Wali Kelas',
      status: 'Diterima',
      note: txNotes[noteIdx],
      transactionDate: txDate,
      createdAt: `${txDate}T${hh}:${mm}:${ss}+07:00`,
      isToday: false,
    }
  }

  return result
}

export const EXCEL_TX_PREFIX = 'tx-xl-'
export const SEED_TRANSACTIONS: Transaction[] = buildSeedTransactions()
export const BASELINE_TX_MAP: Map<string, Transaction> = new Map(
  SEED_TRANSACTIONS.map((tx) => [tx.id, tx]),
)

export function createInitialState(): SavingsState {
  return {
    academicYear: excelData.academicYear,
    classes: SEED_CLASSES.map((c) => ({ ...c })),
    teachers: SEED_TEACHERS.map((t) => ({ ...t })),
    students: SEED_STUDENTS.map((s) => ({ ...s })),
    transactions: SEED_TRANSACTIONS.map((t) => ({ ...t })),
    auditLogs: [],
    bankDeposits: [],
    activeTeacherClassId: SEED_CLASSES[0]?.id ?? '1 MADINAH',
    lastSyncedAt: `${excelData.latestDate}T10:30:00+07:00`,
  }
}

export interface ChartDataPoint {
  label: string
  deposit: number // in millions (Rp juta)
  withdrawal: number // in millions (Rp juta)
}

export const CHART_DATASETS: Record<
  ChartPeriod,
  { title: string; subtitle: string; maxVal: number; data: ChartDataPoint[] }
> = excelData.chartDatasets as Record<
  ChartPeriod,
  { title: string; subtitle: string; maxVal: number; data: ChartDataPoint[] }
>
