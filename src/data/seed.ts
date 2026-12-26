import type { AuditLog, SavingsState, SchoolClass, Student, Teacher, Transaction } from '@/types/savings'

const FIRST_NAMES_M = [
  'Ahmad', 'Bagas', 'Dimas', 'Rizky', 'Fajar', 'Farhan', 'Hafiz', 'Ilham',
  'Mikael', 'Naufal', 'Rafa', 'Raka', 'Rayhan', 'Reza', 'Satria', 'Taufik',
  'Zaki', 'Daffa', 'Galang', 'Iqbal', 'Kevin', 'Lutfi', 'Malik', 'Pramudya',
]

const LAST_NAMES_M = [
  'Fauzan', 'Pratama', 'Saputra', 'Maulana', 'Ramadhan', 'Hidayat', 'Wijaya',
  'Santoso', 'Kurniawan', 'Setiawan', 'Nugroho', 'Hakim', 'Putra', 'Firmansyah',
]

const FIRST_NAMES_F = [
  'Nadia', 'Siti', 'Kayla', 'Tiara', 'Aisyah', 'Alya', 'Anisa', 'Bella',
  'Citra', 'Dina', 'Fatimah', 'Intan', 'Keisha', 'Laila', 'Nabila', 'Putri',
  'Qonita', 'Rani', 'Salma', 'Syifa', 'Zahra', 'Mutiara', 'Hana', 'Amira',
]

const LAST_NAMES_F = [
  'Azzahra', 'Rahmawati', 'Putri', 'Ramadhani', 'Aisyah', 'Lestari', 'Safitri',
  'Maharani', 'Wulandari', 'Kartika', 'Salsabila', 'Khairunnisa', 'Puspita', 'Dewi',
]

const PARENT_SURNAMES = [
  'Bapak Hendro', 'Ibu Rini', 'Bapak Sutrisno', 'Ibu Yuli', 'Bapak Wahyu', 'Ibu Nur',
  'Bapak Eko', 'Ibu Ani', 'Bapak Bambang', 'Ibu Tuti', 'Bapak Agus', 'Ibu Sri',
]

// Exact curated 12 classes (1A-6B) for an authentic Indonesian elementary school
export const SEED_CLASSES: SchoolClass[] = [
  { id: '1A', name: '1A', grade: 1, teacherId: 't-1a', teacherName: 'Ibu Sari Rahayu', teacherShortName: 'Bu Sari', room: 'R. 101' },
  { id: '1B', name: '1B', grade: 1, teacherId: 't-1b', teacherName: 'Ibu Maya Puspita', teacherShortName: 'Bu Maya', room: 'R. 102' },
  { id: '2A', name: '2A', grade: 2, teacherId: 't-2a', teacherName: 'Pak Arif Rahman', teacherShortName: 'Pak Arif', room: 'R. 103' },
  { id: '2B', name: '2B', grade: 2, teacherId: 't-2b', teacherName: 'Ibu Dina Kusuma', teacherShortName: 'Bu Dina', room: 'R. 104' },
  { id: '3A', name: '3A', grade: 3, teacherId: 't-3a', teacherName: 'Pak Deni Kurnia', teacherShortName: 'Pak Deni', room: 'R. 201' },
  { id: '3B', name: '3B', grade: 3, teacherId: 't-3b', teacherName: 'Ibu Lestari Putri', teacherShortName: 'Bu Lestari', room: 'R. 202' },
  { id: '4A', name: '4A', grade: 4, teacherId: 't-4a', teacherName: 'Ibu Siti Aminah', teacherShortName: 'Bu Siti', room: 'R. 203' },
  { id: '4B', name: '4B', grade: 4, teacherId: 't-4b', teacherName: 'Ibu Dewi Sartika', teacherShortName: 'Bu Dewi', room: 'R. 204' },
  { id: '5A', name: '5A', grade: 5, teacherId: 't-5a', teacherName: 'Pak Fajar Nugraha', teacherShortName: 'Pak Fajar', room: 'R. 301' },
  { id: '5B', name: '5B', grade: 5, teacherId: 't-5b', teacherName: 'Pak Hendra Wijaya', teacherShortName: 'Pak Hendra', room: 'R. 302' },
  { id: '6A', name: '6A', grade: 6, teacherId: 't-6a', teacherName: 'Pak Budi Santoso', teacherShortName: 'Pak Budi', room: 'R. 303' },
  { id: '6B', name: '6B', grade: 6, teacherId: 't-6b', teacherName: 'Ibu Nurhayati', teacherShortName: 'Bu Nur', room: 'R. 304' },
]

export const SEED_TEACHERS: Teacher[] = SEED_CLASSES.map((cls, idx) => ({
  id: cls.teacherId,
  name: cls.teacherName,
  shortName: cls.teacherShortName,
  nip: `198${(idx % 9) + 1}0${(idx % 8) + 1}15 201${idx % 6}01 ${idx % 2 === 0 ? '2' : '1'} 00${(idx % 9) + 1}`,
  phone: `0812-3456-78${String(10 + idx).padStart(2, '0')}`,
  classId: cls.id,
  className: cls.name,
}))

// Exact named students for Kelas 4A matching Stitch screens
const FEATURED_4A_STUDENTS: { nis: string; name: string; balance: number; savedToday: boolean; parentName: string }[] = [
  { nis: '202401', name: 'Ahmad Fauzan', balance: 540_000, savedToday: true, parentName: 'Bapak Hasan Fauzan' },
  { nis: '202402', name: 'Nadia Azzahra', balance: 820_000, savedToday: true, parentName: 'Ibu Rina Marlina' },
  { nis: '202403', name: 'Bagas Pratama', balance: 315_000, savedToday: false, parentName: 'Bapak Eko Pratama' },
  { nis: '202404', name: 'Siti Rahmawati', balance: 690_000, savedToday: true, parentName: 'Ibu Yanti Rahma' },
  { nis: '202405', name: 'Dimas Saputra', balance: 410_000, savedToday: false, parentName: 'Bapak Agus Saputra' },
  { nis: '202406', name: 'Kayla Putri', balance: 955_000, savedToday: false, parentName: 'Ibu Dewi Anggraini' },
]

// Named students featured in desktop dashboard transactions
const FEATURED_OTHER_STUDENTS: { id: string; nis: string; name: string; classId: string; balance: number; savedToday: boolean; parentName: string }[] = [
  { id: 's-5a-01', nis: '202508', name: 'Nadia Putri', classId: '5A', balance: 1_120_000, savedToday: false, parentName: 'Ibu Siska Putri' },
  { id: 's-6a-01', nis: '202601', name: 'Rizky Pratama', classId: '6A', balance: 1_450_000, savedToday: true, parentName: 'Bapak Bambang Pratama' },
  { id: 's-5b-01', nis: '202519', name: 'Siti Aisyah', classId: '5B', balance: 780_000, savedToday: true, parentName: 'Ibu Kartini Aisyah' },
  { id: 's-4b-01', nis: '202429', name: 'Bagas Maulana', classId: '4B', balance: 625_000, savedToday: true, parentName: 'Bapak Taufik Maulana' },
  { id: 's-6a-02', nis: '202615', name: 'Tiara Ramadhani', classId: '6A', balance: 980_000, savedToday: false, parentName: 'Ibu Linda Ramadhani' },
  { id: 's-6b-01', nis: '202642', name: 'Rina Sari', classId: '6B', balance: 870_000, savedToday: false, parentName: 'Bapak Wahyu Hidayat' },
]

// Target exact class balances so total school balance equals Rp 184.620.000 mathematically
const TARGET_CLASS_TOTALS: Record<string, number> = {
  '1A': 12_450_000,
  '1B': 11_920_000,
  '2A': 13_880_000,
  '2B': 13_240_000,
  '3A': 14_560_000,
  '3B': 14_120_000,
  '4A': 14_850_000, // Exact match with Stitch Wali Kelas 4A screen!
  '4B': 15_340_000,
  '5A': 16_910_000,
  '5B': 17_480_000,
  '6A': 20_650_000,
  '6B': 19_220_000,
}

function buildSeedStudents(): Student[] {
  const result: Student[] = []

  SEED_CLASSES.forEach((cls, classIdx) => {
    const classCount = 28
    const featuredFor4A = cls.id === '4A' ? FEATURED_4A_STUDENTS : []
    const featuredOther = FEATURED_OTHER_STUDENTS.filter((s) => s.classId === cls.id)
    const classStudents: Student[] = []

    // Seed featured 4A rows first so they appear at the top of Bu Siti's quick input
    featuredFor4A.forEach((f, idx) => {
      classStudents.push({
        id: `s-4a-0${idx + 1}`,
        nis: f.nis,
        name: f.name,
        classId: cls.id,
        className: cls.name,
        balance: f.balance,
        parentName: f.parentName,
        parentPhone: `0813-7742-10${String(idx + 10).padStart(2, '0')}`,
        active: true,
        savedToday: f.savedToday,
      })
    })

    featuredOther.forEach((f, idx) => {
      classStudents.push({
        id: f.id,
        nis: f.nis,
        name: f.name,
        classId: cls.id,
        className: cls.name,
        balance: f.balance,
        parentName: f.parentName,
        parentPhone: `0815-8810-20${String(idx + 10 + classIdx).padStart(2, '0')}`,
        active: true,
        savedToday: f.savedToday,
      })
    })

    const existingCount = classStudents.length
    const needed = classCount - existingCount

    for (let i = 0; i < needed; i++) {
      const seq = classIdx * 31 + i
      const isFemale = (seq + classIdx) % 2 === 1
      const firstName = isFemale
        ? FIRST_NAMES_F[seq % FIRST_NAMES_F.length]
        : FIRST_NAMES_M[seq % FIRST_NAMES_M.length]
      const lastName = isFemale
        ? LAST_NAMES_F[(seq + classIdx * 3) % LAST_NAMES_F.length]
        : LAST_NAMES_M[(seq + classIdx * 3) % LAST_NAMES_M.length]

      const yearPrefix = 2027 - cls.grade
      const sectionOffset = cls.id.endsWith('B') ? 50 : 10
      const nis = `${yearPrefix}${String(sectionOffset + i + 1).padStart(2, '0')}`
      // Deterministic realistic savings distribution
      const baseBal = 260_000 + ((seq * 47) % 14) * 55_000
      const savedToday = cls.id === '4A' ? i < 15 : (seq % 3 === 0)

      classStudents.push({
        id: `s-${cls.id.toLowerCase()}-${String(existingCount + i + 1).padStart(2, '0')}`,
        nis,
        name: `${firstName} ${lastName}`,
        classId: cls.id,
        className: cls.name,
        balance: baseBal,
        parentName: PARENT_SURNAMES[seq % PARENT_SURNAMES.length],
        parentPhone: `0812-${String(2100 + classIdx * 111)}-${String(1000 + seq * 17).slice(-4)}`,
        active: true,
        savedToday,
      })
    }

    // Balance exact delta onto the non-featured students so class sum equals TARGET_CLASS_TOTALS[cls.id]
    const targetSum = TARGET_CLASS_TOTALS[cls.id]
    const currentSum = classStudents.reduce((acc, s) => acc + s.balance, 0)
    const diff = targetSum - currentSum
    const adjustableStart = cls.id === '4A' ? featuredFor4A.length : featuredOther.length
    const adjustableCount = classStudents.length - adjustableStart
    if (adjustableCount > 0 && diff !== 0) {
      const perStudent = Math.trunc(diff / adjustableCount / 5_000) * 5_000
      let remainder = diff - perStudent * adjustableCount
      for (let i = adjustableStart; i < classStudents.length; i++) {
        classStudents[i].balance += perStudent
      }
      classStudents[classStudents.length - 1].balance += remainder
    }

    result.push(...classStudents)
  })

  return result
}

export const SEED_TRANSACTIONS: Transaction[] = [
  {
    id: 'tx-1',
    receiptNo: 'STR-20261222-014',
    studentId: 's-4a-01',
    studentName: 'Ahmad Fauzan',
    studentNis: '202401',
    classId: '4A',
    className: '4A',
    type: 'Setor',
    amount: 10_000,
    originalAmount: 100_000,
    edited: true,
    editReason: 'Salah ketik nol saat input setoran pagi',
    actorName: 'Bu Siti',
    actorRole: 'Wali Kelas',
    status: 'Menunggu',
    note: 'Setoran tunai pagi',
    transactionDate: '2026-12-22',
    createdAt: '2026-12-22T09:14:00+07:00',
    isToday: true,
  },
  {
    id: 'tx-2',
    receiptNo: 'STR-20261222-013',
    studentId: 's-5a-01',
    studentName: 'Nadia Putri',
    studentNis: '202508',
    classId: '5A',
    className: '5A',
    type: 'Tarik',
    amount: 350_000,
    edited: false,
    actorName: 'Ibu Ratna',
    actorRole: 'Admin TU',
    status: 'Diterima',
    note: 'Keperluan seragam & buku paket',
    transactionDate: '2026-12-22',
    createdAt: '2026-12-22T09:02:00+07:00',
    isToday: true,
  },
  {
    id: 'tx-3',
    receiptNo: 'STR-20261222-012',
    studentId: 's-6a-01',
    studentName: 'Rizky Pratama',
    studentNis: '202601',
    classId: '6A',
    className: '6A',
    type: 'Setor',
    amount: 150_000,
    edited: false,
    actorName: 'Pak Budi',
    actorRole: 'Wali Kelas',
    status: 'Diterima',
    note: 'Setoran mingguan',
    transactionDate: '2026-12-22',
    createdAt: '2026-12-22T08:48:00+07:00',
    isToday: true,
  },
  {
    id: 'tx-4',
    receiptNo: 'STR-20261222-011',
    studentId: 's-5b-01',
    studentName: 'Siti Aisyah',
    studentNis: '202519',
    classId: '5B',
    className: '5B',
    type: 'Setor',
    amount: 50_000,
    originalAmount: 25_000,
    edited: true,
    editReason: 'Koreksi setoran tunai',
    actorName: 'Pak Hendra',
    actorRole: 'Wali Kelas',
    status: 'Menunggu',
    note: 'Titipan amplop orang tua',
    transactionDate: '2026-12-22',
    createdAt: '2026-12-22T08:32:00+07:00',
    isToday: true,
  },
  {
    id: 'tx-5',
    receiptNo: 'STR-20261222-010',
    studentId: 's-4b-01',
    studentName: 'Bagas Maulana',
    studentNis: '202429',
    classId: '4B',
    className: '4B',
    type: 'Setor',
    amount: 75_000,
    edited: false,
    actorName: 'Bu Dewi',
    actorRole: 'Wali Kelas',
    status: 'Diterima',
    transactionDate: '2026-12-22',
    createdAt: '2026-12-22T08:15:00+07:00',
    isToday: true,
  },
  {
    id: 'tx-6',
    receiptNo: 'STR-20261222-009',
    studentId: 's-6a-02',
    studentName: 'Tiara Ramadhani',
    studentNis: '202615',
    classId: '6A',
    className: '6A',
    type: 'Tarik',
    amount: 250_000,
    edited: false,
    actorName: 'Ibu Ratna',
    actorRole: 'Admin TU',
    status: 'Diterima',
    note: 'Biaya study tour',
    transactionDate: '2026-12-22',
    createdAt: '2026-12-22T07:54:00+07:00',
    isToday: true,
  },
  {
    id: 'tx-7',
    receiptNo: 'STR-20261222-008',
    studentId: 's-6b-01',
    studentName: 'Rina Sari',
    studentNis: '202642',
    classId: '6B',
    className: '6B',
    type: 'Tarik',
    amount: 200_000,
    edited: false,
    actorName: 'Ibu Ratna',
    actorRole: 'Admin TU',
    status: 'Diterima',
    note: 'Kebutuhan LKS semester genap',
    transactionDate: '2026-12-22',
    createdAt: '2026-12-22T09:06:00+07:00',
    isToday: true,
  },
  {
    id: 'tx-8',
    receiptNo: 'STR-20261222-007',
    studentId: 's-4a-02',
    studentName: 'Nadia Azzahra',
    studentNis: '202402',
    classId: '4A',
    className: '4A',
    type: 'Setor',
    amount: 50_000,
    edited: false,
    actorName: 'Bu Siti',
    actorRole: 'Wali Kelas',
    status: 'Menunggu',
    transactionDate: '2026-12-22',
    createdAt: '2026-12-22T07:45:00+07:00',
    isToday: true,
  },
  {
    id: 'tx-9',
    receiptNo: 'STR-20261222-006',
    studentId: 's-4a-04',
    studentName: 'Siti Rahmawati',
    studentNis: '202404',
    classId: '4A',
    className: '4A',
    type: 'Setor',
    amount: 365_000,
    edited: false,
    actorName: 'Bu Siti',
    actorRole: 'Wali Kelas',
    status: 'Menunggu',
    note: 'Rekap setoran gelombang 1 kelas 4A',
    transactionDate: '2026-12-22',
    createdAt: '2026-12-22T07:38:00+07:00',
    isToday: true,
  },
  {
    id: 'tx-10',
    receiptNo: 'STR-20261222-005',
    studentId: 's-4b-01',
    studentName: 'Bagas Maulana',
    studentNis: '202429',
    classId: '4B',
    className: '4B',
    type: 'Setor',
    amount: 725_000,
    edited: false,
    actorName: 'Bu Dewi',
    actorRole: 'Wali Kelas',
    status: 'Menunggu',
    note: 'Titipan kolektif kelas 4B',
    transactionDate: '2026-12-22',
    createdAt: '2026-12-22T07:30:00+07:00',
    isToday: true,
  },
  {
    id: 'tx-11',
    receiptNo: 'STR-20261222-004',
    studentId: 's-6a-01',
    studentName: 'Rizky Pratama',
    studentNis: '202601',
    classId: '6A',
    className: '6A',
    type: 'Setor',
    amount: 2_025_000,
    edited: false,
    actorName: 'Pak Budi',
    actorRole: 'Wali Kelas',
    status: 'Diterima',
    note: 'Setoran kolektif pagi kelas 1A–6B',
    transactionDate: '2026-12-22',
    createdAt: '2026-12-22T07:20:00+07:00',
    isToday: true,
  },
  // Recent yesterday transactions for rich history view
  {
    id: 'tx-12',
    receiptNo: 'STR-20261221-021',
    studentId: 's-4a-03',
    studentName: 'Bagas Pratama',
    studentNis: '202403',
    classId: '4A',
    className: '4A',
    type: 'Setor',
    amount: 40_000,
    edited: false,
    actorName: 'Bu Siti',
    actorRole: 'Wali Kelas',
    status: 'Diterima',
    transactionDate: '2026-12-21',
    createdAt: '2026-12-21T08:40:00+07:00',
    isToday: false,
  },
  {
    id: 'tx-13',
    receiptNo: 'STR-20261221-019',
    studentId: 's-4a-06',
    studentName: 'Kayla Putri',
    studentNis: '202406',
    classId: '4A',
    className: '4A',
    type: 'Setor',
    amount: 100_000,
    edited: false,
    actorName: 'Bu Siti',
    actorRole: 'Wali Kelas',
    status: 'Diterima',
    transactionDate: '2026-12-21',
    createdAt: '2026-12-21T08:15:00+07:00',
    isToday: false,
  },
  {
    id: 'tx-14',
    receiptNo: 'STR-20261220-011',
    studentId: 's-5a-01',
    studentName: 'Nadia Putri',
    studentNis: '202508',
    classId: '5A',
    className: '5A',
    type: 'Setor',
    amount: 120_000,
    edited: false,
    actorName: 'Pak Fajar',
    actorRole: 'Wali Kelas',
    status: 'Diterima',
    transactionDate: '2026-12-20',
    createdAt: '2026-12-20T09:10:00+07:00',
    isToday: false,
  },
]

// Verify today sums in seed:
// Today Setor: 10k + 150k + 50k + 75k + 50k + 365k + 725k + 2.025k = 3.450.000!
// Today Tarik: 350k + 250k + 200k = 800.000!
// Pending Cash ('Menunggu'): 10k + 50k + 50k + 365k + 725k = 1.200.000!

export const SEED_AUDIT_LOGS: AuditLog[] = [
  {
    id: 'aud-1',
    transactionId: 'tx-1',
    receiptNo: 'STR-20261222-014',
    studentName: 'Ahmad Fauzan',
    studentNis: '202401',
    className: '4A',
    actorName: 'Bu Siti',
    actorRole: 'Wali Kelas',
    previousAmount: 100_000,
    newAmount: 10_000,
    reason: 'Salah ketik nol saat input setoran pagi',
    createdAt: '2026-12-22T09:14:00+07:00',
    acknowledged: false,
  },
  {
    id: 'aud-2',
    transactionId: 'tx-4',
    receiptNo: 'STR-20261222-011',
    studentName: 'Siti Aisyah',
    studentNis: '202519',
    className: '5B',
    actorName: 'Pak Hendra',
    actorRole: 'Wali Kelas',
    previousAmount: 25_000,
    newAmount: 50_000,
    reason: 'Koreksi setoran tunai',
    createdAt: '2026-12-22T08:32:00+07:00',
    acknowledged: false,
  },
]

export function createInitialState(): SavingsState {
  return {
    academicYear: 'TA 2026/2027',
    classes: SEED_CLASSES,
    teachers: SEED_TEACHERS,
    students: buildSeedStudents(),
    transactions: SEED_TRANSACTIONS,
    auditLogs: SEED_AUDIT_LOGS,
    activeTeacherClassId: '4A',
    lastSyncedAt: '2026-12-22T09:16:00+07:00',
  }
}

export interface ChartDataPoint {
  label: string
  deposit: number // in millions (Rp juta)
  withdrawal: number // in millions (Rp juta)
}

export const CHART_DATASETS: Record<'7H' | '30H' | 'Semester', { title: string; subtitle: string; maxVal: number; data: ChartDataPoint[] }> = {
  '7H': {
    title: 'Tren Setoran & Penarikan',
    subtitle: '7 hari terakhir',
    maxVal: 6,
    data: [
      { label: 'Sen', deposit: 3.2, withdrawal: 0.6 },
      { label: 'Sel', deposit: 4.1, withdrawal: 0.9 },
      { label: 'Rab', deposit: 2.8, withdrawal: 0.4 },
      { label: 'Kam', deposit: 3.9, withdrawal: 1.1 },
      { label: 'Jum', deposit: 5.1, withdrawal: 0.8 },
      { label: 'Sab', deposit: 1.4, withdrawal: 0.2 },
      { label: 'Min', deposit: 0.4, withdrawal: 0.0 },
    ],
  },
  '30H': {
    title: 'Tren Setoran & Penarikan',
    subtitle: '30 hari terakhir',
    maxVal: 6,
    data: [
      { label: '23 Nov', deposit: 3.4, withdrawal: 0.8 },
      { label: '26 Nov', deposit: 4.2, withdrawal: 1.2 },
      { label: '29 Nov', deposit: 2.9, withdrawal: 0.5 },
      { label: '02 Des', deposit: 5.1, withdrawal: 1.4 },
      { label: '05 Des', deposit: 3.8, withdrawal: 0.9 },
      { label: '08 Des', deposit: 4.6, withdrawal: 1.1 },
      { label: '11 Des', deposit: 3.1, withdrawal: 0.6 },
      { label: '14 Des', deposit: 4.9, withdrawal: 1.8 },
      { label: '17 Des', deposit: 5.4, withdrawal: 1.0 },
      { label: '20 Des', deposit: 3.9, withdrawal: 0.7 },
      { label: '22 Des', deposit: 3.45, withdrawal: 0.8 },
    ],
  },
  Semester: {
    title: 'Tren Setoran & Penarikan',
    subtitle: 'Semester ganjil 2026',
    maxVal: 6,
    data: [
      { label: 'Jul', deposit: 4.8, withdrawal: 1.1 },
      { label: 'Agu', deposit: 5.2, withdrawal: 1.4 },
      { label: 'Sep', deposit: 4.5, withdrawal: 0.9 },
      { label: 'Okt', deposit: 5.6, withdrawal: 1.6 },
      { label: 'Nov', deposit: 5.1, withdrawal: 1.2 },
      { label: 'Des', deposit: 4.9, withdrawal: 1.3 },
    ],
  },
}
