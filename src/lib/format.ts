const rupiahFormatter = new Intl.NumberFormat('id-ID', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

const wibDateKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Tanggal hari ini dalam zona waktu sekolah (WIB / Asia/Jakarta), format YYYY-MM-DD. */
export function getTodayWib(): string {
  const parts = wibDateKeyFormatter.formatToParts(new Date())
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026'
  const m = parts.find((p) => p.type === 'month')?.value ?? '12'
  const d = parts.find((p) => p.type === 'day')?.value ?? '31'
  return `${y}-${m}-${d}`
}

/** Alias kompatibilitas yang selalu mengembalikan tanggal WIB hari ini. */
export const DEMO_TODAY = '2026-12-22'

const shortDateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

const weekdayDateFormatter = new Intl.DateTimeFormat('id-ID', {
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

const fullDateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

const timeFormatter = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

export function formatRupiah(amount: number, opts?: { signed?: boolean; compactZero?: boolean }): string {
  const absValue = Math.abs(Math.round(amount))
  if (opts?.compactZero && absValue === 0) return 'Rp 0'
  const formatted = rupiahFormatter.format(absValue)
  if (amount < 0) return `-Rp\u00A0${formatted}`
  if (opts?.signed && amount > 0) return `+Rp\u00A0${formatted}`
  return `Rp\u00A0${formatted}`
}

export function formatPlainNumber(amount: number): string {
  const absValue = Math.abs(Math.round(amount))
  return rupiahFormatter.format(absValue)
}

export function parseRupiahInput(raw: string): number {
  const digits = raw.replace(/[^0-9]/g, '')
  if (!digits) return 0
  return parseInt(digits, 10)
}

export function formatRupiahInput(raw: string): string {
  const num = parseRupiahInput(raw)
  if (num === 0) return ''
  return rupiahFormatter.format(num)
}

export function formatRupiahShort(amount: number): string {
  const abs = Math.abs(amount)
  if (abs >= 1_000_000) {
    const millions = abs / 1_000_000
    return `Rp\u00A0${Number.isInteger(millions) ? millions : millions.toFixed(1).replace('.', ',')}jt`
  }
  if (abs >= 1_000) {
    return `Rp\u00A0${Math.round(abs / 1_000)}rb`
  }
  return `Rp\u00A0${abs}`
}

export function formatShortDate(iso: string): string {
  return shortDateFormatter.format(new Date(iso))
}

export function formatDateKeyShort(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return formatShortDate(dateKey)
  return shortDateFormatter.format(new Date(`${dateKey}T12:00:00+07:00`))
}

export function formatDateKeyWithDay(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return formatShortDate(dateKey)
  return weekdayDateFormatter.format(new Date(`${dateKey}T12:00:00+07:00`))
}

const MONTH_LABELS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]

export function formatMonthKey(ym: string, opts?: { annotateOpening?: boolean }): string {
  const match = ym.match(/^(\d{4})-(\d{2})$/)
  if (!match) return ym
  const year = match[1]
  const monthIdx = Number(match[2]) - 1
  const label = MONTH_LABELS_ID[monthIdx] ?? match[2]
  if (opts?.annotateOpening && ym === '2026-07') {
    return `${label} ${year} (Saldo Awal)`
  }
  return `${label} ${year}`
}

export function getTransactionDateKey(tx: { transactionDate?: string; createdAt: string }): string {
  if (tx.transactionDate && /^\d{4}-\d{2}-\d{2}$/.test(tx.transactionDate)) {
    return tx.transactionDate
  }
  const parsed = new Date(tx.createdAt)
  if (Number.isNaN(parsed.getTime())) return tx.createdAt.slice(0, 10)
  // Format in Asia/Jakarta (WIB) so YYYY-MM-DD stays accurate
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(parsed)
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026'
  const m = parts.find((p) => p.type === 'month')?.value ?? '12'
  const d = parts.find((p) => p.type === 'day')?.value ?? '22'
  return `${y}-${m}-${d}`
}

export function combineDateWithCurrentTimeIso(dateKey: string): string {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : getTodayWib()
  const now = new Date()
  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  const ss = String(now.getSeconds()).padStart(2, '0')
  return `${safeDate}T${hh}:${mm}:${ss}+07:00`
}

export function combineDateWithTimeFromIso(dateKey: string, originalIso: string): string {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : getTodayWib()
  const parsed = new Date(originalIso)
  if (Number.isNaN(parsed.getTime())) {
    return combineDateWithCurrentTimeIso(safeDate)
  }
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(parsed)
  const hh = parts.find((p) => p.type === 'hour')?.value ?? '08'
  const mm = parts.find((p) => p.type === 'minute')?.value ?? '00'
  const ss = parts.find((p) => p.type === 'second')?.value ?? '00'
  return `${safeDate}T${hh === '24' ? '00' : hh}:${mm}:${ss}+07:00`
}

export function formatFullDateTime(iso: string): string {
  return `${fullDateTimeFormatter.format(new Date(iso)).replace('.', ':')} WIB`
}

export function formatTimeWib(iso: string): string {
  return `${timeFormatter.format(new Date(iso)).replace('.', ':')} WIB`
}

export function formatRelativeTime(iso: string, nowIso?: string): string {
  const reference = nowIso ? new Date(nowIso).getTime() : Date.now()
  const diffMs = reference - new Date(iso).getTime()
  const diffMin = Math.round(diffMs / 60_000)
  if (diffMin <= 1) return 'Baru saja'
  if (diffMin < 60) return `${diffMin} mnt lalu`
  const diffHr = Math.round(diffMin / 60)
  if (diffHr < 24) return `${diffHr} jam lalu`
  const diffDay = Math.round(diffHr / 24)
  return `${diffDay} hari lalu`
}

export function getInitials(name: string): string {
  const parts = name
    .replace(/^(Ibu|Pak|Bu|Ustadz|Ustadzah)\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return 'TS'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

