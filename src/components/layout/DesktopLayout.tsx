import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Search,
  Download,
  Loader2,
  Menu,
  X,
  Smartphone,
  Plus,
  LogOut,
  AlertCircle,
  RefreshCw,
  Bell,
  Calendar,
} from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { CommandPalette } from '@/components/ui/CommandPalette'
import { LogoutConfirmDialog } from '@/components/ui/LogoutConfirmDialog'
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

function formatAcademicYearLabel(raw: string): string {
  const cleaned = raw.trim().replace(/^TA\s+/i, '')
  return cleaned ? `TA ${cleaned}` : 'TA 2026/2027'
}

interface DesktopLayoutProps {
  children: (ctx: {
    openNewTx: (type: TransactionType, studentId?: string) => void
    openReceipt: (tx: Transaction) => void
  }) => ReactNode
}

function BrandMark() {
  return (
    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#4c0519] text-white shadow-lg shadow-rose-900/15">
      <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <rect x="2" y="3.5" width="12" height="9" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
        <path d="M2 6.5H14" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="11.25" cy="9.5" r="1" fill="currentColor" />
      </svg>
    </span>
  )
}

export function DesktopLayout({ children }: DesktopLayoutProps) {
  const { profile, signOut } = useAuth()
  const { state, unreadAuditCount, error, refresh } = useSavings()
  const { notify } = useToast()
  const location = useLocation()
  const navigate = useNavigate()

  const displayName = profile?.displayName ?? 'Admin Tata Usaha'
  const firstName = displayName.split(' ')[0] || 'Admin'
  const displayRole = profile?.role === 'wali_kelas' ? 'Wali Kelas' : 'Admin Tata Usaha'
  const displayInitials = getInitials(displayName)
  const academicYearLabel = formatAcademicYearLabel(state.academicYear)

  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)

  const handleConfirmLogout = async () => {
    setLogoutConfirmOpen(false)
    await signOut()
    notify({
      message: profile ? 'Berhasil keluar dari akun' : 'Menuju halaman login',
      tone: 'info',
    })
    navigate('/login', { replace: true })
  }

  const navigateSmooth = (to: string, onAfter?: () => void) => {
    onAfter?.()
    if (location.pathname === to) return
    navigate(to)
    window.scrollTo(0, 0)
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
  const isHome = location.pathname === '/'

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
    <div className="flex min-h-full flex-col justify-between bg-white">
      <div className="p-6 xl:p-7">
        {/* Brand Header */}
        <div className="mb-7 flex items-center justify-between gap-2">
          <Link
            to="/"
            onClick={(e) => {
              e.preventDefault()
              navigateSmooth('/', onNavigate)
            }}
            className="flex min-w-0 items-center gap-3 text-[#4c0519]"
          >
            <BrandMark />
            <div className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-[1.0625rem] font-bold tracking-tight text-[#4c0519]">
                Tabungan Siswa
              </span>
              <span className="truncate text-[0.6875rem] font-semibold uppercase tracking-wider text-slate-400">
                SDIT ATTIN SUMBAR
              </span>
            </div>
          </Link>
          {onNavigate && (
            <button
              type="button"
              onClick={onNavigate}
              aria-label="Tutup menu navigasi"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Active Academic Year Badge (compact, non-interactive info chip) */}
        <div className="mb-5">
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/80 px-2.5 py-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#4c0519]/10 text-[#4c0519]">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
              <span className="truncate text-[0.6875rem] font-medium text-slate-500">
                Tahun Ajaran
              </span>
              <span className="shrink-0 whitespace-nowrap text-[0.75rem] font-bold text-slate-900 tabular-nums">
                {academicYearLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Groups */}
        <nav aria-label="Menu Portal Utama" className="space-y-7">
          {ADMIN_NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="mb-2.5 px-3 text-[0.625rem] font-bold uppercase tracking-[0.2em] text-slate-400">
                {group.title}
              </p>
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon
                  const badge = item.hasAuditBadge ? unreadAuditCount : 0
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.to === '/'}
                        onClick={(e) => {
                          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                          e.preventDefault()
                          navigateSmooth(item.to, onNavigate)
                        }}
                        className={({ isActive }) =>
                          `group flex items-center justify-between gap-2 rounded-xl px-3.5 ${
                            onNavigate ? 'min-h-11 py-2.5' : 'py-2.5'
                          } text-[0.8125rem] font-semibold leading-[1.3] transition-colors duration-150 ${
                            isActive
                              ? 'sidebar-active'
                              : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'
                          }`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <span className="flex min-w-0 items-center gap-3">
                              <Icon
                                className={`h-[1.125rem] w-[1.125rem] shrink-0 transition-colors duration-150 ${
                                  isActive
                                    ? 'text-white'
                                    : 'text-slate-400 group-hover:text-slate-700'
                                }`}
                                strokeWidth={isActive ? 2.1 : 1.75}
                                aria-hidden="true"
                              />
                              <span className="truncate">{item.label}</span>
                            </span>
                            {badge > 0 && (
                              <span
                                className={`inline-flex min-w-[1.375rem] items-center justify-center rounded-full px-1.5 py-0.5 text-[0.6875rem] font-bold leading-none tabular-nums ${
                                  isActive
                                    ? 'bg-white/20 text-white'
                                    : 'border border-audit-border bg-audit-subtle text-on-audit-subtle'
                                }`}
                              >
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

      {/* Bottom Footer Actions */}
      <div className="space-y-2.5 border-t border-slate-100 p-5">
        <Link
          to="/admin-mobile"
          onClick={onNavigate}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[0.75rem] font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Mode Mobile Admin</span>
        </Link>

        <button
          type="button"
          onClick={() => {
            onNavigate?.()
            setLogoutConfirmOpen(true)
          }}
          className="group flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-50 py-3.5 text-[0.8125rem] font-bold text-rose-600 transition-colors duration-150 hover:bg-rose-100 active:scale-[0.98]"
        >
          <LogOut
            className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:-translate-x-0.5"
            aria-hidden="true"
          />
          <span>Keluar dari Akun</span>
        </button>

        {/* Admin Profile */}
        <div className="flex min-w-0 items-center gap-3 px-1 pt-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-rose-100 bg-rose-50 text-[0.75rem] font-bold text-[#4c0519]">
            {displayInitials}
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-[0.75rem] font-bold text-slate-900">{displayName}</span>
            <span className="truncate text-[0.6875rem] text-slate-500">{displayRole}</span>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-dvh w-full bg-[#F9F9FB]">
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>

      {/* Persistent Desktop Sidebar (>= lg) */}
      <aside
        className="no-print sticky top-0 hidden h-dvh w-[264px] shrink-0 overflow-y-auto border-r border-slate-100 bg-white scrollbar-hide lg:block xl:w-[var(--spacing-sidebar)]"
      >
        {renderSidebarContent()}
      </aside>

      {/* Mobile / Tablet Navigation Drawer (no view-transition-name to avoid duplicate names) */}
      <NativeDialog
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        variant="drawer"
        ariaLabel="Navigasi Portal Desktop"
      >
        <div className="h-dvh overflow-y-auto overscroll-contain border-r border-slate-100 bg-white pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)]">
          {renderSidebarContent(() => setDrawerOpen(false))}
        </div>
      </NativeDialog>

      {/* Right Workspace Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Persistent Top Header */}
        <header
          className="no-print sticky top-0 z-20 flex min-h-[4.5rem] shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-white/95 backdrop-blur-sm pt-[env(safe-area-inset-top,0px)] pb-0 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] sm:gap-3 sm:px-6 lg:min-h-[var(--spacing-topbar)] lg:px-8 xl:px-10"
        >
          {/* Left: Hamburger (mobile/tablet) + Greeting / Title */}
          <div className="flex min-w-0 flex-1 items-center gap-2.5 py-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu navigasi"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 lg:hidden"
            >
              <Menu className="h-4.5 w-4.5" aria-hidden="true" />
            </button>
            <div className="flex min-w-0 flex-col">
              <p className="truncate text-[0.9375rem] font-bold tracking-tight text-slate-900 sm:text-[1.0625rem]">
                {isHome ? `Selamat datang, ${firstName}!` : pageTitle}
              </p>
              <p className="hidden truncate text-[0.75rem] text-slate-500 sm:block">
                {isHome
                  ? `Kelola tabungan siswa SDIT ATTIN SUMBAR · ${academicYearLabel}`
                  : `Portal Tata Usaha · SDIT ATTIN SUMBAR`}
              </p>
            </div>
          </div>

          {/* Right: Pill Search + Bell + Export + Primary Action + Avatar */}
          <div className="flex shrink-0 items-center gap-1.5 py-2.5 sm:gap-2.5">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Cari siswa, NIS, atau kelas (Ctrl+K)"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-full border border-slate-100 bg-[#F9F9FB] px-2.5 text-[0.75rem] text-slate-500 transition-colors hover:border-slate-200 hover:bg-slate-100 hover:text-slate-900 md:w-48 md:justify-between md:px-4 lg:w-56 xl:w-72"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span className="hidden truncate md:inline">Cari siswa, NIS, kelas…</span>
              </span>
              <kbd className="hidden shrink-0 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[0.6875rem] leading-none text-slate-500 xl:inline">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              disabled={exporting}
              onClick={handleExportExcel}
              aria-label="Export Excel"
              className="press-scale inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-[0.75rem] font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-wait disabled:opacity-65 sm:w-auto sm:px-3.5"
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-slate-500" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              )}
              <span className="hidden whitespace-nowrap xl:inline">
                {exporting ? 'Menyiapkan…' : 'Export Excel'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => openNewTx('Tarik')}
              className="press-scale inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#4c0519] px-3 text-[0.75rem] font-bold text-white shadow-md shadow-rose-900/15 transition-all hover:bg-[#3d0414] sm:px-4"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden whitespace-nowrap sm:inline">Penarikan Dana</span>
              <span className="whitespace-nowrap sm:hidden">Tarik</span>
            </button>

            <div className="hidden items-center gap-2 border-l border-slate-100 pl-3 md:flex">
              <button
                type="button"
                onClick={() => navigateSmooth('/log-audit')}
                aria-label={
                  unreadAuditCount > 0
                    ? `Notifikasi audit, ${unreadAuditCount} belum ditinjau`
                    : 'Log edit dan audit'
                }
                className="relative flex h-10 w-10 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <Bell className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
                {unreadAuditCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white"
                  />
                )}
              </button>
              <div
                title={`${displayName} (${displayRole})`}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-rose-100 bg-rose-50 text-[0.75rem] font-bold text-[#4c0519] ring-2 ring-white"
              >
                {displayInitials}
              </div>
            </div>
          </div>
        </header>

        {/* Main Scrollable Content (tetap ter-mount agar transisi mulus tanpa kedipan) */}
        <main
          id="main-content"
          className="mx-auto flex w-full min-w-0 max-w-[1440px] flex-1 flex-col gap-6 pt-5 pb-[max(2rem,env(safe-area-inset-bottom,0px))] pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] sm:p-6 lg:p-8 xl:p-10"
        >
          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-withdrawal-border bg-withdrawal-subtle px-5 py-3.5 text-[0.8125rem] text-on-withdrawal-subtle"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p className="min-w-0">{error}</p>
              </div>
              <button
                type="button"
                onClick={() => void refresh()}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-withdrawal-border bg-white px-3.5 text-[0.75rem] font-bold text-slate-900 hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Coba Lagi</span>
              </button>
            </div>
          )}

          <div key={location.pathname} className="view-enter flex flex-1 flex-col gap-6">
            {children({
              openNewTx,
              openReceipt: (tx) => setReceiptTx(tx),
            })}
          </div>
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
            navigateSmooth('/transaksi')
          }
        }}
      />

      <ReceiptDialog transaction={receiptTx} onClose={() => setReceiptTx(null)} />

      <LogoutConfirmDialog
        open={logoutConfirmOpen}
        userName={displayName}
        roleLabel={displayRole}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={handleConfirmLogout}
      />
    </div>
  )
}
