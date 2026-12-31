import { useId, useMemo, useRef, useState } from 'react'
import { useSavings } from '@/context/SavingsContext'
import { formatRupiahShort, getTodayWib, getTransactionDateKey } from '@/lib/format'
import type { ChartPeriod } from '@/types/savings'

const PERIODS: ChartPeriod[] = ['7H', '30H', 'Semester']
const MONTH_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1))
}

function toDateKey(date: Date): string {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function shiftDays(dateKey: string, deltaDays: number): string {
  const dt = parseDateKey(dateKey)
  dt.setUTCDate(dt.getUTCDate() + deltaDays)
  return toDateKey(dt)
}

function formatDayMonth(dateKey: string): string {
  const [, m, d] = dateKey.split('-')
  return `${d}/${m}`
}

function niceMaxVal(rawMax: number): number {
  if (rawMax <= 0) return 1
  if (rawMax <= 1) return Math.ceil(rawMax * 2) / 2 || 1
  if (rawMax <= 5) return Math.ceil(rawMax)
  if (rawMax <= 20) return Math.ceil(rawMax / 2) * 2
  if (rawMax <= 100) return Math.ceil(rawMax / 10) * 10
  return Math.ceil(rawMax / 25) * 25
}

export function TrendChart() {
  const { state } = useSavings()
  const [period, setPeriod] = useState<ChartPeriod>('30H')
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])
  const patternId = useId()
  const titleId = useId()

  const dataset = useMemo(() => {
    let maxDate = getTodayWib()
    const depByDate = new Map<string, number>()
    const wdByDate = new Map<string, number>()
    const depByMonth = new Map<string, number>()
    const wdByMonth = new Map<string, number>()

    if (state.transactions.length > 0) {
      maxDate = ''
      for (const tx of state.transactions) {
        const dk = getTransactionDateKey(tx)
        if (!maxDate || dk > maxDate) maxDate = dk
        const ym = dk.slice(0, 7)
        if (tx.type === 'Setor') {
          depByDate.set(dk, (depByDate.get(dk) ?? 0) + tx.amount)
          depByMonth.set(ym, (depByMonth.get(ym) ?? 0) + tx.amount)
        } else {
          wdByDate.set(dk, (wdByDate.get(dk) ?? 0) + tx.amount)
          wdByMonth.set(ym, (wdByMonth.get(ym) ?? 0) + tx.amount)
        }
      }
    }

    if (period === '7H') {
      const data = Array.from({ length: 7 }, (_, i) => {
        const dk = shiftDays(maxDate, -(6 - i))
        return {
          label: formatDayMonth(dk),
          deposit: Number(((depByDate.get(dk) ?? 0) / 1_000_000).toFixed(2)),
          withdrawal: Number(((wdByDate.get(dk) ?? 0) / 1_000_000).toFixed(2)),
        }
      })
      const peak = Math.max(0, ...data.flatMap((d) => [d.deposit, d.withdrawal]))
      return {
        title: 'Tren Setor vs Tarik',
        subtitle: `7 hari terakhir s.d. ${formatDayMonth(maxDate)}`,
        maxVal: niceMaxVal(peak),
        data,
      }
    }

    if (period === '30H') {
      const data = Array.from({ length: 6 }, (_, i) => {
        const startOffset = -((5 - i) * 5 + 4)
        const endOffset = -((5 - i) * 5)
        let dep = 0
        let wd = 0
        for (let off = startOffset; off <= endOffset; off++) {
          const dk = shiftDays(maxDate, off)
          dep += depByDate.get(dk) ?? 0
          wd += wdByDate.get(dk) ?? 0
        }
        return {
          label: `${formatDayMonth(shiftDays(maxDate, startOffset))}–${formatDayMonth(shiftDays(maxDate, endOffset))}`,
          deposit: Number((dep / 1_000_000).toFixed(2)),
          withdrawal: Number((wd / 1_000_000).toFixed(2)),
        }
      })
      const peak = Math.max(0, ...data.flatMap((d) => [d.deposit, d.withdrawal]))
      return {
        title: 'Tren Setor vs Tarik',
        subtitle: `30 hari terakhir s.d. ${formatDayMonth(maxDate)}`,
        maxVal: niceMaxVal(peak),
        data,
      }
    }

    const [maxY, maxM] = maxDate.slice(0, 7).split('-').map(Number)
    const data = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(Date.UTC(maxY || 2026, (maxM || 1) - 1 - (5 - i), 1))
      const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
      return {
        label: `${MONTH_SHORT_ID[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`,
        deposit: Number(((depByMonth.get(ym) ?? 0) / 1_000_000).toFixed(2)),
        withdrawal: Number(((wdByMonth.get(ym) ?? 0) / 1_000_000).toFixed(2)),
      }
    })
    const peak = Math.max(0, ...data.flatMap((d) => [d.deposit, d.withdrawal]))
    return {
      title: 'Tren Setor vs Tarik',
      subtitle: '6 bulan terakhir',
      maxVal: niceMaxVal(peak),
      data,
    }
  }, [state.transactions, period])
  const chartWidth = 760
  const startX = 56
  const endX = 744
  const baseY = 166
  const maxH = 142
  const count = dataset.data.length
  const step = (endX - startX) / count
  const barW = Math.min(20, Math.max(10, Math.floor(step * 0.28)))

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx = idx
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % PERIODS.length
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + PERIODS.length) % PERIODS.length
    else if (e.key === 'Home') nextIdx = 0
    else if (e.key === 'End') nextIdx = PERIODS.length - 1
    else return

    e.preventDefault()
    setPeriod(PERIODS[nextIdx])
    setActiveIndex(null)
    tabRefs.current[nextIdx]?.focus()
  }

  const activePoint = activeIndex !== null ? dataset.data[activeIndex] : null
  const activeCenterX = activeIndex !== null ? startX + step * activeIndex + step / 2 : 0
  const tooltipLeftPct = Math.min(82, Math.max(18, (activeCenterX / chartWidth) * 100))
  const yTicks = [0, 1, 2, 3].map((i) => Math.round((dataset.maxVal * i) / 3 * 10) / 10)

  const totalDep = dataset.data.reduce((sum, d) => sum + d.deposit, 0)
  const totalWd = dataset.data.reduce((sum, d) => sum + d.withdrawal, 0)

  return (
    <article className="flex h-full min-w-0 flex-col justify-between gap-4 rounded-md border border-outline bg-surface-card p-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 id={titleId} className="text-[0.875rem] font-semibold tracking-[-0.01em] text-on-surface">
              {dataset.title}
            </h2>
            <span className="text-[0.75rem] text-muted">{dataset.subtitle}</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[0.75rem] text-on-surface-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-deposit" aria-hidden="true" />
              <span>
                Setoran <span className="font-semibold text-on-surface tabular-nums">({formatRupiahShort(totalDep * 1_000_000)})</span>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className="shrink-0 rounded-[2px]">
                <rect width="10" height="10" fill="var(--color-withdrawal)" />
                <path d="M-2,10 L10,-2 M4,12 L12,4" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" />
              </svg>
              <span>
                Penarikan <span className="font-semibold text-on-surface tabular-nums">({formatRupiahShort(totalWd * 1_000_000)})</span>
              </span>
            </span>
          </div>
        </div>

        {/* Accessible segmented tablist with roving tabindex */}
        <div
          role="tablist"
          aria-label="Periode grafik tren"
          className="inline-flex shrink-0 items-center rounded-md border border-outline bg-surface p-0.5"
        >
          {PERIODS.map((p, idx) => {
            const selected = p === period
            return (
              <button
                key={p}
                ref={(el) => {
                  tabRefs.current[idx] = el
                }}
                type="button"
                role="tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                onClick={() => {
                  setPeriod(p)
                  setActiveIndex(null)
                }}
                className={`rounded-xs px-2.5 py-1 text-[0.75rem] leading-[1.2] transition-colors ${
                  selected
                    ? 'border border-outline bg-surface-card font-semibold text-on-surface'
                    : 'border border-transparent font-medium text-on-surface-muted hover:text-on-surface'
                }`}
              >
                {p}
              </button>
            )
          })}
        </div>
      </header>

      {/* Interactive SVG grouped bar chart (horizontally scrollable on narrow phones so labels stay readable) */}
      <div className="relative w-full">
        {activePoint && (
          <div
            role="tooltip"
            style={{ left: `${tooltipLeftPct}%` }}
            className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 rounded-sm border border-outline-strong bg-surface-card px-2.5 py-1.5 text-[0.75rem] shadow-[var(--shadow-popover)]"
          >
            <p className="font-semibold text-on-surface">{activePoint.label}</p>
            <p className="tabular-nums text-on-deposit-subtle">
              Setor: {formatRupiahShort(activePoint.deposit * 1_000_000)}
            </p>
            <p className="tabular-nums text-on-withdrawal-subtle">
              Tarik: {formatRupiahShort(activePoint.withdrawal * 1_000_000)}
            </p>
          </div>
        )}

        <div
          tabIndex={0}
          role="region"
          aria-label="Grafik tren setoran dan penarikan"
          className="w-full overflow-x-auto overflow-y-hidden overscroll-x-contain"
        >
          <div className="min-w-[30rem] sm:min-w-0">
            <svg
              viewBox={`0 0 ${chartWidth} 204`}
              className="block h-auto w-full"
              role="img"
              aria-labelledby={titleId}
              aria-describedby={`${titleId}-desc`}
              onMouseLeave={() => setActiveIndex(null)}
            >
          <desc id={`${titleId}-desc`}>
            Perbandingan setoran dan penarikan pada periode {dataset.subtitle}. Total setoran{' '}
            {formatRupiahShort(totalDep * 1_000_000)}, total penarikan {formatRupiahShort(totalWd * 1_000_000)}.
          </desc>
          <defs>
            <pattern id={patternId} width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
              <rect width="6" height="6" fill="var(--color-withdrawal)" />
              <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(255,255,255,0.28)" strokeWidth="2" />
            </pattern>
          </defs>

          {/* Horizontal Gridlines */}
          <g stroke="var(--color-outline)" strokeWidth="1">
            {yTicks.map((val) => {
              const y = baseY - (val / dataset.maxVal) * maxH
              return (
                <line
                  key={val}
                  x1={startX - 8}
                  y1={y}
                  x2={endX}
                  y2={y}
                  strokeDasharray={val === 0 ? undefined : '2 3'}
                />
              )
            })}
          </g>

          {/* Y-Axis Labels */}
          <g fill="var(--color-muted)" fontFamily="Plus Jakarta Sans, sans-serif" fontSize="12" textAnchor="end">
            {yTicks.map((val) => {
              const y = baseY - (val / dataset.maxVal) * maxH
              const label = val === 0 ? 'Rp 0' : `${Number.isInteger(val) ? val : val.toFixed(1).replace('.', ',')}jt`
              return (
                <text key={val} x={startX - 14} y={y + 4} className="tabular-nums">
                  {label}
                </text>
              )
            })}
          </g>

          {/* Interactive Bar Groups */}
          {dataset.data.map((d, idx) => {
            const cx = startX + step * idx + step / 2
            const depH = Math.max(2, Math.round((d.deposit / dataset.maxVal) * maxH))
            const wdH = d.withdrawal > 0 ? Math.max(2, Math.round((d.withdrawal / dataset.maxVal) * maxH)) : 0
            const isHovered = activeIndex === idx
            const hitX = startX + step * idx
            return (
              <g
                key={d.label}
                tabIndex={0}
                role="graphics-symbol"
                aria-label={`${d.label}: Setoran ${formatRupiahShort(d.deposit * 1_000_000)}, Penarikan ${formatRupiahShort(d.withdrawal * 1_000_000)}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onFocus={() => setActiveIndex(idx)}
                onBlur={() => setActiveIndex(null)}
                className="cursor-pointer outline-none"
              >
                {/* Hover / keyboard focus highlight frame */}
                <rect
                  x={hitX + 2}
                  y={baseY - maxH - 6}
                  width={Math.max(step - 4, 24)}
                  height={maxH + 34}
                  rx="4"
                  fill={isHovered ? 'rgba(9, 9, 11, 0.04)' : 'transparent'}
                  stroke={isHovered ? 'var(--color-primary)' : 'transparent'}
                  strokeWidth="1"
                  strokeOpacity={isHovered ? 0.35 : 0}
                />
                {/* Deposit bar (solid emerald) */}
                <rect
                  x={cx - barW - 1.5}
                  y={baseY - depH}
                  width={barW}
                  height={depH}
                  rx="2.5"
                  fill="var(--color-deposit)"
                  opacity={activeIndex !== null && !isHovered ? 0.55 : 1}
                  className="transition-opacity duration-150"
                />
                {/* Withdrawal bar (rose with subtle hatch for WCAG 1.4.1 pattern distinction) */}
                {wdH > 0 && (
                  <rect
                    x={cx + 1.5}
                    y={baseY - wdH}
                    width={barW}
                    height={wdH}
                    rx="2.5"
                    fill={`url(#${patternId})`}
                    opacity={activeIndex !== null && !isHovered ? 0.55 : 1}
                    className="transition-opacity duration-150"
                  />
                )}
                {/* X-Axis label */}
                <text
                  x={cx}
                  y={baseY + 22}
                  fill={isHovered ? 'var(--color-primary)' : 'var(--color-muted)'}
                  fontWeight={isHovered ? 600 : 400}
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  fontSize="12"
                  textAnchor="middle"
                >
                  {d.label}
                </text>
              </g>
            )
          })}
            </svg>
          </div>
        </div>

        {/* Accessible screen-reader data table alternative (wrap table in sr-only div so CSS table min-width doesn't expand layout viewport) */}
        <div className="sr-only-clean">
          <table>
            <caption>Data {dataset.title} periode {dataset.subtitle}</caption>
            <thead>
              <tr>
                <th scope="col">Periode</th>
                <th scope="col">Setoran</th>
                <th scope="col">Penarikan</th>
              </tr>
            </thead>
            <tbody>
              {dataset.data.map((d) => (
                <tr key={d.label}>
                  <td>{d.label}</td>
                  <td>{formatRupiahShort(d.deposit * 1_000_000)}</td>
                  <td>{formatRupiahShort(d.withdrawal * 1_000_000)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </article>
  )
}
