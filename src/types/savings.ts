export type TransactionType = 'Setor' | 'Tarik'
export type TransactionStatus = 'Diterima' | 'Menunggu'
export type CashFilterType = 'Semua' | 'Setor' | 'Tarik' | 'Diedit'
export type ChartPeriod = '7H' | '30H' | 'Semester'

export interface SchoolClass {
  id: string
  name: string
  grade: number
  teacherId: string
  teacherName: string
  teacherShortName: string
  room: string
}

export interface Teacher {
  id: string
  name: string
  shortName: string
  phone: string
  classId: string
  className: string
}

export interface Student {
  id: string
  nis: string
  name: string
  classId: string
  className: string
  balance: number
  parentName: string
  parentPhone: string
  active: boolean
  savedToday: boolean
}

export interface Transaction {
  id: string
  receiptNo: string
  studentId: string
  studentName: string
  studentNis: string
  classId: string
  className: string
  type: TransactionType
  amount: number
  originalAmount?: number
  edited: boolean
  editReason?: string
  actorName: string
  actorRole: 'Wali Kelas' | 'Admin TU'
  status: TransactionStatus
  note?: string
  transactionDate?: string // YYYY-MM-DD saving date
  createdAt: string
  isToday: boolean
}

export type AuditAction = 'edit' | 'delete'

export interface AuditLog {
  id: string
  action?: AuditAction
  transactionId: string
  receiptNo: string
  studentName: string
  studentNis: string
  className: string
  actorName: string
  actorRole: 'Wali Kelas' | 'Admin TU'
  previousAmount: number
  newAmount: number
  reason: string
  createdAt: string
  acknowledged: boolean
}

export interface BankDeposit {
  id: string
  monthKey: string // YYYY-MM bulan tabungan yang disetor
  depositDate: string // YYYY-MM-DD tanggal setor cash ke bank
  amount: number
  bankName: string
  accountNumber?: string
  referenceNo?: string
  note?: string
  actorName: string
  createdAt: string
  updatedAt?: string
}

export interface SavingsState {
  academicYear: string
  classes: SchoolClass[]
  teachers: Teacher[]
  students: Student[]
  transactions: Transaction[]
  auditLogs: AuditLog[]
  bankDeposits: BankDeposit[]
  activeTeacherClassId: string
  lastSyncedAt: string
}
