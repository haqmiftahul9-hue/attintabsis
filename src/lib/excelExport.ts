import type ExcelJS from 'exceljs'
import { SCHOOL_NAME } from '@/data/seed'
import {
  formatFullDateTime,
  formatMonthKey,
  formatTimeWib,
  getTransactionDateKey,
} from '@/lib/format'
import type { SavingsState, SchoolClass, Student, Transaction } from '@/types/savings'

type WorkbookInstance = ExcelJS.Workbook
type WorksheetInstance = ExcelJS.Worksheet

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

// Swiss Neutral Zinc + Financial Semantic Palette (ARGB)
const PALETTE = {
  bannerBg: 'FF18181B',
  bannerText: 'FFFFFFFF',
  headerBg: 'FF27272A',
  headerText: 'FFFFFFFF',
  headerBorder: 'FF3F3F46',
  subHeaderBg: 'FF3F3F46',
  metaBg: 'FFF4F4F5',
  metaText: 'FF52525B',
  zebraBg: 'FFF9FAFB',
  white: 'FFFFFFFF',
  cardBg: 'FFFAFAFA',
  totalBg: 'FFF4F4F5',
  border: 'FFE4E4E7',
  borderStrong: 'FF18181B',
  text: 'FF09090B',
  muted: 'FF62626B',
  depositText: 'FF065F46',
  depositBg: 'FFECFDF5',
  withdrawalText: 'FF9F1239',
  withdrawalBg: 'FFFFF1F2',
  auditText: 'FF92400E',
  auditBg: 'FFFFFBEB',
  linkText: 'FF1D4ED8',
}

const FONT_NAME = 'Calibri'
const NUM_FMT_RUPIAH = '"Rp" #,##0;-"Rp" #,##0;"Rp" 0'
const NUM_FMT_RUPIAH_SIGNED = '+"Rp" #,##0;-"Rp" #,##0;"Rp" 0'
const NUM_FMT_INT = '#,##0'
const NUM_FMT_PCT = '0.0%'
const NUM_FMT_DATE = 'dd mmm yyyy'

const SHORT_MONTH_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
]

function solidFill(argb: string): ExcelJS.Fill {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } }
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: PALETTE.border } },
  left: { style: 'thin', color: { argb: PALETTE.border } },
  bottom: { style: 'thin', color: { argb: PALETTE.border } },
  right: { style: 'thin', color: { argb: PALETTE.border } },
}

const HEADER_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: PALETTE.headerBorder } },
  left: { style: 'thin', color: { argb: PALETTE.headerBorder } },
  bottom: { style: 'medium', color: { argb: PALETTE.borderStrong } },
  right: { style: 'thin', color: { argb: PALETTE.headerBorder } },
}

const TOTAL_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: PALETTE.borderStrong } },
  left: { style: 'thin', color: { argb: PALETTE.border } },
  bottom: { style: 'double', color: { argb: PALETTE.borderStrong } },
  right: { style: 'thin', color: { argb: PALETTE.border } },
}

function colLetter(colIdx1Based: number): string {
  let n = colIdx1Based
  let out = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    out = String.fromCharCode(65 + rem) + out
    n = Math.floor((n - 1) / 26)
  }
  return out
}

function dateKeyToExcelDate(dateKey: string): Date | string {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return dateKey
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
}

function formatShortMonthHeader(ym: string): string {
  const match = ym.match(/^(\d{4})-(\d{2})$/)
  if (!match) return ym
  const label = SHORT_MONTH_ID[Number(match[2]) - 1] ?? match[2]
  if (ym === '2026-07') return `${label} ${match[1]} (SA)`
  return `${label} ${match[1]}`
}

function sanitizeSheetName(raw: string, used: Set<string>): string {
  const cleaned = raw
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31) || 'Sheet'

  let candidate = cleaned
  let suffix = 2
  while (used.has(candidate.toLowerCase())) {
    const tag = ` (${suffix})`
    candidate = `${cleaned.slice(0, 31 - tag.length)}${tag}`
    suffix += 1
  }
  used.add(candidate.toLowerCase())
  return candidate
}

function sheetLinkTarget(sheetName: string, cell = 'A1'): string {
  return `#'${sheetName.replace(/'/g, "''")}'!${cell}`
}

function slugifyFilePart(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'data'
  )
}

function todayFileStamp(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function exportTimestampLabel(): string {
  return formatFullDateTime(new Date().toISOString())
}

async function createWorkbook(title: string): Promise<WorkbookInstance> {
  const mod = await import('exceljs')
  const ExcelJSConstructor = (mod as unknown as { default?: typeof ExcelJS }).default ?? mod
  const wb = new ExcelJSConstructor.Workbook()
  wb.creator = `${SCHOOL_NAME} — Sistem Tabungan Siswa`
  wb.lastModifiedBy = 'Sistem Tabungan Siswa'
  wb.created = new Date()
  wb.modified = new Date()
  wb.title = title
  wb.properties.date1904 = false
  return wb
}

async function downloadWorkbook(wb: WorkbookInstance, filename: string): Promise<void> {
  const safeName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`
  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], { type: XLSX_MIME })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = safeName
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

function configurePrintSetup(
  ws: WorksheetInstance,
  orientation: 'landscape' | 'portrait' = 'landscape',
  fitToHeight = 0,
): void {
  ws.pageSetup = {
    paperSize: 9, // A4
    orientation,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight,
    horizontalCentered: true,
    margins: {
      left: 0.35,
      right: 0.35,
      top: 0.45,
      bottom: 0.45,
      header: 0.25,
      footer: 0.25,
    },
  }
  ws.headerFooter.oddFooter = '&L' + SCHOOL_NAME + ' — Tabungan Siswa&RHal. &P dari &N'
}

function setBanner(
  ws: WorksheetInstance,
  totalCols: number,
  title: string,
  subtitle: string,
): void {
  const lastCol = colLetter(totalCols)
  ws.mergeCells(`A1:${lastCol}1`)
  const titleCell = ws.getCell('A1')
  titleCell.value = title
  titleCell.font = { name: FONT_NAME, size: 13, bold: true, color: { argb: PALETTE.bannerText } }
  titleCell.fill = solidFill(PALETTE.bannerBg)
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  ws.getRow(1).height = 29

  ws.mergeCells(`A2:${lastCol}2`)
  const metaCell = ws.getCell('A2')
  metaCell.value = subtitle
  metaCell.font = { name: FONT_NAME, size: 9.5, italic: false, color: { argb: PALETTE.metaText } }
  metaCell.fill = solidFill(PALETTE.metaBg)
  metaCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1, wrapText: true }
  metaCell.border = { bottom: { style: 'thin', color: { argb: PALETTE.border } } }
  ws.getRow(2).height = 20

  ws.getRow(3).height = 8
}

function addSectionTitle(
  ws: WorksheetInstance,
  rowNum: number,
  totalCols: number,
  label: string,
): void {
  const lastCol = colLetter(totalCols)
  ws.mergeCells(`A${rowNum}:${lastCol}${rowNum}`)
  const cell = ws.getCell(`A${rowNum}`)
  cell.value = label
  cell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: PALETTE.text } }
  cell.fill = solidFill(PALETTE.metaBg)
  cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  cell.border = {
    top: { style: 'thin', color: { argb: PALETTE.border } },
    left: { style: 'medium', color: { argb: PALETTE.borderStrong } },
    bottom: { style: 'thin', color: { argb: PALETTE.border } },
    right: { style: 'thin', color: { argb: PALETTE.border } },
  }
  ws.getRow(rowNum).height = 22
}

interface KpiCardSpec {
  label: string
  value: number | string
  numFmt?: string
  color?: string
  colStart: number
  colEnd: number
}

function addKpiStrip(ws: WorksheetInstance, startRow: number, cards: KpiCardSpec[]): void {
  ws.getRow(startRow).height = 17
  ws.getRow(startRow + 1).height = 26

  for (const card of cards) {
    const startL = colLetter(card.colStart)
    const endL = colLetter(card.colEnd)
    if (card.colEnd > card.colStart) {
      ws.mergeCells(`${startL}${startRow}:${endL}${startRow}`)
      ws.mergeCells(`${startL}${startRow + 1}:${endL}${startRow + 1}`)
    }
    const labelCell = ws.getCell(`${startL}${startRow}`)
    labelCell.value = card.label
    labelCell.font = { name: FONT_NAME, size: 8.5, bold: true, color: { argb: PALETTE.muted } }
    labelCell.alignment = { vertical: 'bottom', horizontal: 'left', indent: 1 }

    const valueCell = ws.getCell(`${startL}${startRow + 1}`)
    valueCell.value = card.value
    valueCell.font = {
      name: FONT_NAME,
      size: 12,
      bold: true,
      color: { argb: card.color ?? PALETTE.text },
    }
    valueCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
    if (card.numFmt) valueCell.numFmt = card.numFmt

    for (let c = card.colStart; c <= card.colEnd; c++) {
      const topC = ws.getCell(startRow, c)
      const botC = ws.getCell(startRow + 1, c)
      topC.fill = solidFill(PALETTE.cardBg)
      botC.fill = solidFill(PALETTE.cardBg)
      topC.border = {
        top: { style: 'thin', color: { argb: PALETTE.border } },
        left: c === card.colStart ? { style: 'thin', color: { argb: PALETTE.border } } : undefined,
        right: c === card.colEnd ? { style: 'thin', color: { argb: PALETTE.border } } : undefined,
      }
      botC.border = {
        bottom: { style: 'thin', color: { argb: PALETTE.border } },
        left: c === card.colStart ? { style: 'thin', color: { argb: PALETTE.border } } : undefined,
        right: c === card.colEnd ? { style: 'thin', color: { argb: PALETTE.border } } : undefined,
      }
    }
  }
}

interface ColSpec {
  header: string
  width: number
  align?: 'left' | 'center' | 'right'
  numFmt?: string
}

function styleHeaderRow(ws: WorksheetInstance, rowNum: number, cols: ColSpec[]): void {
  const row = ws.getRow(rowNum)
  row.height = 26
  cols.forEach((col, i) => {
    const cell = row.getCell(i + 1)
    cell.value = col.header
    cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: PALETTE.headerText } }
    cell.fill = solidFill(PALETTE.headerBg)
    cell.alignment = {
      vertical: 'middle',
      horizontal: col.align ?? 'left',
      wrapText: true,
    }
    cell.border = HEADER_BORDER
  })
}

function applyColumnWidths(ws: WorksheetInstance, cols: ColSpec[]): void {
  cols.forEach((col, i) => {
    const existing = ws.getColumn(i + 1)
    existing.width = Math.max(existing.width ?? 0, col.width)
  })
}

const dataStyleCache = new Map<string, Partial<ExcelJS.Style>>()

function getDataStyle(
  align: 'left' | 'center' | 'right',
  isZebra: boolean,
  opts?: {
    numFmt?: string
    color?: string
    bg?: string
    bold?: boolean
    wrapText?: boolean
    underline?: boolean
  },
): Partial<ExcelJS.Style> {
  const numFmt = opts?.numFmt ?? ''
  const color = opts?.color ?? PALETTE.text
  const bg = opts?.bg ?? (isZebra ? PALETTE.zebraBg : PALETTE.white)
  const bold = opts?.bold ?? false
  const wrapText = opts?.wrapText ?? false
  const underline = opts?.underline ?? false
  const key = `${align}|${numFmt}|${color}|${bg}|${bold ? 1 : 0}|${wrapText ? 1 : 0}|${underline ? 1 : 0}`
  let cached = dataStyleCache.get(key)
  if (!cached) {
    cached = {
      font: {
        name: FONT_NAME,
        size: 9.5,
        bold,
        color: { argb: color },
        underline,
      },
      fill: solidFill(bg),
      alignment: {
        vertical: 'middle',
        horizontal: align,
        wrapText,
      },
      border: THIN_BORDER,
      ...(numFmt ? { numFmt } : {}),
    }
    dataStyleCache.set(key, cached)
  }
  return cached
}

function styleDataCell(
  cell: ExcelJS.Cell,
  align: 'left' | 'center' | 'right',
  isZebra: boolean,
  opts?: {
    numFmt?: string
    color?: string
    bg?: string
    bold?: boolean
    wrapText?: boolean
    underline?: boolean
  },
): void {
  cell.style = getDataStyle(align, isZebra, opts)
}

const totalStyleCache = new Map<string, Partial<ExcelJS.Style>>()

function styleTotalCell(
  cell: ExcelJS.Cell,
  align: 'left' | 'center' | 'right',
  opts?: { numFmt?: string; color?: string },
): void {
  const numFmt = opts?.numFmt ?? ''
  const color = opts?.color ?? PALETTE.text
  const key = `${align}|${numFmt}|${color}`
  let cached = totalStyleCache.get(key)
  if (!cached) {
    cached = {
      font: {
        name: FONT_NAME,
        size: 9.5,
        bold: true,
        color: { argb: color },
      },
      fill: solidFill(PALETTE.totalBg),
      alignment: { vertical: 'middle', horizontal: align },
      border: TOTAL_BORDER,
      ...(numFmt ? { numFmt } : {}),
    }
    totalStyleCache.set(key, cached)
  }
  cell.style = cached
}

function sortTransactionsChronologically(transactions: Transaction[]): Transaction[] {
  return [...transactions].sort((a, b) => {
    const da = getTransactionDateKey(a)
    const db = getTransactionDateKey(b)
    if (da !== db) return da < db ? -1 : 1
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1
    return a.id < b.id ? -1 : 1
  })
}

function computeRunningBalances(chronologicalTxs: Transaction[]): Map<string, number> {
  const studentRunning = new Map<string, number>()
  const txBalance = new Map<string, number>()
  for (const tx of chronologicalTxs) {
    const prev = studentRunning.get(tx.studentId) ?? 0
    const next = tx.type === 'Setor' ? prev + tx.amount : prev - tx.amount
    studentRunning.set(tx.studentId, next)
    txBalance.set(tx.id, next)
  }
  return txBalance
}

function collectMonthKeys(state: SavingsState): string[] {
  const set = new Set<string>()
  for (const tx of state.transactions) set.add(getTransactionDateKey(tx).slice(0, 7))
  for (const bd of state.bankDeposits) set.add(bd.monthKey)
  return Array.from(set).sort((a, b) => a.localeCompare(b))
}

function writeStudentTransactionHistoryBlock(
  ws: WorksheetInstance,
  headerRowNum: number,
  chronologicalTxs: Transaction[],
  runningBalances: Map<string, number>,
  cols: ColSpec[],
): number {
  styleHeaderRow(ws, headerRowNum, cols)

  if (chronologicalTxs.length === 0) {
    const emptyRow = headerRowNum + 1
    ws.mergeCells(`A${emptyRow}:${colLetter(cols.length)}${emptyRow}`)
    const c = ws.getCell(emptyRow, 1)
    c.value = 'Belum ada riwayat transaksi tercatat.'
    styleDataCell(c, 'center', false, { color: PALETTE.muted })
    ws.getRow(emptyRow).height = 24
    return emptyRow
  }

  let totalDeposit = 0
  let totalWithdrawal = 0

  for (let i = 0; i < chronologicalTxs.length; i++) {
    const tx = chronologicalTxs[i]
    const rowNum = headerRowNum + 1 + i
    const row = ws.getRow(rowNum)
    row.height = 19
    const isZebra = i % 2 === 1
    const dateKey = getTransactionDateKey(tx)
    const depositVal = tx.type === 'Setor' ? tx.amount : 0
    const withdrawalVal = tx.type === 'Tarik' ? tx.amount : 0
    const runBal = runningBalances.get(tx.id) ?? 0
    totalDeposit += depositVal
    totalWithdrawal += withdrawalVal

    const values: (string | number | Date)[] = [
      i + 1,
      dateKeyToExcelDate(dateKey),
      formatTimeWib(tx.createdAt),
      tx.receiptNo,
      tx.studentNis,
      tx.studentName,
      tx.className,
      tx.type,
      depositVal,
      withdrawalVal,
      runBal,
      tx.status,
      tx.edited ? 'Diedit' : 'Asli',
      `${tx.actorName} (${tx.actorRole})`,
      tx.note ?? (tx.type === 'Setor' ? 'Setoran tunai' : 'Penarikan dana'),
      tx.editReason ?? '',
    ]
    row.values = values

    cols.forEach((col, cIdx) => {
      const cell = row.getCell(cIdx + 1)
      let color: string | undefined
      let bg: string | undefined
      let bold = false
      if (cIdx === 7) {
        color = tx.type === 'Setor' ? PALETTE.depositText : PALETTE.withdrawalText
        bold = true
      } else if (cIdx === 8 && depositVal > 0) {
        color = PALETTE.depositText
      } else if (cIdx === 9 && withdrawalVal > 0) {
        color = PALETTE.withdrawalText
      } else if (cIdx === 10 && runBal < 0) {
        color = PALETTE.withdrawalText
        bold = true
      } else if (cIdx === 11) {
        color = tx.status === 'Diterima' ? PALETTE.depositText : PALETTE.auditText
        bg = tx.status === 'Diterima' ? PALETTE.depositBg : PALETTE.auditBg
        bold = true
      } else if (cIdx === 12 && tx.edited) {
        color = PALETTE.auditText
        bg = PALETTE.auditBg
        bold = true
      }
      styleDataCell(cell, col.align ?? 'left', isZebra, {
        numFmt: col.numFmt,
        color,
        bg,
        bold,
      })
    })
  }

  const lastDataRow = headerRowNum + chronologicalTxs.length
  const totalRowNum = lastDataRow + 1
  const totalRow = ws.getRow(totalRowNum)
  totalRow.height = 22
  ws.mergeCells(`A${totalRowNum}:H${totalRowNum}`)
  totalRow.getCell(1).value = `TOTAL (${chronologicalTxs.length} transaksi)`
  styleTotalCell(totalRow.getCell(1), 'right')
  for (let c = 2; c <= 8; c++) styleTotalCell(totalRow.getCell(c), 'right')

  const sumDepCell = totalRow.getCell(9)
  sumDepCell.value = { formula: `SUM(I${headerRowNum + 1}:I${lastDataRow})`, result: totalDeposit }
  styleTotalCell(sumDepCell, 'right', { numFmt: NUM_FMT_RUPIAH, color: PALETTE.depositText })

  const sumWdCell = totalRow.getCell(10)
  sumWdCell.value = { formula: `SUM(J${headerRowNum + 1}:J${lastDataRow})`, result: totalWithdrawal }
  styleTotalCell(sumWdCell, 'right', { numFmt: NUM_FMT_RUPIAH, color: PALETTE.withdrawalText })

  const netCell = totalRow.getCell(11)
  netCell.value = {
    formula: `I${totalRowNum}-J${totalRowNum}`,
    result: totalDeposit - totalWithdrawal,
  }
  styleTotalCell(netCell, 'right', { numFmt: NUM_FMT_RUPIAH })

  for (let c = 12; c <= cols.length; c++) {
    styleTotalCell(totalRow.getCell(c), 'left')
  }

  return totalRowNum
}

const FULL_TX_COLS: ColSpec[] = [
  { header: 'No', width: 6, align: 'center', numFmt: NUM_FMT_INT },
  { header: 'Tanggal Menabung', width: 15, align: 'center', numFmt: NUM_FMT_DATE },
  { header: 'Waktu', width: 11, align: 'center' },
  { header: 'No. Struk', width: 19, align: 'center' },
  { header: 'NIS', width: 11, align: 'center' },
  { header: 'Nama Siswa', width: 30, align: 'left' },
  { header: 'Kelas', width: 15, align: 'center' },
  { header: 'Tipe', width: 9, align: 'center' },
  { header: 'Setor (Rp)', width: 16, align: 'right', numFmt: NUM_FMT_RUPIAH },
  { header: 'Tarik (Rp)', width: 16, align: 'right', numFmt: NUM_FMT_RUPIAH },
  { header: 'Saldo Berjalan (Rp)', width: 18, align: 'right', numFmt: NUM_FMT_RUPIAH },
  { header: 'Status Kas', width: 13, align: 'center' },
  { header: 'Status Edit', width: 11, align: 'center' },
  { header: 'Penginput', width: 22, align: 'left' },
  { header: 'Keterangan', width: 28, align: 'left' },
  { header: 'Alasan Koreksi', width: 24, align: 'left' },
]

function writeClassSheetContent(
  ws: WorksheetInstance,
  label: string,
  teacherInfo: string,
  roomInfo: string,
  students: Student[],
  classTxs: Transaction[],
  runningBalances: Map<string, number>,
  monthKeys: string[],
  backSheetName?: string,
): void {
  const sortedStudents = [...students].sort((a, b) => a.name.localeCompare(b.name, 'id'))
  const studentTxStats = new Map<
    string,
    { byMonth: Map<string, number>; totalDep: number; totalWd: number; count: number; lastDate: string }
  >()

  for (const tx of classTxs) {
    let st = studentTxStats.get(tx.studentId)
    if (!st) {
      st = { byMonth: new Map(), totalDep: 0, totalWd: 0, count: 0, lastDate: '' }
      studentTxStats.set(tx.studentId, st)
    }
    const dateKey = getTransactionDateKey(tx)
    const ym = dateKey.slice(0, 7)
    st.count += 1
    if (dateKey > st.lastDate) st.lastDate = dateKey
    if (tx.type === 'Setor') {
      st.totalDep += tx.amount
      st.byMonth.set(ym, (st.byMonth.get(ym) ?? 0) + tx.amount)
    } else {
      st.totalWd += tx.amount
    }
  }

  // Dynamic monthly pivot columns in Section A
  const summaryCols: ColSpec[] = [
    { header: 'No', width: 5, align: 'center', numFmt: NUM_FMT_INT },
    { header: 'NIS', width: 11, align: 'center' },
    { header: 'Nama Siswa', width: 30, align: 'left' },
    { header: 'Status', width: 10, align: 'center' },
    { header: 'Orang Tua / Wali', width: 18, align: 'left' },
    { header: 'No. HP Wali', width: 14, align: 'center' },
    ...monthKeys.map((ym) => ({
      header: `Setor ${formatShortMonthHeader(ym)}`,
      width: 15,
      align: 'right' as const,
      numFmt: NUM_FMT_RUPIAH,
    })),
    { header: 'Total Setoran (Rp)', width: 17, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Total Penarikan (Rp)', width: 17, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Saldo Akhir (Rp)', width: 17, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Jml Tx', width: 8, align: 'center', numFmt: NUM_FMT_INT },
    { header: 'Setor Terakhir', width: 14, align: 'center', numFmt: NUM_FMT_DATE },
  ]

  const totalCols = Math.max(summaryCols.length, 12)
  setBanner(
    ws,
    totalCols,
    `${SCHOOL_NAME} — ${label}`,
    `Wali Kelas: ${teacherInfo}  |  Ruang: ${roomInfo}  |  Jumlah Siswa: ${sortedStudents.length}  |  Diekspor: ${exportTimestampLabel()}`,
  )

  let rowCursor = 4
  if (backSheetName) {
    ws.mergeCells(`A${rowCursor}:C${rowCursor}`)
    const backCell = ws.getCell(`A${rowCursor}`)
    backCell.value = {
      text: `← Kembali ke ${backSheetName}`,
      hyperlink: sheetLinkTarget(backSheetName, 'A1'),
    }
    backCell.font = {
      name: FONT_NAME,
      size: 9.5,
      bold: true,
      color: { argb: PALETTE.linkText },
      underline: true,
    }
    backCell.alignment = { vertical: 'middle', horizontal: 'left' }
    ws.getRow(rowCursor).height = 18
    rowCursor += 1
  }

  const totalClassBal = sortedStudents.reduce((s, x) => s + x.balance, 0)
  const totalClassDep = classTxs.filter((t) => t.type === 'Setor').reduce((s, t) => s + t.amount, 0)
  const totalClassWd = classTxs.filter((t) => t.type === 'Tarik').reduce((s, t) => s + t.amount, 0)

  addKpiStrip(ws, rowCursor, [
    { label: 'TOTAL SALDO KELAS', value: totalClassBal, numFmt: NUM_FMT_RUPIAH, colStart: 1, colEnd: 3 },
    {
      label: 'TOTAL SETORAN',
      value: totalClassDep,
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.depositText,
      colStart: 4,
      colEnd: 6,
    },
    {
      label: 'TOTAL PENARIKAN',
      value: totalClassWd,
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.withdrawalText,
      colStart: 7,
      colEnd: 9,
    },
    {
      label: 'JUMLAH TRANSAKSI',
      value: classTxs.length,
      numFmt: NUM_FMT_INT,
      colStart: 10,
      colEnd: Math.max(12, Math.min(totalCols, 12)),
    },
  ])
  rowCursor += 3

  // Section A: Per-Student Summary Table
  addSectionTitle(
    ws,
    rowCursor,
    summaryCols.length,
    `A. Ringkasan Saldo & Setoran Bulanan per Siswa (${sortedStudents.length} siswa)`,
  )
  const headerARow = rowCursor + 1
  styleHeaderRow(ws, headerARow, summaryCols)

  const monthColStart = 7
  const monthColEnd = 6 + monthKeys.length
  const totalDepCol = monthColEnd + 1
  const totalWdCol = monthColEnd + 2
  const balanceCol = monthColEnd + 3
  const txCountCol = monthColEnd + 4
  const lastDateCol = monthColEnd + 5

  let sumDepAll = 0
  let sumWdAll = 0
  let sumBalAll = 0
  let sumTxAll = 0

  if (sortedStudents.length === 0) {
    const emptyR = headerARow + 1
    ws.mergeCells(`A${emptyR}:${colLetter(summaryCols.length)}${emptyR}`)
    const c = ws.getCell(emptyR, 1)
    c.value = 'Belum ada siswa terdaftar.'
    styleDataCell(c, 'center', false, { color: PALETTE.muted })
    rowCursor = emptyR + 2
  } else {
    sortedStudents.forEach((student, i) => {
      const rNum = headerARow + 1 + i
      const row = ws.getRow(rNum)
      row.height = 19
      const isZebra = i % 2 === 1
      const st = studentTxStats.get(student.id)
      const monthValues = monthKeys.map((ym) => st?.byMonth.get(ym) ?? 0)
      const totalDep = st?.totalDep ?? 0
      const totalWd = st?.totalWd ?? 0
      const txCount = st?.count ?? 0
      sumDepAll += totalDep
      sumWdAll += totalWd
      sumBalAll += student.balance
      sumTxAll += txCount

      const rowVals: (string | number | Date | ExcelJS.CellFormulaValue)[] = [
        i + 1,
        student.nis,
        student.name,
        student.active ? 'Aktif' : 'Alumni',
        student.parentName,
        student.parentPhone,
        ...monthValues,
        monthKeys.length > 0
          ? {
              formula: `SUM(${colLetter(monthColStart)}${rNum}:${colLetter(monthColEnd)}${rNum})`,
              result: totalDep,
            }
          : totalDep,
        totalWd,
        student.balance,
        txCount,
        st?.lastDate ? dateKeyToExcelDate(st.lastDate) : '-',
      ]
      row.values = rowVals

      summaryCols.forEach((col, cIdx) => {
        const cell = row.getCell(cIdx + 1)
        let color: string | undefined
        let bg: string | undefined
        let bold = false
        if (cIdx === 3) {
          color = student.active ? PALETTE.depositText : PALETTE.muted
          bg = student.active ? PALETTE.depositBg : PALETTE.metaBg
        } else if (cIdx === totalDepCol - 1 && totalDep > 0) {
          color = PALETTE.depositText
          bold = true
        } else if (cIdx === totalWdCol - 1 && totalWd > 0) {
          color = PALETTE.withdrawalText
        } else if (cIdx === balanceCol - 1) {
          color = student.balance < 0 ? PALETTE.withdrawalText : PALETTE.text
          bold = true
        }
        styleDataCell(cell, col.align ?? 'left', isZebra, {
          numFmt: col.numFmt && !(cIdx === lastDateCol - 1 && !st?.lastDate) ? col.numFmt : undefined,
          color,
          bg,
          bold,
        })
      })
    })

    const lastStudentRow = headerARow + sortedStudents.length
    const totalARow = lastStudentRow + 1
    ws.getRow(totalARow).height = 22
    ws.mergeCells(`A${totalARow}:F${totalARow}`)
    ws.getCell(totalARow, 1).value = `TOTAL (${sortedStudents.length} siswa)`
    styleTotalCell(ws.getCell(totalARow, 1), 'right')
    for (let c = 2; c <= 6; c++) styleTotalCell(ws.getCell(totalARow, c), 'right')

    for (let m = 0; m < monthKeys.length; m++) {
      const col = monthColStart + m
      const L = colLetter(col)
      const mSum = sortedStudents.reduce(
        (acc, s) => acc + (studentTxStats.get(s.id)?.byMonth.get(monthKeys[m]) ?? 0),
        0,
      )
      const c = ws.getCell(totalARow, col)
      c.value = { formula: `SUM(${L}${headerARow + 1}:${L}${lastStudentRow})`, result: mSum }
      styleTotalCell(c, 'right', { numFmt: NUM_FMT_RUPIAH })
    }

    const depL = colLetter(totalDepCol)
    ws.getCell(totalARow, totalDepCol).value = {
      formula: `SUM(${depL}${headerARow + 1}:${depL}${lastStudentRow})`,
      result: sumDepAll,
    }
    styleTotalCell(ws.getCell(totalARow, totalDepCol), 'right', {
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.depositText,
    })

    const wdL = colLetter(totalWdCol)
    ws.getCell(totalARow, totalWdCol).value = {
      formula: `SUM(${wdL}${headerARow + 1}:${wdL}${lastStudentRow})`,
      result: sumWdAll,
    }
    styleTotalCell(ws.getCell(totalARow, totalWdCol), 'right', {
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.withdrawalText,
    })

    const balL = colLetter(balanceCol)
    ws.getCell(totalARow, balanceCol).value = {
      formula: `SUM(${balL}${headerARow + 1}:${balL}${lastStudentRow})`,
      result: sumBalAll,
    }
    styleTotalCell(ws.getCell(totalARow, balanceCol), 'right', { numFmt: NUM_FMT_RUPIAH })

    const txL = colLetter(txCountCol)
    ws.getCell(totalARow, txCountCol).value = {
      formula: `SUM(${txL}${headerARow + 1}:${txL}${lastStudentRow})`,
      result: sumTxAll,
    }
    styleTotalCell(ws.getCell(totalARow, txCountCol), 'center', { numFmt: NUM_FMT_INT })
    styleTotalCell(ws.getCell(totalARow, lastDateCol), 'center')

    rowCursor = totalARow + 2
  }

  // Section B: Per-Class Transaction History (compact 11-col block matching Section A)
  const historyCols: ColSpec[] = [
    { header: 'No', width: 5, align: 'center', numFmt: NUM_FMT_INT },
    { header: 'Tanggal', width: 14, align: 'center', numFmt: NUM_FMT_DATE },
    { header: 'Waktu', width: 10, align: 'center' },
    { header: 'No. Struk', width: 18, align: 'center' },
    { header: 'NIS', width: 11, align: 'center' },
    { header: 'Nama Siswa', width: 28, align: 'left' },
    { header: 'Tipe', width: 9, align: 'center' },
    { header: 'Setor (Rp)', width: 15, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Tarik (Rp)', width: 15, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Saldo Berjalan (Rp)', width: 17, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Status Kas', width: 12, align: 'center' },
    { header: 'Penginput', width: 20, align: 'left' },
    { header: 'Keterangan', width: 26, align: 'left' },
  ]
  const blockColsCount = Math.max(historyCols.length, summaryCols.length)
  addSectionTitle(
    ws,
    rowCursor,
    historyCols.length,
    `B. Riwayat Tabungan Siswa (${classTxs.length} transaksi)`,
  )
  const headerBRow = rowCursor + 1
  styleHeaderRow(ws, headerBRow, historyCols)

  if (classTxs.length === 0) {
    const emptyR = headerBRow + 1
    ws.mergeCells(`A${emptyR}:${colLetter(historyCols.length)}${emptyR}`)
    const c = ws.getCell(emptyR, 1)
    c.value = 'Belum ada transaksi pada kelas ini.'
    styleDataCell(c, 'center', false, { color: PALETTE.muted })
  } else {
    let depSum = 0
    let wdSum = 0
    classTxs.forEach((tx, i) => {
      const rNum = headerBRow + 1 + i
      const row = ws.getRow(rNum)
      row.height = 18.5
      const isZebra = i % 2 === 1
      const depVal = tx.type === 'Setor' ? tx.amount : 0
      const wdVal = tx.type === 'Tarik' ? tx.amount : 0
      const runBal = runningBalances.get(tx.id) ?? 0
      depSum += depVal
      wdSum += wdVal

      row.values = [
        i + 1,
        dateKeyToExcelDate(getTransactionDateKey(tx)),
        formatTimeWib(tx.createdAt),
        tx.receiptNo,
        tx.studentNis,
        tx.studentName,
        tx.type,
        depVal,
        wdVal,
        runBal,
        tx.status,
        `${tx.actorName} (${tx.actorRole})`,
        tx.edited && tx.editReason
          ? `${tx.note ?? ''} [Diedit: ${tx.editReason}]`.trim()
          : (tx.note ?? (tx.type === 'Setor' ? 'Setoran tunai' : 'Penarikan dana')),
      ]

      historyCols.forEach((col, cIdx) => {
        const cell = row.getCell(cIdx + 1)
        let color: string | undefined
        let bg: string | undefined
        let bold = false
        if (cIdx === 6) {
          color = tx.type === 'Setor' ? PALETTE.depositText : PALETTE.withdrawalText
          bold = true
        } else if (cIdx === 7 && depVal > 0) {
          color = PALETTE.depositText
        } else if (cIdx === 8 && wdVal > 0) {
          color = PALETTE.withdrawalText
        } else if (cIdx === 9 && runBal < 0) {
          color = PALETTE.withdrawalText
          bold = true
        } else if (cIdx === 10) {
          color = tx.status === 'Diterima' ? PALETTE.depositText : PALETTE.auditText
          bg = tx.status === 'Diterima' ? PALETTE.depositBg : PALETTE.auditBg
          bold = true
        }
        styleDataCell(cell, col.align ?? 'left', isZebra, {
          numFmt: col.numFmt,
          color,
          bg,
          bold,
        })
      })
    })

    const lastBRow = headerBRow + classTxs.length
    const totalBRow = lastBRow + 1
    ws.getRow(totalBRow).height = 22
    ws.mergeCells(`A${totalBRow}:G${totalBRow}`)
    ws.getCell(totalBRow, 1).value = `TOTAL MUTASI (${classTxs.length} transaksi)`
    styleTotalCell(ws.getCell(totalBRow, 1), 'right')
    for (let c = 2; c <= 7; c++) styleTotalCell(ws.getCell(totalBRow, c), 'right')
    ws.getCell(totalBRow, 8).value = {
      formula: `SUM(H${headerBRow + 1}:H${lastBRow})`,
      result: depSum,
    }
    styleTotalCell(ws.getCell(totalBRow, 8), 'right', {
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.depositText,
    })
    ws.getCell(totalBRow, 9).value = {
      formula: `SUM(I${headerBRow + 1}:I${lastBRow})`,
      result: wdSum,
    }
    styleTotalCell(ws.getCell(totalBRow, 9), 'right', {
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.withdrawalText,
    })
    ws.getCell(totalBRow, 10).value = {
      formula: `H${totalBRow}-I${totalBRow}`,
      result: depSum - wdSum,
    }
    styleTotalCell(ws.getCell(totalBRow, 10), 'right', { numFmt: NUM_FMT_RUPIAH })
    for (let c = 11; c <= historyCols.length; c++) styleTotalCell(ws.getCell(totalBRow, c), 'left')
  }

  applyColumnWidths(ws, summaryCols)
  applyColumnWidths(ws, historyCols)
  // Keep widths readable when both sections share a sheet
  ws.views = [{ state: 'frozen', ySplit: headerARow }]
  if (blockColsCount > 0) configurePrintSetup(ws, 'landscape')
}

function writeStudentsMasterSheet(
  ws: WorksheetInstance,
  title: string,
  subtitle: string,
  students: Student[],
  transactions: Transaction[],
  opts?: { filterNote?: string },
): void {
  const stats = new Map<
    string,
    { opening: number; periodDep: number; totalWd: number; count: number; lastDate: string }
  >()
  for (const tx of transactions) {
    let entry = stats.get(tx.studentId)
    if (!entry) {
      entry = { opening: 0, periodDep: 0, totalWd: 0, count: 0, lastDate: '' }
      stats.set(tx.studentId, entry)
    }
    const dk = getTransactionDateKey(tx)
    entry.count += 1
    if (dk > entry.lastDate) entry.lastDate = dk
    if (tx.type === 'Setor') {
      if (dk.startsWith('2026-07') && /saldo awal|tabungan sebelumnya/i.test(tx.note ?? '')) {
        entry.opening += tx.amount
      } else {
        entry.periodDep += tx.amount
      }
    } else {
      entry.totalWd += tx.amount
    }
  }

  const cols: ColSpec[] = [
    { header: 'No', width: 6, align: 'center', numFmt: NUM_FMT_INT },
    { header: 'NIS', width: 11, align: 'center' },
    { header: 'Nama Siswa', width: 32, align: 'left' },
    { header: 'Kelas', width: 15, align: 'center' },
    { header: 'Status', width: 10, align: 'center' },
    { header: 'Orang Tua / Wali', width: 20, align: 'left' },
    { header: 'No. HP Wali', width: 15, align: 'center' },
    { header: 'Jml Tx', width: 8, align: 'center', numFmt: NUM_FMT_INT },
    { header: 'Saldo Awal (Rp)', width: 16, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Setoran Berjalan (Rp)', width: 18, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Total Penarikan (Rp)', width: 18, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Saldo Akhir (Rp)', width: 17, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Setor Terakhir', width: 15, align: 'center', numFmt: NUM_FMT_DATE },
  ]

  setBanner(
    ws,
    cols.length,
    title,
    `${subtitle}${opts?.filterNote ? `  |  ${opts.filterNote}` : ''}  |  Diekspor: ${exportTimestampLabel()}`,
  )

  const headerRow = 4
  styleHeaderRow(ws, headerRow, cols)

  const sorted = [...students].sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1
    if (a.className !== b.className) return a.className.localeCompare(b.className, 'id')
    return a.name.localeCompare(b.name, 'id')
  })

  if (sorted.length === 0) {
    ws.mergeCells(`A5:${colLetter(cols.length)}5`)
    const c = ws.getCell(5, 1)
    c.value = 'Belum ada data siswa.'
    styleDataCell(c, 'center', false, { color: PALETTE.muted })
  } else {
    let sumTx = 0
    let sumOpen = 0
    let sumDep = 0
    let sumWd = 0
    let sumBal = 0

    sorted.forEach((s, i) => {
      const rNum = headerRow + 1 + i
      const row = ws.getRow(rNum)
      row.height = 19
      const isZebra = i % 2 === 1
      const st = stats.get(s.id)
      const opening = st?.opening ?? 0
      const periodDep = st?.periodDep ?? 0
      const totalWd = st?.totalWd ?? 0
      const count = st?.count ?? 0
      sumTx += count
      sumOpen += opening
      sumDep += periodDep
      sumWd += totalWd
      sumBal += s.balance

      row.values = [
        i + 1,
        s.nis,
        s.name,
        s.className,
        s.active ? 'Aktif' : 'Alumni',
        s.parentName,
        s.parentPhone,
        count,
        opening,
        periodDep,
        totalWd,
        s.balance,
        st?.lastDate ? dateKeyToExcelDate(st.lastDate) : '-',
      ]

      cols.forEach((col, cIdx) => {
        const cell = row.getCell(cIdx + 1)
        let color: string | undefined
        let bg: string | undefined
        let bold = false
        if (cIdx === 4) {
          color = s.active ? PALETTE.depositText : PALETTE.muted
          bg = s.active ? PALETTE.depositBg : PALETTE.metaBg
        } else if (cIdx === 9 && periodDep > 0) {
          color = PALETTE.depositText
        } else if (cIdx === 10 && totalWd > 0) {
          color = PALETTE.withdrawalText
        } else if (cIdx === 11) {
          color = s.balance < 0 ? PALETTE.withdrawalText : PALETTE.text
          bold = true
        }
        styleDataCell(cell, col.align ?? 'left', isZebra, {
          numFmt: col.numFmt && !(cIdx === 12 && !st?.lastDate) ? col.numFmt : undefined,
          color,
          bg,
          bold,
        })
      })
    })

    const lastData = headerRow + sorted.length
    const totalR = lastData + 1
    ws.getRow(totalR).height = 22
    ws.mergeCells(`A${totalR}:G${totalR}`)
    ws.getCell(totalR, 1).value = `TOTAL (${sorted.length} siswa)`
    styleTotalCell(ws.getCell(totalR, 1), 'right')
    for (let c = 2; c <= 7; c++) styleTotalCell(ws.getCell(totalR, c), 'right')

    ws.getCell(totalR, 8).value = { formula: `SUM(H5:H${lastData})`, result: sumTx }
    styleTotalCell(ws.getCell(totalR, 8), 'center', { numFmt: NUM_FMT_INT })
    ws.getCell(totalR, 9).value = { formula: `SUM(I5:I${lastData})`, result: sumOpen }
    styleTotalCell(ws.getCell(totalR, 9), 'right', { numFmt: NUM_FMT_RUPIAH })
    ws.getCell(totalR, 10).value = { formula: `SUM(J5:J${lastData})`, result: sumDep }
    styleTotalCell(ws.getCell(totalR, 10), 'right', {
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.depositText,
    })
    ws.getCell(totalR, 11).value = { formula: `SUM(K5:K${lastData})`, result: sumWd }
    styleTotalCell(ws.getCell(totalR, 11), 'right', {
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.withdrawalText,
    })
    ws.getCell(totalR, 12).value = { formula: `SUM(L5:L${lastData})`, result: sumBal }
    styleTotalCell(ws.getCell(totalR, 12), 'right', { numFmt: NUM_FMT_RUPIAH })
    styleTotalCell(ws.getCell(totalR, 13), 'center')
  }

  applyColumnWidths(ws, cols)
  ws.views = [{ state: 'frozen', ySplit: headerRow }]
  ws.autoFilter = `A${headerRow}:${colLetter(cols.length)}${headerRow}`
  configurePrintSetup(ws, 'landscape')
}

function writeTransactionsSheet(
  ws: WorksheetInstance,
  title: string,
  subtitle: string,
  transactions: Transaction[],
  allChronological?: Transaction[],
): void {
  const chrono = sortTransactionsChronologically(transactions)
  const balances = computeRunningBalances(
    allChronological ? allChronological : chrono,
  )

  setBanner(
    ws,
    FULL_TX_COLS.length,
    title,
    `${subtitle}  |  Total: ${chrono.length} transaksi  |  Diekspor: ${exportTimestampLabel()}`,
  )
  writeStudentTransactionHistoryBlock(ws, 4, chrono, balances, FULL_TX_COLS)
  applyColumnWidths(ws, FULL_TX_COLS)
  ws.views = [{ state: 'frozen', ySplit: 4 }]
  ws.autoFilter = `A4:${colLetter(FULL_TX_COLS.length)}4`
  configurePrintSetup(ws, 'landscape')
}

function writeBankDepositsSheets(
  wsMonthly: WorksheetInstance,
  wsHistory: WorksheetInstance,
  state: SavingsState,
  includeBannerMeta?: string,
): void {
  const monthMap = new Map<
    string,
    { monthKey: string; studentDeposits: number; studentWithdrawals: number; bankDeposited: number; count: number }
  >()
  const ensure = (ym: string) => {
    let row = monthMap.get(ym)
    if (!row) {
      row = { monthKey: ym, studentDeposits: 0, studentWithdrawals: 0, bankDeposited: 0, count: 0 }
      monthMap.set(ym, row)
    }
    return row
  }

  for (const tx of state.transactions) {
    const r = ensure(getTransactionDateKey(tx).slice(0, 7))
    if (tx.type === 'Setor') r.studentDeposits += tx.amount
    else r.studentWithdrawals += tx.amount
  }
  for (const bd of state.bankDeposits) {
    const r = ensure(bd.monthKey)
    r.bankDeposited += bd.amount
    r.count += 1
  }

  const rows = Array.from(monthMap.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey))
  const totalBankDeposited = state.bankDeposits.reduce((s, b) => s + b.amount, 0)
  const openingTotal = rows.filter((r) => r.monthKey === '2026-07').reduce((s, r) => s + (r.studentDeposits - r.studentWithdrawals), 0)
  const activeNet = rows.filter((r) => r.monthKey !== '2026-07').reduce((s, r) => s + (r.studentDeposits - r.studentWithdrawals), 0)
  const totalBal = state.students.filter((s) => s.active).reduce((s, x) => s + x.balance, 0)

  const mCols: ColSpec[] = [
    { header: 'No', width: 6, align: 'center', numFmt: NUM_FMT_INT },
    { header: 'Bulan Tabungan', width: 25, align: 'left' },
    { header: 'Setoran Siswa (Rp)', width: 18, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Penarikan Siswa (Rp)', width: 18, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Arus Bersih Kas (Rp)', width: 19, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Disetor ke Bank (Rp)', width: 19, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Selisih Kas vs Bank (Rp)', width: 21, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Status', width: 16, align: 'center' },
    { header: 'Jml Setor', width: 11, align: 'center', numFmt: NUM_FMT_INT },
  ]

  setBanner(
    wsMonthly,
    mCols.length,
    `${SCHOOL_NAME} — REKAP SETORAN TABUNGAN KE BANK`,
    `${includeBannerMeta ?? `Tahun Ajaran: ${state.academicYear}`}  |  Diekspor: ${exportTimestampLabel()}`,
  )
  addKpiStrip(wsMonthly, 4, [
    {
      label: 'TOTAL DISETOR KE BANK',
      value: totalBankDeposited,
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.depositText,
      colStart: 1,
      colEnd: 2,
    },
    {
      label: 'ARUS BERSIH BERJALAN',
      value: activeNet,
      numFmt: NUM_FMT_RUPIAH,
      colStart: 3,
      colEnd: 4,
    },
    {
      label: 'SELISIH KAS VS BANK',
      value: activeNet - totalBankDeposited,
      numFmt: NUM_FMT_RUPIAH,
      color: activeNet - totalBankDeposited > 0 ? PALETTE.auditText : PALETTE.depositText,
      colStart: 5,
      colEnd: 6,
    },
    {
      label: 'TOTAL SALDO AKTIF (INC. SA)',
      value: totalBal,
      numFmt: NUM_FMT_RUPIAH,
      colStart: 7,
      colEnd: 9,
    },
  ])

  wsMonthly.getRow(6).height = 10
  const noteRow = 7
  wsMonthly.mergeCells(`A${noteRow}:I${noteRow}`)
  const noteCell = wsMonthly.getCell(`A${noteRow}`)
  noteCell.value = `Catatan: Saldo Awal Juli 2026 sebesar Rp ${openingTotal.toLocaleString('id-ID')} ditampilkan terpisah pada tabel bulanan di bawah.`
  noteCell.font = { name: FONT_NAME, size: 9, italic: true, color: { argb: PALETTE.muted } }
  wsMonthly.getRow(noteRow).height = 18

  const headerMRow = 8
  styleHeaderRow(wsMonthly, headerMRow, mCols)

  if (rows.length > 0) {
    let sumDep = 0
    let sumWd = 0
    let sumBank = 0
    let sumCnt = 0
    rows.forEach((r, i) => {
      const rn = headerMRow + 1 + i
      const row = wsMonthly.getRow(rn)
      row.height = 20
      const isZebra = i % 2 === 1
      const net = r.studentDeposits - r.studentWithdrawals
      const diff = net - r.bankDeposited
      const status =
        r.bankDeposited === 0 && net > 0
          ? 'Belum Setor'
          : diff === 0
            ? 'Sesuai (Lunas)'
            : diff > 0
              ? 'Belum Lengkap'
              : 'Lebih Setor'
      sumDep += r.studentDeposits
      sumWd += r.studentWithdrawals
      sumBank += r.bankDeposited
      sumCnt += r.count

      row.values = [
        i + 1,
        formatMonthKey(r.monthKey, { annotateOpening: true }),
        r.studentDeposits,
        r.studentWithdrawals,
        { formula: `C${rn}-D${rn}`, result: net },
        r.bankDeposited,
        { formula: `E${rn}-F${rn}`, result: diff },
        status,
        r.count,
      ]

      mCols.forEach((col, cIdx) => {
        const cell = row.getCell(cIdx + 1)
        let color: string | undefined
        let bg: string | undefined
        let bold = false
        if (cIdx === 2 && r.studentDeposits > 0) color = PALETTE.depositText
        if (cIdx === 3 && r.studentWithdrawals > 0) color = PALETTE.withdrawalText
        if (cIdx === 4 || cIdx === 5) bold = true
        if (cIdx === 6) {
          color = diff > 0 ? PALETTE.auditText : diff < 0 ? PALETTE.muted : PALETTE.depositText
          bold = true
        }
        if (cIdx === 7) {
          color = diff === 0 ? PALETTE.depositText : diff > 0 ? PALETTE.auditText : PALETTE.text
          bg = diff === 0 ? PALETTE.depositBg : diff > 0 ? PALETTE.auditBg : PALETTE.metaBg
          bold = true
        }
        styleDataCell(cell, col.align ?? 'left', isZebra, {
          numFmt: col.numFmt,
          color,
          bg,
          bold,
        })
      })
    })

    const lastMRow = headerMRow + rows.length
    const totMRow = lastMRow + 1
    wsMonthly.getRow(totMRow).height = 22
    wsMonthly.mergeCells(`A${totMRow}:B${totMRow}`)
    wsMonthly.getCell(totMRow, 1).value = 'TOTAL KESELURUHAN'
    styleTotalCell(wsMonthly.getCell(totMRow, 1), 'right')
    styleTotalCell(wsMonthly.getCell(totMRow, 2), 'right')
    wsMonthly.getCell(totMRow, 3).value = { formula: `SUM(C9:C${lastMRow})`, result: sumDep }
    styleTotalCell(wsMonthly.getCell(totMRow, 3), 'right', { numFmt: NUM_FMT_RUPIAH, color: PALETTE.depositText })
    wsMonthly.getCell(totMRow, 4).value = { formula: `SUM(D9:D${lastMRow})`, result: sumWd }
    styleTotalCell(wsMonthly.getCell(totMRow, 4), 'right', { numFmt: NUM_FMT_RUPIAH, color: PALETTE.withdrawalText })
    wsMonthly.getCell(totMRow, 5).value = { formula: `C${totMRow}-D${totMRow}`, result: sumDep - sumWd }
    styleTotalCell(wsMonthly.getCell(totMRow, 5), 'right', { numFmt: NUM_FMT_RUPIAH })
    wsMonthly.getCell(totMRow, 6).value = { formula: `SUM(F9:F${lastMRow})`, result: sumBank }
    styleTotalCell(wsMonthly.getCell(totMRow, 6), 'right', { numFmt: NUM_FMT_RUPIAH })
    wsMonthly.getCell(totMRow, 7).value = {
      formula: `E${totMRow}-F${totMRow}`,
      result: sumDep - sumWd - sumBank,
    }
    styleTotalCell(wsMonthly.getCell(totMRow, 7), 'right', { numFmt: NUM_FMT_RUPIAH })
    styleTotalCell(wsMonthly.getCell(totMRow, 8), 'center')
    wsMonthly.getCell(totMRow, 9).value = { formula: `SUM(I9:I${lastMRow})`, result: sumCnt }
    styleTotalCell(wsMonthly.getCell(totMRow, 9), 'center', { numFmt: NUM_FMT_INT })
  }

  applyColumnWidths(wsMonthly, mCols)
  wsMonthly.views = [{ state: 'frozen', ySplit: headerMRow }]
  wsMonthly.autoFilter = `A${headerMRow}:${colLetter(mCols.length)}${headerMRow}`
  configurePrintSetup(wsMonthly, 'landscape')

  // History sheet
  const hCols: ColSpec[] = [
    { header: 'No', width: 6, align: 'center', numFmt: NUM_FMT_INT },
    { header: 'Tgl. Setor', width: 14, align: 'center', numFmt: NUM_FMT_DATE },
    { header: 'Untuk Bulan', width: 22, align: 'left' },
    { header: 'Nama Bank', width: 20, align: 'left' },
    { header: 'No. Rekening', width: 18, align: 'center' },
    { header: 'No. Slip / Bukti', width: 18, align: 'center' },
    { header: 'Nominal Cash (Rp)', width: 19, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Penyetor', width: 18, align: 'left' },
    { header: 'Catatan', width: 28, align: 'left' },
  ]
  setBanner(
    wsHistory,
    hCols.length,
    `${SCHOOL_NAME} — RIWAYAT SETORAN TUNAI KE BANK`,
    `Tahun Ajaran: ${state.academicYear}  |  Total: ${state.bankDeposits.length} catatan  |  Diekspor: ${exportTimestampLabel()}`,
  )
  styleHeaderRow(wsHistory, 4, hCols)

  const sortedDeposits = [...state.bankDeposits].sort((a, b) => {
    if (a.depositDate !== b.depositDate) return a.depositDate.localeCompare(b.depositDate)
    return a.createdAt.localeCompare(b.createdAt)
  })

  if (sortedDeposits.length === 0) {
    wsHistory.mergeCells(`A5:${colLetter(hCols.length)}5`)
    const c = wsHistory.getCell(5, 1)
    c.value = 'Belum ada catatan setoran tunai ke bank.'
    styleDataCell(c, 'center', false, { color: PALETTE.muted })
    wsHistory.getRow(5).height = 24
  } else {
    let sumAmt = 0
    sortedDeposits.forEach((bd, i) => {
      const rNum = 5 + i
      const row = wsHistory.getRow(rNum)
      row.height = 19
      sumAmt += bd.amount
      row.values = [
        i + 1,
        dateKeyToExcelDate(bd.depositDate),
        formatMonthKey(bd.monthKey, { annotateOpening: true }),
        bd.bankName,
        bd.accountNumber || '-',
        bd.referenceNo || '-',
        bd.amount,
        bd.actorName,
        bd.note || '-',
      ]
      hCols.forEach((col, cIdx) => {
        styleDataCell(row.getCell(cIdx + 1), col.align ?? 'left', i % 2 === 1, {
          numFmt: col.numFmt,
          color: cIdx === 6 ? PALETTE.depositText : undefined,
          bold: cIdx === 6,
        })
      })
    })
    const totR = 5 + sortedDeposits.length
    wsHistory.getRow(totR).height = 22
    wsHistory.mergeCells(`A${totR}:F${totR}`)
    wsHistory.getCell(totR, 1).value = `TOTAL (${sortedDeposits.length} setoran)`
    styleTotalCell(wsHistory.getCell(totR, 1), 'right')
    for (let c = 2; c <= 6; c++) styleTotalCell(wsHistory.getCell(totR, c), 'right')
    wsHistory.getCell(totR, 7).value = { formula: `SUM(G5:G${totR - 1})`, result: sumAmt }
    styleTotalCell(wsHistory.getCell(totR, 7), 'right', {
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.depositText,
    })
    styleTotalCell(wsHistory.getCell(totR, 8), 'left')
    styleTotalCell(wsHistory.getCell(totR, 9), 'left')
  }

  applyColumnWidths(wsHistory, hCols)
  wsHistory.views = [{ state: 'frozen', ySplit: 4 }]
  wsHistory.autoFilter = `A4:${colLetter(hCols.length)}4`
  configurePrintSetup(wsHistory, 'landscape')
}

function writeAuditSheet(ws: WorksheetInstance, state: SavingsState): void {
  const cols: ColSpec[] = [
    { header: 'No', width: 6, align: 'center', numFmt: NUM_FMT_INT },
    { header: 'Waktu', width: 22, align: 'center' },
    { header: 'Aksi', width: 11, align: 'center' },
    { header: 'No. Struk', width: 18, align: 'center' },
    { header: 'NIS', width: 11, align: 'center' },
    { header: 'Nama Siswa', width: 28, align: 'left' },
    { header: 'Kelas', width: 15, align: 'center' },
    { header: 'Nominal Sebelum (Rp)', width: 19, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Nominal Sesudah (Rp)', width: 19, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Selisih (Rp)', width: 17, align: 'right', numFmt: NUM_FMT_RUPIAH_SIGNED },
    { header: 'Penginput', width: 18, align: 'left' },
    { header: 'Peran', width: 12, align: 'center' },
    { header: 'Alasan Perubahan / Hapus', width: 32, align: 'left' },
    { header: 'Status Tinjauan', width: 15, align: 'center' },
  ]
  setBanner(
    ws,
    cols.length,
    `${SCHOOL_NAME} — LOG AKTIVITAS, KOREKSI & PENGHAPUSAN`,
    `Tahun Ajaran: ${state.academicYear}  |  Total: ${state.auditLogs.length} log  |  Diekspor: ${exportTimestampLabel()}`,
  )
  styleHeaderRow(ws, 4, cols)

  if (state.auditLogs.length === 0) {
    ws.mergeCells(`A5:${colLetter(cols.length)}5`)
    const c = ws.getCell(5, 1)
    c.value = 'Belum ada catatan koreksi atau penghapusan transaksi.'
    styleDataCell(c, 'center', false, { color: PALETTE.muted })
    ws.getRow(5).height = 24
  } else {
    state.auditLogs.forEach((log, i) => {
      const rn = 5 + i
      const row = ws.getRow(rn)
      row.height = 19
      const isDel = log.action === 'delete'
      const diff = log.newAmount - log.previousAmount
      row.values = [
        i + 1,
        formatFullDateTime(log.createdAt),
        isDel ? 'Hapus' : 'Edit',
        log.receiptNo,
        log.studentNis,
        log.studentName,
        log.className,
        log.previousAmount,
        log.newAmount,
        { formula: `I${rn}-H${rn}`, result: diff },
        log.actorName,
        log.actorRole,
        log.reason,
        log.acknowledged ? 'Ditinjau' : 'Belum Ditinjau',
      ]
      cols.forEach((col, cIdx) => {
        let color: string | undefined
        let bg: string | undefined
        let bold = false
        if (cIdx === 2) {
          color = isDel ? PALETTE.withdrawalText : PALETTE.auditText
          bg = isDel ? PALETTE.withdrawalBg : PALETTE.auditBg
          bold = true
        } else if (cIdx === 9) {
          color = diff > 0 ? PALETTE.depositText : diff < 0 ? PALETTE.withdrawalText : undefined
          bold = true
        } else if (cIdx === 13) {
          color = log.acknowledged ? PALETTE.depositText : PALETTE.auditText
          bg = log.acknowledged ? PALETTE.depositBg : PALETTE.auditBg
        }
        styleDataCell(row.getCell(cIdx + 1), col.align ?? 'left', i % 2 === 1, {
          numFmt: col.numFmt,
          color,
          bg,
          bold,
        })
      })
    })
  }

  applyColumnWidths(ws, cols)
  ws.views = [{ state: 'frozen', ySplit: 4 }]
  ws.autoFilter = `A4:${colLetter(cols.length)}4`
  configurePrintSetup(ws, 'landscape')
}

function writeOverviewSheet(
  ws: WorksheetInstance,
  state: SavingsState,
  classesToInclude: SchoolClass[],
  filteredTransactions: Transaction[],
  opts: {
    title: string
    periodLabel: string
    classSheetLinks?: Map<string, string>
  },
): void {
  const activeStudentsAll = state.students.filter(
    (s) => s.active && classesToInclude.some((c) => c.id === s.classId),
  )
  const alumniCount = state.students.filter((s) => !s.active).length
  const totalBalance = activeStudentsAll.reduce((s, x) => s + x.balance, 0)
  const totalDeposits = filteredTransactions
    .filter((t) => t.type === 'Setor')
    .reduce((s, t) => s + t.amount, 0)
  const totalWithdrawals = filteredTransactions
    .filter((t) => t.type === 'Tarik')
    .reduce((s, t) => s + t.amount, 0)
  const totalBankDeposited = state.bankDeposits.reduce((s, b) => s + b.amount, 0)

  const cols: ColSpec[] = [
    { header: 'No', width: 5, align: 'center', numFmt: NUM_FMT_INT },
    { header: 'Kelas', width: 24, align: 'left' },
    { header: 'Tingkat', width: 9, align: 'center', numFmt: NUM_FMT_INT },
    { header: 'Wali Kelas', width: 22, align: 'left' },
    { header: 'Ruang', width: 11, align: 'center' },
    { header: 'Siswa Aktif', width: 11, align: 'center', numFmt: NUM_FMT_INT },
    { header: 'Menabung Terbaru', width: 12, align: 'center', numFmt: NUM_FMT_INT },
    { header: 'Partisipasi', width: 12, align: 'center', numFmt: NUM_FMT_PCT },
    { header: 'Setoran (Rp)', width: 18, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Penarikan (Rp)', width: 18, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Arus Bersih (Rp)', width: 18, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Saldo Akhir (Rp)', width: 18, align: 'right', numFmt: NUM_FMT_RUPIAH },
  ]

  setBanner(
    ws,
    cols.length,
    opts.title,
    `Tahun Ajaran: ${state.academicYear}  |  Periode: ${opts.periodLabel}  |  Kelas: ${classesToInclude.length}  |  Siswa Aktif: ${activeStudentsAll.length}  |  Alumni: ${alumniCount}  |  Diekspor: ${exportTimestampLabel()}`,
  )

  addKpiStrip(ws, 4, [
    {
      label: 'TOTAL SALDO AKTIF',
      value: totalBalance,
      numFmt: NUM_FMT_RUPIAH,
      colStart: 1,
      colEnd: 3,
    },
    {
      label: `SETORAN (${opts.periodLabel.toUpperCase()})`,
      value: totalDeposits,
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.depositText,
      colStart: 4,
      colEnd: 6,
    },
    {
      label: `PENARIKAN (${opts.periodLabel.toUpperCase()})`,
      value: totalWithdrawals,
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.withdrawalText,
      colStart: 7,
      colEnd: 9,
    },
    {
      label: 'TOTAL DISETOR KE BANK',
      value: totalBankDeposited,
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.depositText,
      colStart: 10,
      colEnd: 12,
    },
  ])

  ws.getRow(6).height = 10
  const hint = opts.classSheetLinks
    ? 'A. Rekap Tabungan per Kelas (klik nama kelas untuk membuka detail & riwayat kelas)'
    : 'A. Rekap Tabungan per Kelas'
  addSectionTitle(ws, 7, cols.length, hint)
  const headerRow = 8
  styleHeaderRow(ws, headerRow, cols)

  const flowByClass = new Map<string, { dep: number; wd: number }>()
  for (const tx of filteredTransactions) {
    const entry = flowByClass.get(tx.classId) ?? { dep: 0, wd: 0 }
    if (tx.type === 'Setor') entry.dep += tx.amount
    else entry.wd += tx.amount
    flowByClass.set(tx.classId, entry)
  }

  let sumStudents = 0
  let sumSaved = 0
  let sumDep = 0
  let sumWd = 0
  let sumBal = 0

  classesToInclude.forEach((cls, i) => {
    const rn = headerRow + 1 + i
    const row = ws.getRow(rn)
    row.height = 19.5
    const members = state.students.filter((s) => s.active && s.classId === cls.id)
    const savedCount = members.filter((s) => s.savedToday).length
    const bal = members.reduce((s, x) => s + x.balance, 0)
    const flow = flowByClass.get(cls.id) ?? { dep: 0, wd: 0 }
    const partPct = members.length > 0 ? savedCount / members.length : 0

    sumStudents += members.length
    sumSaved += savedCount
    sumDep += flow.dep
    sumWd += flow.wd
    sumBal += bal

    const targetSheet = opts.classSheetLinks?.get(cls.id)
    row.values = [
      i + 1,
      targetSheet
        ? { text: cls.name, hyperlink: sheetLinkTarget(targetSheet, 'A1') }
        : cls.name,
      cls.grade,
      cls.teacherName,
      cls.room,
      members.length,
      savedCount,
      { formula: `IF(F${rn}>0,G${rn}/F${rn},0)`, result: partPct },
      flow.dep,
      flow.wd,
      { formula: `I${rn}-J${rn}`, result: flow.dep - flow.wd },
      bal,
    ]

    cols.forEach((col, cIdx) => {
      const cell = row.getCell(cIdx + 1)
      let color: string | undefined
      let bold = false
      let underline = false
      if (cIdx === 1) {
        bold = true
        if (targetSheet) {
          color = PALETTE.linkText
          underline = true
        }
      } else if (cIdx === 8 && flow.dep > 0) {
        color = PALETTE.depositText
      } else if (cIdx === 9 && flow.wd > 0) {
        color = PALETTE.withdrawalText
      } else if (cIdx === 11) {
        bold = true
      }
      styleDataCell(cell, col.align ?? 'left', i % 2 === 1, {
        numFmt: col.numFmt,
        color,
        bold,
        underline,
      })
    })
  })

  let cursor = headerRow + Math.max(classesToInclude.length, 1) + 1
  if (classesToInclude.length > 0) {
    const lastR = headerRow + classesToInclude.length
    ws.getRow(cursor).height = 22
    ws.mergeCells(`A${cursor}:E${cursor}`)
    ws.getCell(cursor, 1).value = `TOTAL (${classesToInclude.length} kelas)`
    styleTotalCell(ws.getCell(cursor, 1), 'right')
    for (let c = 2; c <= 5; c++) styleTotalCell(ws.getCell(cursor, c), 'right')

    ws.getCell(cursor, 6).value = { formula: `SUM(F9:F${lastR})`, result: sumStudents }
    styleTotalCell(ws.getCell(cursor, 6), 'center', { numFmt: NUM_FMT_INT })
    ws.getCell(cursor, 7).value = { formula: `SUM(G9:G${lastR})`, result: sumSaved }
    styleTotalCell(ws.getCell(cursor, 7), 'center', { numFmt: NUM_FMT_INT })
    ws.getCell(cursor, 8).value = {
      formula: `IF(F${cursor}>0,G${cursor}/F${cursor},0)`,
      result: sumStudents > 0 ? sumSaved / sumStudents : 0,
    }
    styleTotalCell(ws.getCell(cursor, 8), 'center', { numFmt: NUM_FMT_PCT })
    ws.getCell(cursor, 9).value = { formula: `SUM(I9:I${lastR})`, result: sumDep }
    styleTotalCell(ws.getCell(cursor, 9), 'right', {
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.depositText,
    })
    ws.getCell(cursor, 10).value = { formula: `SUM(J9:J${lastR})`, result: sumWd }
    styleTotalCell(ws.getCell(cursor, 10), 'right', {
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.withdrawalText,
    })
    ws.getCell(cursor, 11).value = { formula: `I${cursor}-J${cursor}`, result: sumDep - sumWd }
    styleTotalCell(ws.getCell(cursor, 11), 'right', { numFmt: NUM_FMT_RUPIAH })
    ws.getCell(cursor, 12).value = { formula: `SUM(L9:L${lastR})`, result: sumBal }
    styleTotalCell(ws.getCell(cursor, 12), 'right', { numFmt: NUM_FMT_RUPIAH })
    cursor += 2
  }

  // Monthly cash flow mini-table inside Overview
  const monthKeys = Array.from(
    new Set([
      ...filteredTransactions.map((t) => getTransactionDateKey(t).slice(0, 7)),
      ...state.bankDeposits.map((b) => b.monthKey),
    ]),
  ).sort((a, b) => a.localeCompare(b))

  if (monthKeys.length > 0) {
    addSectionTitle(ws, cursor, 7, 'B. Ringkasan Arus Kas & Setoran Bank per Bulan')
    const mhRow = cursor + 1
    const mHeaders: ColSpec[] = [
      { header: 'No', width: 5, align: 'center', numFmt: NUM_FMT_INT },
      { header: 'Bulan', width: 22, align: 'left' },
      { header: 'Setoran Siswa (Rp)', width: 18, align: 'right', numFmt: NUM_FMT_RUPIAH },
      { header: 'Penarikan Siswa (Rp)', width: 18, align: 'right', numFmt: NUM_FMT_RUPIAH },
      { header: 'Arus Bersih (Rp)', width: 18, align: 'right', numFmt: NUM_FMT_RUPIAH },
      { header: 'Disetor ke Bank (Rp)', width: 18, align: 'right', numFmt: NUM_FMT_RUPIAH },
      { header: 'Selisih (Rp)', width: 18, align: 'right', numFmt: NUM_FMT_RUPIAH },
    ]
    mHeaders.forEach((col, i) => {
      const cell = ws.getRow(mhRow).getCell(i + 1)
      cell.value = col.header
      cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: PALETTE.headerText } }
      cell.fill = solidFill(PALETTE.subHeaderBg)
      cell.alignment = { vertical: 'middle', horizontal: col.align ?? 'left', wrapText: true }
      cell.border = HEADER_BORDER
    })
    ws.getRow(mhRow).height = 24

    let mDepTotal = 0
    let mWdTotal = 0
    let mBankTotal = 0
    monthKeys.forEach((ym, i) => {
      const rn = mhRow + 1 + i
      const row = ws.getRow(rn)
      row.height = 19
      const dep = filteredTransactions
        .filter((t) => getTransactionDateKey(t).startsWith(ym) && t.type === 'Setor')
        .reduce((s, t) => s + t.amount, 0)
      const wd = filteredTransactions
        .filter((t) => getTransactionDateKey(t).startsWith(ym) && t.type === 'Tarik')
        .reduce((s, t) => s + t.amount, 0)
      const bank = state.bankDeposits
        .filter((b) => b.monthKey === ym)
        .reduce((s, b) => s + b.amount, 0)
      mDepTotal += dep
      mWdTotal += wd
      mBankTotal += bank

      row.values = [
        i + 1,
        formatMonthKey(ym, { annotateOpening: true }),
        dep,
        wd,
        { formula: `C${rn}-D${rn}`, result: dep - wd },
        bank,
        { formula: `E${rn}-F${rn}`, result: dep - wd - bank },
      ]
      mHeaders.forEach((col, cIdx) => {
        styleDataCell(row.getCell(cIdx + 1), col.align ?? 'left', i % 2 === 1, {
          numFmt: col.numFmt,
          color:
            cIdx === 2 && dep > 0
              ? PALETTE.depositText
              : cIdx === 3 && wd > 0
                ? PALETTE.withdrawalText
                : cIdx === 6 && dep - wd - bank > 0
                  ? PALETTE.auditText
                  : undefined,
          bold: cIdx === 4 || cIdx === 6,
        })
      })
    })

    const mLast = mhRow + monthKeys.length
    const mTot = mLast + 1
    ws.getRow(mTot).height = 22
    ws.mergeCells(`A${mTot}:B${mTot}`)
    ws.getCell(mTot, 1).value = 'TOTAL'
    styleTotalCell(ws.getCell(mTot, 1), 'right')
    styleTotalCell(ws.getCell(mTot, 2), 'right')
    ws.getCell(mTot, 3).value = { formula: `SUM(C${mhRow + 1}:C${mLast})`, result: mDepTotal }
    styleTotalCell(ws.getCell(mTot, 3), 'right', {
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.depositText,
    })
    ws.getCell(mTot, 4).value = { formula: `SUM(D${mhRow + 1}:D${mLast})`, result: mWdTotal }
    styleTotalCell(ws.getCell(mTot, 4), 'right', {
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.withdrawalText,
    })
    ws.getCell(mTot, 5).value = {
      formula: `C${mTot}-D${mTot}`,
      result: mDepTotal - mWdTotal,
    }
    styleTotalCell(ws.getCell(mTot, 5), 'right', { numFmt: NUM_FMT_RUPIAH })
    ws.getCell(mTot, 6).value = { formula: `SUM(F${mhRow + 1}:F${mLast})`, result: mBankTotal }
    styleTotalCell(ws.getCell(mTot, 6), 'right', { numFmt: NUM_FMT_RUPIAH })
    ws.getCell(mTot, 7).value = {
      formula: `E${mTot}-F${mTot}`,
      result: mDepTotal - mWdTotal - mBankTotal,
    }
    styleTotalCell(ws.getCell(mTot, 7), 'right', { numFmt: NUM_FMT_RUPIAH })
  }

  applyColumnWidths(ws, cols)
  ws.views = [{ state: 'frozen', ySplit: headerRow }]
  configurePrintSetup(ws, 'landscape')
}

/* ========================================================================== */
/* PUBLIC EXPORT FUNCTIONS                                                     */
/* ========================================================================== */

/**
 * 1. FULL BACKUP WORKBOOK (Reports Page -> "Backup Lengkap Excel")
 *    Contains: Ringkasan (with links to each class sheet), Semua Siswa,
 *    Riwayat Transaksi, Setor ke Bank, Log Audit, plus 1 dedicated sheet
 *    per class (and Alumni if any) showing per-student monthly breakdown
 *    and complete transaction history!
 */
export async function exportFullBackupWorkbook(state: SavingsState): Promise<{
  filename: string
  sheetCount: number
  studentCount: number
  txCount: number
}> {
  const wb = await createWorkbook(`Backup Tabungan Siswa — ${SCHOOL_NAME}`)
  const usedNames = new Set<string>()

  const overviewName = sanitizeSheetName('Ringkasan', usedNames)
  const studentsName = sanitizeSheetName('Semua Siswa', usedNames)
  const historyName = sanitizeSheetName('Riwayat Transaksi', usedNames)
  const bankMonthlyName = sanitizeSheetName('Rekap Setor Bank', usedNames)
  const bankHistoryName = sanitizeSheetName('Riwayat Setor Bank', usedNames)
  const auditName = sanitizeSheetName('Log Audit', usedNames)

  // Pre-allocate unique sheet names for every class so Overview hyperlinks work
  const classSheetLinks = new Map<string, string>()
  for (const cls of state.classes) {
    classSheetLinks.set(cls.id, sanitizeSheetName(cls.name, usedNames))
  }
  const alumniStudents = state.students.filter((s) => !s.active)
  const alumniSheetName = alumniStudents.length > 0 ? sanitizeSheetName('Alumni', usedNames) : null

  const chronoAll = sortTransactionsChronologically(state.transactions)
  const runningBalances = computeRunningBalances(chronoAll)
  const monthKeys = collectMonthKeys(state)

  // Sheet 1: Ringkasan
  const wsOverview = wb.addWorksheet(overviewName)
  writeOverviewSheet(wsOverview, state, state.classes, state.transactions, {
    title: `${SCHOOL_NAME} — BACKUP LENGKAP TABUNGAN SISWA`,
    periodLabel: 'Seluruh Periode',
    classSheetLinks,
  })

  // Sheet 2: Semua Siswa
  const wsStudents = wb.addWorksheet(studentsName)
  writeStudentsMasterSheet(
    wsStudents,
    `${SCHOOL_NAME} — DAFTAR LENGKAP TABUNGAN SISWA`,
    `Tahun Ajaran: ${state.academicYear}  |  Total: ${state.students.length} siswa (Aktif & Alumni)`,
    state.students,
    state.transactions,
  )

  // Sheet 3: Riwayat Transaksi (Chronological with running balance per student)
  const wsHistory = wb.addWorksheet(historyName)
  writeTransactionsSheet(
    wsHistory,
    `${SCHOOL_NAME} — RIWAYAT LENGKAP TRANSAKSI TABUNGAN`,
    `Tahun Ajaran: ${state.academicYear}  |  Seluruh mutasi kronologis`,
    chronoAll,
    chronoAll,
  )

  // Sheets 4 & 5: Bank Deposits
  const wsBankMonthly = wb.addWorksheet(bankMonthlyName)
  const wsBankHistory = wb.addWorksheet(bankHistoryName)
  writeBankDepositsSheets(wsBankMonthly, wsBankHistory, state)

  // Sheet 6: Audit Log
  const wsAudit = wb.addWorksheet(auditName)
  writeAuditSheet(wsAudit, state)

  // Group transactions & active students by class once (O(n))
  const txsByClass = new Map<string, Transaction[]>()
  for (const tx of chronoAll) {
    const bucket = txsByClass.get(tx.classId)
    if (bucket) bucket.push(tx)
    else txsByClass.set(tx.classId, [tx])
  }
  const activeByClass = new Map<string, Student[]>()
  for (const s of state.students) {
    if (!s.active) continue
    const bucket = activeByClass.get(s.classId)
    if (bucket) bucket.push(s)
    else activeByClass.set(s.classId, [s])
  }

  // Sheets 7..N: Dedicated sheet for EVERY class (students + monthly pivot + history)
  for (const cls of state.classes) {
    const sName = classSheetLinks.get(cls.id) as string
    const wsCls = wb.addWorksheet(sName)
    const clsStudents = activeByClass.get(cls.id) ?? []
    const clsTxs = txsByClass.get(cls.id) ?? []
    writeClassSheetContent(
      wsCls,
      `KELAS ${cls.name}`,
      cls.teacherName,
      cls.room && cls.room !== '-' ? cls.room : '-',
      clsStudents,
      clsTxs,
      runningBalances,
      monthKeys,
      overviewName,
    )
  }

  // Optional Alumni sheet
  if (alumniSheetName && alumniStudents.length > 0) {
    const alumniIds = new Set(alumniStudents.map((s) => s.id))
    const alumniTxs = chronoAll.filter((t) => alumniIds.has(t.studentId))
    const wsAlumni = wb.addWorksheet(alumniSheetName)
    writeClassSheetContent(
      wsAlumni,
      'ARSIP ALUMNI',
      '-',
      'Arsip',
      alumniStudents,
      alumniTxs,
      runningBalances,
      monthKeys,
      overviewName,
    )
  }

  const filename = `backup-tabungan-siswa-${todayFileStamp()}.xlsx`
  await downloadWorkbook(wb, filename)
  return {
    filename,
    sheetCount: wb.worksheets.length,
    studentCount: state.students.length,
    txCount: state.transactions.length,
  }
}

/**
 * 2. CLASS REPORT WORKBOOK (Reports Page -> filtered "Export Excel")
 */
export async function exportClassReportWorkbook(
  state: SavingsState,
  opts: { gradeFilter: 'Semua' | number; monthFilter: string },
): Promise<{ filename: string; classCount: number }> {
  const wb = await createWorkbook(`Laporan Tabungan per Kelas — ${SCHOOL_NAME}`)
  const used = new Set<string>()
  const classes = state.classes.filter(
    (c) => opts.gradeFilter === 'Semua' || c.grade === opts.gradeFilter,
  )
  const classIds = new Set(classes.map((c) => c.id))
  const filteredTxs = state.transactions.filter((tx) => {
    if (!classIds.has(tx.classId)) return false
    if (opts.monthFilter !== 'Semua' && !getTransactionDateKey(tx).startsWith(opts.monthFilter)) {
      return false
    }
    return true
  })
  const students = state.students.filter((s) => s.active && classIds.has(s.classId))
  const periodLabel =
    opts.monthFilter === 'Semua'
      ? 'Seluruh Periode'
      : formatMonthKey(opts.monthFilter, { annotateOpening: true })
  const gradeNote = opts.gradeFilter === 'Semua' ? 'Semua Tingkat' : `Tingkat Kelas ${opts.gradeFilter}`

  const wsOverview = wb.addWorksheet(sanitizeSheetName('Rekap per Kelas', used))
  writeOverviewSheet(wsOverview, state, classes, filteredTxs, {
    title: `${SCHOOL_NAME} — LAPORAN TABUNGAN PER KELAS (${gradeNote.toUpperCase()})`,
    periodLabel,
  })

  const wsStudents = wb.addWorksheet(sanitizeSheetName('Detail Siswa', used))
  writeStudentsMasterSheet(
    wsStudents,
    `${SCHOOL_NAME} — DETAIL TABUNGAN SISWA (${gradeNote.toUpperCase()})`,
    `Tahun Ajaran: ${state.academicYear}  |  Periode Mutasi: ${periodLabel}`,
    students,
    filteredTxs,
  )

  const wsTxs = wb.addWorksheet(sanitizeSheetName('Mutasi Periode', used))
  writeTransactionsSheet(
    wsTxs,
    `${SCHOOL_NAME} — MUTASI TABUNGAN (${gradeNote.toUpperCase()})`,
    `Tahun Ajaran: ${state.academicYear}  |  Periode: ${periodLabel}`,
    filteredTxs,
    sortTransactionsChronologically(state.transactions),
  )

  const periodSlug = opts.monthFilter === 'Semua' ? 'semua-bulan' : opts.monthFilter
  const gradeSlug = opts.gradeFilter === 'Semua' ? '' : `-kls${opts.gradeFilter}`
  const filename = `laporan-per-kelas${gradeSlug}-${periodSlug}.xlsx`
  await downloadWorkbook(wb, filename)
  return { filename, classCount: classes.length }
}

/**
 * 3. ALL TRANSACTIONS WORKBOOK (DesktopLayout topbar & AdminMobilePage)
 */
export async function exportAllTransactionsWorkbook(
  state: SavingsState,
): Promise<{ filename: string; txCount: number }> {
  const wb = await createWorkbook(`Rekap Transaksi Tabungan — ${SCHOOL_NAME}`)
  const used = new Set<string>()
  const chronoAll = sortTransactionsChronologically(state.transactions)

  const wsOverview = wb.addWorksheet(sanitizeSheetName('Ringkasan', used))
  writeOverviewSheet(wsOverview, state, state.classes, state.transactions, {
    title: `${SCHOOL_NAME} — REKAP TABUNGAN SISWA`,
    periodLabel: 'Seluruh Periode',
  })

  const wsTxs = wb.addWorksheet(sanitizeSheetName('Daftar Transaksi', used))
  writeTransactionsSheet(
    wsTxs,
    `${SCHOOL_NAME} — DAFTAR TRANSAKSI TABUNGAN`,
    `Tahun Ajaran: ${state.academicYear}  |  Seluruh setoran & penarikan`,
    chronoAll,
    chronoAll,
  )

  const wsStudents = wb.addWorksheet(sanitizeSheetName('Saldo Siswa', used))
  writeStudentsMasterSheet(
    wsStudents,
    `${SCHOOL_NAME} — SALDO AKTIF SISWA`,
    `Tahun Ajaran: ${state.academicYear}`,
    state.students.filter((s) => s.active),
    state.transactions,
  )

  const filename = `rekap-tabungan-siswa-${todayFileStamp()}.xlsx`
  await downloadWorkbook(wb, filename)
  return { filename, txCount: state.transactions.length }
}

/**
 * 4. BANK DEPOSITS WORKBOOK (BankDepositsPage)
 */
export async function exportBankDepositsWorkbook(
  state: SavingsState,
): Promise<{ filename: string; depositCount: number }> {
  const wb = await createWorkbook(`Rekap Setor Bank — ${SCHOOL_NAME}`)
  const used = new Set<string>()
  const wsMonthly = wb.addWorksheet(sanitizeSheetName('Rekap Bulanan', used))
  const wsHistory = wb.addWorksheet(sanitizeSheetName('Riwayat Setor Bank', used))
  writeBankDepositsSheets(wsMonthly, wsHistory, state)

  const filename = `rekap-setor-bank-${todayFileStamp()}.xlsx`
  await downloadWorkbook(wb, filename)
  return { filename, depositCount: state.bankDeposits.length }
}

/**
 * 5. STUDENT LEDGER WORKBOOK (StudentLedgerDialog)
 */
export async function exportStudentLedgerWorkbook(
  student: Student,
  state: SavingsState,
): Promise<{ filename: string; txCount: number }> {
  const wb = await createWorkbook(`Buku Tabungan ${student.name}`)
  const used = new Set<string>()
  const ws = wb.addWorksheet(sanitizeSheetName('Buku Tabungan', used))

  const studentTxs = sortTransactionsChronologically(
    state.transactions.filter((t) => t.studentId === student.id),
  )

  let opening = 0
  let periodDep = 0
  let totalWd = 0
  const monthlyMap = new Map<string, { dep: number; wd: number; count: number }>()
  for (const tx of studentTxs) {
    const dk = getTransactionDateKey(tx)
    const ym = dk.slice(0, 7)
    const m = monthlyMap.get(ym) ?? { dep: 0, wd: 0, count: 0 }
    m.count += 1
    if (tx.type === 'Setor') {
      m.dep += tx.amount
      if (ym === '2026-07' && /saldo awal|tabungan sebelumnya/i.test(tx.note ?? '')) {
        opening += tx.amount
      } else {
        periodDep += tx.amount
      }
    } else {
      m.wd += tx.amount
      totalWd += tx.amount
    }
    monthlyMap.set(ym, m)
  }

  const cols: ColSpec[] = [
    { header: 'No', width: 5, align: 'center', numFmt: NUM_FMT_INT },
    { header: 'Tanggal', width: 14, align: 'center', numFmt: NUM_FMT_DATE },
    { header: 'Waktu', width: 10, align: 'center' },
    { header: 'No. Struk', width: 18, align: 'center' },
    { header: 'Keterangan', width: 32, align: 'left' },
    { header: 'Setor (Rp)', width: 16, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Tarik (Rp)', width: 16, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Saldo Berjalan (Rp)', width: 18, align: 'right', numFmt: NUM_FMT_RUPIAH },
    { header: 'Penginput', width: 20, align: 'left' },
    { header: 'Status Kas', width: 12, align: 'center' },
  ]

  setBanner(
    ws,
    cols.length,
    `${SCHOOL_NAME} — BUKU TABUNGAN SISWA`,
    `Nama: ${student.name}  |  NIS: ${student.nis}  |  Kelas: ${student.className}  |  Status: ${student.active ? 'Aktif' : 'Alumni'}  |  Wali: ${student.parentName}  |  Diekspor: ${exportTimestampLabel()}`,
  )

  addKpiStrip(ws, 4, [
    {
      label: 'SALDO AKHIR',
      value: student.balance,
      numFmt: NUM_FMT_RUPIAH,
      color: student.balance < 0 ? PALETTE.withdrawalText : PALETTE.text,
      colStart: 1,
      colEnd: 2,
    },
    { label: 'SALDO AWAL', value: opening, numFmt: NUM_FMT_RUPIAH, colStart: 3, colEnd: 4 },
    {
      label: 'SETORAN BERJALAN',
      value: periodDep,
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.depositText,
      colStart: 5,
      colEnd: 7,
    },
    {
      label: 'TOTAL PENARIKAN',
      value: totalWd,
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.withdrawalText,
      colStart: 8,
      colEnd: 10,
    },
  ])

  let cursor = 7
  const months = Array.from(monthlyMap.entries()).sort((a, b) => a[0].localeCompare(b[0]))
  if (months.length > 0) {
    addSectionTitle(ws, cursor, 6, 'A. Ringkasan per Bulan')
    const mh = cursor + 1
    const mCols: ColSpec[] = [
      { header: 'No', width: 5, align: 'center', numFmt: NUM_FMT_INT },
      { header: 'Bulan', width: 22, align: 'left' },
      { header: 'Jml Tx', width: 9, align: 'center', numFmt: NUM_FMT_INT },
      { header: 'Setor (Rp)', width: 16, align: 'right', numFmt: NUM_FMT_RUPIAH },
      { header: 'Tarik (Rp)', width: 16, align: 'right', numFmt: NUM_FMT_RUPIAH },
      { header: 'Arus Bersih (Rp)', width: 17, align: 'right', numFmt: NUM_FMT_RUPIAH },
    ]
    mCols.forEach((col, i) => {
      const cell = ws.getRow(mh).getCell(i + 1)
      cell.value = col.header
      cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: PALETTE.headerText } }
      cell.fill = solidFill(PALETTE.subHeaderBg)
      cell.alignment = { vertical: 'middle', horizontal: col.align ?? 'left' }
      cell.border = HEADER_BORDER
    })
    ws.getRow(mh).height = 23

    months.forEach(([ym, val], idx) => {
      const rn = mh + 1 + idx
      const row = ws.getRow(rn)
      row.height = 18.5
      row.values = [
        idx + 1,
        formatMonthKey(ym, { annotateOpening: true }),
        val.count,
        val.dep,
        val.wd,
        { formula: `D${rn}-E${rn}`, result: val.dep - val.wd },
      ]
      mCols.forEach((col, ci) => {
        styleDataCell(row.getCell(ci + 1), col.align ?? 'left', idx % 2 === 1, {
          numFmt: col.numFmt,
          color:
            ci === 3 && val.dep > 0
              ? PALETTE.depositText
              : ci === 4 && val.wd > 0
                ? PALETTE.withdrawalText
                : undefined,
          bold: ci === 5,
        })
      })
    })
    cursor = mh + months.length + 2
  }

  addSectionTitle(
    ws,
    cursor,
    cols.length,
    `B. Mutasi Buku Tabungan Kronologis (${studentTxs.length} transaksi)`,
  )
  const hr = cursor + 1
  styleHeaderRow(ws, hr, cols)

  if (studentTxs.length === 0) {
    ws.mergeCells(`A${hr + 1}:${colLetter(cols.length)}${hr + 1}`)
    const c = ws.getCell(hr + 1, 1)
    c.value = 'Belum ada mutasi tabungan untuk siswa ini.'
    styleDataCell(c, 'center', false, { color: PALETTE.muted })
  } else {
    let running = 0
    let sumDep = 0
    let sumWd = 0
    studentTxs.forEach((tx, i) => {
      const rn = hr + 1 + i
      const row = ws.getRow(rn)
      row.height = 19
      const dep = tx.type === 'Setor' ? tx.amount : 0
      const wd = tx.type === 'Tarik' ? tx.amount : 0
      running += dep - wd
      sumDep += dep
      sumWd += wd

      row.values = [
        i + 1,
        dateKeyToExcelDate(getTransactionDateKey(tx)),
        formatTimeWib(tx.createdAt),
        tx.receiptNo,
        tx.edited && tx.editReason
          ? `${tx.note ?? (tx.type === 'Setor' ? 'Setoran tunai' : 'Penarikan dana')} [Diedit: ${tx.editReason}]`
          : (tx.note ?? (tx.type === 'Setor' ? 'Setoran tunai' : 'Penarikan dana')),
        dep,
        wd,
        i === 0
          ? { formula: `F${rn}-G${rn}`, result: running }
          : { formula: `H${rn - 1}+F${rn}-G${rn}`, result: running },
        `${tx.actorName} (${tx.actorRole})`,
        tx.status,
      ]

      cols.forEach((col, ci) => {
        styleDataCell(row.getCell(ci + 1), col.align ?? 'left', i % 2 === 1, {
          numFmt: col.numFmt,
          color:
            ci === 5 && dep > 0
              ? PALETTE.depositText
              : ci === 6 && wd > 0
                ? PALETTE.withdrawalText
                : ci === 7 && running < 0
                  ? PALETTE.withdrawalText
                  : ci === 9
                    ? tx.status === 'Diterima'
                      ? PALETTE.depositText
                      : PALETTE.auditText
                    : undefined,
          bg:
            ci === 9
              ? tx.status === 'Diterima'
                ? PALETTE.depositBg
                : PALETTE.auditBg
              : undefined,
          bold: ci === 7 || ci === 9,
        })
      })
    })

    const lastR = hr + studentTxs.length
    const totR = lastR + 1
    ws.getRow(totR).height = 22
    ws.mergeCells(`A${totR}:E${totR}`)
    ws.getCell(totR, 1).value = `TOTAL (${studentTxs.length} mutasi)`
    styleTotalCell(ws.getCell(totR, 1), 'right')
    for (let c = 2; c <= 5; c++) styleTotalCell(ws.getCell(totR, c), 'right')
    ws.getCell(totR, 6).value = { formula: `SUM(F${hr + 1}:F${lastR})`, result: sumDep }
    styleTotalCell(ws.getCell(totR, 6), 'right', {
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.depositText,
    })
    ws.getCell(totR, 7).value = { formula: `SUM(G${hr + 1}:G${lastR})`, result: sumWd }
    styleTotalCell(ws.getCell(totR, 7), 'right', {
      numFmt: NUM_FMT_RUPIAH,
      color: PALETTE.withdrawalText,
    })
    ws.getCell(totR, 8).value = { formula: `F${totR}-G${totR}`, result: sumDep - sumWd }
    styleTotalCell(ws.getCell(totR, 8), 'right', { numFmt: NUM_FMT_RUPIAH })
    styleTotalCell(ws.getCell(totR, 9), 'left')
    styleTotalCell(ws.getCell(totR, 10), 'center')
  }

  applyColumnWidths(ws, cols)
  ws.views = [{ state: 'frozen', ySplit: hr }]
  configurePrintSetup(ws, 'landscape')

  const filename = `buku-tabungan-${slugifyFilePart(student.name)}.xlsx`
  await downloadWorkbook(wb, filename)
  return { filename, txCount: studentTxs.length }
}

/**
 * 6. SINGLE CLASS WORKBOOK (WaliKelasMobilePage)
 */
export async function exportSingleClassWorkbook(
  schoolClass: SchoolClass,
  state: SavingsState,
): Promise<{ filename: string; studentCount: number; txCount: number }> {
  const wb = await createWorkbook(`Rekap Kelas ${schoolClass.name}`)
  const used = new Set<string>()
  const students = state.students.filter((s) => s.active && s.classId === schoolClass.id)
  const chronoClass = sortTransactionsChronologically(
    state.transactions.filter((t) => t.classId === schoolClass.id),
  )
  const runningBalances = computeRunningBalances(chronoClass)
  const monthKeys = collectMonthKeys(state)

  const wsMain = wb.addWorksheet(sanitizeSheetName(`Kelas ${schoolClass.name}`, used))
  writeClassSheetContent(
    wsMain,
    `REKAP TABUNGAN KELAS ${schoolClass.name}`,
    schoolClass.teacherName,
    schoolClass.room && schoolClass.room !== '-' ? schoolClass.room : '-',
    students,
    chronoClass,
    runningBalances,
    monthKeys,
  )

  const wsHistory = wb.addWorksheet(sanitizeSheetName('Riwayat Transaksi', used))
  writeTransactionsSheet(
    wsHistory,
    `${SCHOOL_NAME} — RIWAYAT TRANSAKSI KELAS ${schoolClass.name}`,
    `Wali Kelas: ${schoolClass.teacherName}  |  Tahun Ajaran: ${state.academicYear}`,
    chronoClass,
    chronoClass,
  )

  const filename = `rekap-kelas-${slugifyFilePart(schoolClass.name)}-${todayFileStamp()}.xlsx`
  await downloadWorkbook(wb, filename)
  return { filename, studentCount: students.length, txCount: chronoClass.length }
}
