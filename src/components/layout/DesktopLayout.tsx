import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Search,
  Download,
  Loader2,
  Menu,
  X,
  ArrowLeft,
  Plus,
  LogOut,
  AlertCircle,
  RefreshCw,
} from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { CommandPalette } from '@/components/ui/CommandPalette'
import { TransactionModal } from '@/components/ui/TransactionModal'
import { ReceiptDialog } from '@/components/ui/ReceiptDialog'
import { StudentLedgerDialog } from '@/components/ui/StudentLedgerDialog'
import { useAuth } from '@/context/AuthContext'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import { ADMIN_NAV_GROUPS, ADMIN_ROUTE_TITLES } from '@/lib/adminNav'
import { exportAllTransactionsWorkbook } from '@/lib/excelExport'
import { getInitials } from '@/lib/format'
import type { Student, Transaction, TransactionType } from '@/types/savings'

interface DesktopLayoutProps {
  children: (ctx: {
    openNewTx: (type: TransactionType, studentId?: string) => void
    openReceipt: (tx: Transaction) => void
  }) => ReactNode
}

function BrandMark() {
  return (
    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-primary text-on-primary">
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <rect x="2" y="3.5" width="12" height="9" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
        <path d="M2 6.5H14" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="11.25" cy="9.5" r="1" fill="currentColor" />
      </svg>
    </span>
  )
}

export function DesktopLayout({ children }: DesktopLayoutProps) {
  const { profile, signOut } = useAuth()
  const { state, unreadAuditCount, loading, error, refresh } = useSavings()
  const { notify } = useToast()
  const location = useLocation()
  const navigate = useNavigate()

  const displayName = profile?.displayName ?? 'Admin Tata Usaha'
  const displayRole = profile?.role === 'wali_kelas' ? 'Wali Kelas' : 'Admin Tata Usaha'
  const displayInitials = getInitials(displayName)

  const handleLogout = async () => {
    await signOut()
    notify({
      message: profile ? 'Berhasil keluar dari akun' : 'Menuju halaman login',
      tone: 'info',
    })
    navigate('/login', { replace: true })
  }

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [txModal, setTxModal] = useState<{ open: boolean; type: TransactionType; studentId?: string }>({
    open: false,
    type: 'Tarik',
  })
  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null)
  const [ledgerStudent, setLedgerStudent] = useState<Student | null>(null)

  const pageTitle = ADMIN_ROUTE_TITLES[location.pathname] ?? 'Beranda'

  useEffect(() => {
    document.title = `${pageTitle} — Tabungan Siswa`
  }, [pageTitle])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const openNewTx = (type: TransactionType, studentId?: string) => {
    setTxModal({ open: true, type, studentId })
  }

  const handleExportExcel = async () => {
    if (exporting) return
    setExporting(true)
    try {
      const res = await exportAllTransactionsWorkbook(state)
      notify({
        message: 'File Excel (.xlsx) berhasil diunduh',
        description: `${res.filename} (${res.txCount} transaksi, 3 sheet).`,
        tone: 'success',
      })
    } catch {
      notify({
        message: 'Gagal membuat file Excel',
        description: 'Silakan coba beberapa saat lagi.',
        tone: 'error',
      })
    } finally {
      setExporting(false)
    }
  }

  const renderSidebarContent = (onNavigate?: () => void) => (
    <div className="flex min-h-full flex-col justify-between bg-surface-card">
      <div>
        {/* Brand Header */}
        <div className="flex h-[var(--spacing-topbar)] items-center justify-between gap-2 border-b border-outline px-4">
          <Link to="/" onClick={onNavigate} className="flex min-w-0 items-center gap-2.5 text-on-surface">
            <BrandMark />
            <span className="truncate text-[0.875rem] font-semibold tracking-[-0.015em]">Tabungan Siswa</span>
          </Link>
          {onNavigate && (
            <button
              type="button"
              onClick={onNavigate}
              aria-label="Tutup menu navigasi"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-outline text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Academic Year Chip */}
        <div className="px-4 pt-3 pb-2">
          <div className="flex items-center justify-between rounded-sm border border-outline bg-surface px-2.5 py-1.5">
            <span className="text-[0.75rem] font-medium text-on-surface-muted">Tahun Ajaran</span>
            <span className="font-mono text-[0.75rem] font-medium text-on-surface tabular-nums">
              {state.academicYear}
            </span>
          </div>
        </div>

        {/* Navigation Groups */}
        <nav aria-label="Menu Portal Utama" className="flex flex-col gap-5 px-3 py-2">
          {ADMIN_NAV_GROUPS.map((group) => (
            <div key={group.title} className="flex flex-col gap-0.5">
              <div className="px-2.5 py-1">
                <span className="text-[0.75rem] font-medium uppercase tracking-[0.06em] text-muted">
                  {group.title}
                </span>
              </div>
              <ul className="flex flex-col gap-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon
                  const badge = item.hasAuditBadge ? unreadAuditCount : 0
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.to === '/'}
                        onClick={onNavigate}
                        className={({ isActive }) =>
                          `flex items-center justify-between gap-2 rounded-sm px-2.5 ${
                            onNavigate ? 'min-h-10 py-2' : 'py-1.5'
                          } text-[0.8125rem] leading-[1.3] transition-colors ${
                            isActive
                              ? 'bg-surface-muted font-semibold text-on-surface'
                              : 'font-medium text-on-surface-muted hover:bg-surface hover:text-on-surface'
                          }`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <span className="flex min-w-0 items-center gap-2.5">
                              <Icon
                                className={`h-4 w-4 shrink-0 ${isActive ? 'text-on-surface' : 'text-muted'}`}
                                strokeWidth={isActive ? 2 : 1.75}
                                aria-hidden="true"
                              />
                              <span className="truncate">{item.label}</span>
                            </span>
                            {badge > 0 && (
                              <span className="inline-flex min-w-[1.25rem] items-center justify-center rounded-full border border-audit-border bg-audit-subtle px-1.5 py-0.5 text-[0.75rem] font-semibold leading-none text-on-audit-subtle tabular-nums">
                                {badge}
                              </span>
                            )}
                          </>
                        )}
                      </NavLink>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom Footer */}
      <div className="flex flex-col gap-2 border-t border-outline p-3">
        <Link
          to="/admin-mobile"
          onClick={onNavigate}
          className="press-scale inline-flex w-full items-center justify-center gap-1.5 rounded-sm border border-outline bg-surface-card px-2.5 py-1.5 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Kembali ke Mode Mobile</span>
        </Link>

        <button
          type="button"
          onClick={() => {
            onNavigate?.()
            void handleLogout()
          }}
          className="press-scale inline-flex w-full items-center justify-center gap-1.5 rounded-sm border border-outline bg-surface-card px-2.5 py-1.5 text-[0.75rem] font-medium text-on-withdrawal-subtle transition-colors hover:border-withdrawal-border hover:bg-withdrawal-subtle"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Keluar</span>
        </button>

        {/* Admin Profile */}
        <div className="flex min-w-0 items-center gap-2.5 border-t border-outline px-1 pt-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-outline bg-surface-muted">
            <span className="text-[0.75rem] font-semibold text-on-surface">{displayInitials}</span>
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-[0.75rem] font-semibold text-on-surface">{displayName}</span>
            <span className="truncate text-[0.75rem] text-on-surface-muted">{displayRole}</span>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-dvh w-full bg-surface">
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>

      {/* Fixed Desktop Sidebar (>= lg) */}
      <aside className="no-print sticky top-0 hidden h-dvh w-[13.5rem] shrink-0 overflow-y-auto border-r border-outline lg:block xl:w-[var(--spacing-sidebar)]">
        {renderSidebarContent()}
      </aside>

      {/* Mobile / Tablet Navigation Drawer */}
      <NativeDialog
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        variant="drawer"
        ariaLabel="Navigasi Portal Desktop"
      >
        <div className="h-dvh overflow-y-auto overscroll-contain border-r border-outline bg-surface-card pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)]">
          {renderSidebarContent(() => setDrawerOpen(false))}
        </div>
      </NativeDialog>

      {/* Right Workspace Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Utility Bar */}
        <header className="no-print sticky top-0 z-20 flex min-h-[var(--spacing-topbar)] shrink-0 items-center justify-between gap-2 border-b border-outline bg-surface-card pt-[env(safe-area-inset-top,0px)] pb-0 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] sm:gap-3 sm:px-4 lg:px-5 xl:px-6">
          {/* Left: Hamburger (mobile/tablet) + Breadcrumb */}
          <div className="flex min-w-0 flex-1 items-center gap-2 py-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu navigasi"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-outline bg-surface-card text-on-surface-muted hover:bg-surface-muted hover:text-on-surface lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-[0.8125rem]">
              <Link
                to="/"
                className="hidden shrink-0 text-on-surface-muted transition-colors hover:text-on-surface xl:inline"
              >
                Portal Desktop
              </Link>
              <span className="hidden shrink-0 text-muted xl:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-semibold text-on-surface">{pageTitle}</span>
            </nav>
          </div>

          {/* Right: Search Command Trigger + Actions */}
          <div className="flex shrink-0 items-center gap-1.5 py-2 sm:gap-2">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Cari siswa, NIS, atau kelas (Ctrl+K)"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center gap-2 rounded-sm border border-outline bg-surface px-2 text-[0.75rem] text-muted transition-colors hover:border-outline-strong hover:bg-surface-card hover:text-on-surface sm:h-8 sm:w-8 md:w-44 md:justify-between md:px-2.5 lg:w-48 xl:w-72"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden truncate md:inline">Cari siswa, NIS, atau kelas…</span>
              </span>
              <kbd className="hidden shrink-0 rounded-xs border border-outline bg-surface-card px-1.5 py-0.5 font-mono text-[0.75rem] leading-none text-on-surface-muted xl:inline">
                ⌘&nbsp;K
              </kbd>
            </button>

            <button
              type="button"
              disabled={exporting}
              onClick={handleExportExcel}
              aria-label="Export Excel"
              className="press-scale inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 rounded-sm border border-outline bg-surface-card text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted disabled:cursor-wait disabled:opacity-65 sm:h-8 sm:w-auto sm:px-3"
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-on-surface-muted" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5 shrink-0 text-on-surface-muted" aria-hidden="true" />
              )}
              <span className="hidden whitespace-nowrap sm:inline">
                {exporting ? 'Menyiapkan…' : 'Export Excel'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => openNewTx('Tarik')}
              className="press-scale inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-sm bg-primary px-2.5 text-[0.75rem] font-semibold text-on-primary hover:bg-primary-hover sm:h-8 sm:gap-1.5 sm:px-3"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden whitespace-nowrap sm:inline">Penarikan Dana</span>
              <span className="whitespace-nowrap sm:hidden">Tarik</span>
            </button>
          </div>
        </header>

        {/* Main Scrollable Content */}
        <main
          id="main-content"
          key={location.pathname}
          className="view-enter mx-auto flex w-full min-w-0 max-w-[1440px] flex-1 flex-col gap-4 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom,0px))] pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] sm:p-4 lg:p-5 xl:p-6"
        >
          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-withdrawal-border bg-withdrawal-subtle px-4 py-3 text-[0.8125rem] text-on-withdrawal-subtle"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p className="min-w-0">{error}</p>
              </div>
              <button
                type="button"
                onClick={() => void refresh()}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-sm border border-withdrawal-border bg-surface-card px-2.5 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Coba Lagi</span>
              </button>
            </div>
          )}

          {loading ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2.5 rounded-md border border-outline bg-surface-card px-6 py-20 text-on-surface-muted">
              <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
              <p role="status" className="text-[0.8125rem] font-medium">
                Memuat data tabungan dari Supabase…
              </p>
            </div>
          ) : (
            children({
              openNewTx,
              openReceipt: (tx) => setReceiptTx(tx),
            })
          )}
        </main>
      </div>

      {/* Global Overlays */}
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onOpenNewTx={(type, studentId) => openNewTx(type, studentId)}
        onOpenStudentLedger={(student) => setLedgerStudent(student)}
      />

      <StudentLedgerDialog
        student={ledgerStudent}
        onClose={() => setLedgerStudent(null)}
        onPrintReceipt={(tx) => {
          setLedgerStudent(null)
          setReceiptTx(tx)
        }}
      />

      <TransactionModal
        open={txModal.open}
        defaultType={txModal.type}
        defaultStudentId={txModal.studentId}
        actorName={displayName}
        actorRole="Admin TU"
        onClose={() => setTxModal((prev) => ({ ...prev, open: false }))}
        onSuccess={(tx) => {
          if (tx.type === 'Tarik') {
            setReceiptTx(tx)
          } else {
            navigate('/transaksi')
          }
        }}
      />

      <ReceiptDialog transaction={receiptTx} onClose={() => setReceiptTx(null)} />
    </div>
  )
}
