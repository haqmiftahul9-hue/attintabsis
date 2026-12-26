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

function getVisiblePages(current: number, total: number): (number | 'ellipsis-left' | 'ellipsis-right')[] {
  if (total <= 5) {
    return Array.from({ length: total }, (_, i) => i + 1)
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
  const pageButtons = getVisiblePages(safePage, totalPages)

  if (compact) {
    return (
      <nav
        aria-label={`Paginasi ${itemLabel}`}
        className={`flex flex-col gap-2 border-t border-outline bg-surface-card px-3.5 py-2.5 text-[0.75rem] ${className}`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-on-surface-muted tabular-nums">
            {startItem}–{endItem} dari {totalItems} {itemLabel}
          </span>
          <span className="font-medium text-on-surface tabular-nums">
            Hal. {safePage}/{totalPages}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="press-scale inline-flex h-8 items-center gap-1 rounded-sm border border-outline bg-surface-card px-2.5 font-medium text-on-surface transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Prev</span>
          </button>

          <div className="flex items-center gap-1">
            {pageButtons.map((entry) =>
              typeof entry === 'string' ? (
                <span key={entry} aria-hidden="true" className="px-1 text-muted">
                  …
                </span>
              ) : (
                <button
                  key={entry}
                  type="button"
                  aria-current={entry === safePage ? 'page' : undefined}
                  onClick={() => onPageChange(entry)}
                  className={`inline-flex h-8 min-w-[2rem] items-center justify-center rounded-sm border px-1.5 font-medium tabular-nums transition-colors ${
                    entry === safePage
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-outline bg-surface-card text-on-surface-muted hover:bg-surface-muted hover:text-on-surface'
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
            className="press-scale inline-flex h-8 items-center gap-1 rounded-sm border border-outline bg-surface-card px-2.5 font-medium text-on-surface transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-45"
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
      className={`border-t border-outline bg-surface-card text-[0.75rem] ${className}`}
    >
      {/* Mobile / narrow viewport compact controls */}
      <div className="flex flex-col gap-2 px-3.5 py-2.5 sm:hidden">
        <div className="flex items-center justify-between gap-2">
          <span className="text-on-surface-muted tabular-nums">
            {startItem}–{endItem} dari {totalItems} {itemLabel}
          </span>
          <span className="shrink-0 font-medium text-on-surface tabular-nums">
            Hal. {safePage}/{totalPages}
          </span>
        </div>
        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            aria-label="Halaman sebelumnya"
            className="press-scale inline-flex h-8 shrink-0 items-center gap-0.5 rounded-sm border border-outline bg-surface-card px-2 font-medium text-on-surface transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Prev</span>
          </button>

          <div className="flex flex-wrap items-center justify-center gap-1">
            {pageButtons.map((entry) =>
              typeof entry === 'string' ? (
                <span key={entry} aria-hidden="true" className="px-0.5 text-muted">
                  …
                </span>
              ) : (
                <button
                  key={entry}
                  type="button"
                  aria-label={`Halaman ${entry}`}
                  aria-current={entry === safePage ? 'page' : undefined}
                  onClick={() => onPageChange(entry)}
                  className={`inline-flex h-8 min-w-[1.75rem] items-center justify-center rounded-sm border px-1 font-medium tabular-nums transition-colors ${
                    entry === safePage
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-outline bg-surface-card text-on-surface-muted hover:bg-surface-muted hover:text-on-surface'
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
            className="press-scale inline-flex h-8 shrink-0 items-center gap-0.5 rounded-sm border border-outline bg-surface-card px-2 font-medium text-on-surface transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Tablet / desktop full pagination */}
      <div className="hidden flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:flex">
        <p className="text-on-surface-muted tabular-nums">
          Menampilkan <strong className="font-semibold text-on-surface">{startItem}–{endItem}</strong> dari{' '}
          <strong className="font-semibold text-on-surface">{totalItems}</strong> {itemLabel}{' '}
          <span className="text-muted">({pageSize} per halaman)</span>
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="press-scale inline-flex h-8 items-center gap-1 rounded-sm border border-outline bg-surface-card px-2.5 font-medium text-on-surface transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sebelumnya</span>
          </button>

          <div className="flex items-center gap-1">
            {pageButtons.map((entry) =>
              typeof entry === 'string' ? (
                <span key={entry} aria-hidden="true" className="px-1.5 text-muted">
                  …
                </span>
              ) : (
                <button
                  key={entry}
                  type="button"
                  aria-label={`Halaman ${entry}`}
                  aria-current={entry === safePage ? 'page' : undefined}
                  onClick={() => onPageChange(entry)}
                  className={`inline-flex h-8 min-w-[2rem] items-center justify-center rounded-sm border px-2 font-medium tabular-nums transition-colors ${
                    entry === safePage
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-outline bg-surface-card text-on-surface-muted hover:bg-surface-muted hover:text-on-surface'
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
            className="press-scale inline-flex h-8 items-center gap-1 rounded-sm border border-outline bg-surface-card px-2.5 font-medium text-on-surface transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>Berikutnya</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </nav>
  )
}
