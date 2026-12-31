import { ChevronLeft, ChevronRight } from 'lucide-react'

export const DEFAULT_PAGE_SIZE = 10

interface PaginationProps {
  currentPage: number
  totalItems: number
  pageSize?: number
  onPageChange: (page: number) => void
  itemLabel?: string
  compact?: boolean
  className?: string
}

function getVisiblePages(
  current: number,
  total: number,
  maxCompact = false,
): (number | 'ellipsis-left' | 'ellipsis-right')[] {
  const threshold = maxCompact ? 4 : 5
  if (total <= threshold) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }
  if (maxCompact) {
    if (current <= 2) return [1, 2, 3, 'ellipsis-right', total]
    if (current >= total - 1) return [1, 'ellipsis-left', total - 2, total - 1, total]
    return [1, 'ellipsis-left', current, 'ellipsis-right', total]
  }
  const pages: (number | 'ellipsis-left' | 'ellipsis-right')[] = [1]
  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)

  if (start > 2) pages.push('ellipsis-left')
  for (let p = start; p <= end; p++) pages.push(p)
  if (end < total - 1) pages.push('ellipsis-right')
  pages.push(total)
  return pages
}

export function Pagination({
  currentPage,
  totalItems,
  pageSize = DEFAULT_PAGE_SIZE,
  onPageChange,
  itemLabel = 'item',
  compact = false,
  className = '',
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  if (totalItems === 0 || totalPages <= 1) return null

  const safePage = Math.min(Math.max(1, currentPage), totalPages)
  const startItem = (safePage - 1) * pageSize + 1
  const endItem = Math.min(totalItems, safePage * pageSize)
  const pageButtons = getVisiblePages(safePage, totalPages, false)
  const compactPageButtons = getVisiblePages(safePage, totalPages, true)

  if (compact) {
    return (
      <nav
        aria-label={`Paginasi ${itemLabel}`}
        className={`flex flex-col gap-2.5 border-t border-slate-100 bg-white px-3.5 py-3 text-[0.75rem] ${className}`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-slate-500 tabular-nums">
            {startItem}–{endItem} dari {totalItems} {itemLabel}
          </span>
          <span className="font-bold text-slate-900 tabular-nums">
            Hal. {safePage}/{totalPages}
          </span>
        </div>
        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="press-scale inline-flex h-8 shrink-0 items-center gap-0.5 rounded-xl border border-slate-200 bg-white px-2.5 font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Prev</span>
          </button>

          <div className="flex min-w-0 items-center justify-center gap-1">
            {compactPageButtons.map((entry) =>
              typeof entry === 'string' ? (
                <span key={entry} aria-hidden="true" className="px-0.5 text-slate-400">
                  …
                </span>
              ) : (
                <button
                  key={entry}
                  type="button"
                  aria-current={entry === safePage ? 'page' : undefined}
                  onClick={() => onPageChange(entry)}
                  className={`inline-flex h-8 min-w-[1.875rem] items-center justify-center rounded-xl px-1.5 font-bold tabular-nums transition-colors ${
                    entry === safePage
                      ? 'bg-[#4c0519] text-white shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {entry}
                </button>
              ),
            )}
          </div>

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            className="press-scale inline-flex h-8 shrink-0 items-center gap-0.5 rounded-xl border border-slate-200 bg-white px-2.5 font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </nav>
    )
  }

  return (
    <nav
      aria-label={`Paginasi ${itemLabel}`}
      className={`border-t border-slate-100 bg-white text-[0.75rem] ${className}`}
    >
      {/* Mobile / narrow viewport compact controls */}
      <div className="flex flex-col gap-2 px-4 py-3 sm:hidden">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500 tabular-nums">
            {startItem}–{endItem} dari {totalItems} {itemLabel}
          </span>
          <span className="shrink-0 font-bold text-slate-900 tabular-nums">
            Hal. {safePage}/{totalPages}
          </span>
        </div>
        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            aria-label="Halaman sebelumnya"
            className="press-scale inline-flex h-8 shrink-0 items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2.5 font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Prev</span>
          </button>

          <div className="flex min-w-0 items-center justify-center gap-1">
            {compactPageButtons.map((entry) =>
              typeof entry === 'string' ? (
                <span key={entry} aria-hidden="true" className="px-0.5 text-slate-400">
                  …
                </span>
              ) : (
                <button
                  key={entry}
                  type="button"
                  aria-label={`Halaman ${entry}`}
                  aria-current={entry === safePage ? 'page' : undefined}
                  onClick={() => onPageChange(entry)}
                  className={`inline-flex h-8 min-w-[1.875rem] items-center justify-center rounded-lg px-1.5 font-bold tabular-nums transition-colors ${
                    entry === safePage
                      ? 'bg-[#4c0519] text-white shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {entry}
                </button>
              ),
            )}
          </div>

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            aria-label="Halaman berikutnya"
            className="press-scale inline-flex h-8 shrink-0 items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2.5 font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Tablet / desktop full pagination */}
      <div className="hidden flex-wrap items-center justify-between gap-3 px-6 py-4 sm:flex">
        <p className="font-semibold text-slate-400 tabular-nums">
          Menampilkan <strong className="font-bold text-slate-700">{startItem}–{endItem}</strong> dari{' '}
          <strong className="font-bold text-slate-700">{totalItems}</strong> {itemLabel}{' '}
          <span className="font-medium text-slate-400">({pageSize} per halaman)</span>
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="press-scale inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sebelumnya</span>
          </button>

          <div className="flex items-center gap-1">
            {pageButtons.map((entry) =>
              typeof entry === 'string' ? (
                <span key={entry} aria-hidden="true" className="px-1.5 text-slate-400">
                  …
                </span>
              ) : (
                <button
                  key={entry}
                  type="button"
                  aria-label={`Halaman ${entry}`}
                  aria-current={entry === safePage ? 'page' : undefined}
                  onClick={() => onPageChange(entry)}
                  className={`inline-flex h-9 min-w-[2.25rem] items-center justify-center rounded-xl px-2.5 font-bold tabular-nums transition-all ${
                    entry === safePage
                      ? 'bg-[#4c0519] text-white shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {entry}
                </button>
              ),
            )}
          </div>

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            className="press-scale inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>Berikutnya</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </nav>
  )
}
