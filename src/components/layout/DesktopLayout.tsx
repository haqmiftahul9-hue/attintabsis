import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  ReceiptText,
  Banknote,
  ClipboardCheck,
  Landmark,
  History,
  FileSpreadsheet,
  GraduationCap,
  IdCard,
  ArrowUpCircle,
  Search,
  Download,
  Menu,
  X,
  ArrowLeft,
  Plus,
} from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { CommandPalette } from '@/components/ui/CommandPalette'
import { TransactionModal } from '@/components/ui/TransactionModal'
import { ReceiptDialog } from '@/components/ui/ReceiptDialog'
import { StudentLedgerDialog } from '@/components/ui/StudentLedgerDialog'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import { exportToCsv, formatDateKeyShort, formatFullDateTime, getTransactionDateKey } from '@/lib/format'
import type { Student, Transaction, TransactionType } from '@/types/savings'

interface NavItem {
  label: string
  to: string
  icon: typeof LayoutDashboard
  badge?: number
}

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/transaksi': 'Transaksi Harian',
  '/penarikan': 'Penarikan Dana',
  '/rekonsiliasi': 'Rekonsiliasi Kas',
  '/setor-bank': 'Setor ke Bank',
  '/log-audit': 'Log Aktivitas & Edit',
  '/laporan': 'Rekap & Laporan',
  '/siswa': 'Data Siswa & Kelas',
  '/wali-kelas-list': 'Wali Kelas',
  '/kenaikan-kelas': 'Kenaikan Kelas Massal',
}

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
  const { state, unreadAuditCount } = useSavings()
  const { notify } = useToast()
  const location = useLocation()
  const navigate = useNavigate()

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  const [txModal, setTxModal] = useState<{ open: boolean; type: TransactionType; studentId?: string }>({
    open: false,
    type: 'Tarik',
  })
  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null)
  const [ledgerStudent, setLedgerStudent] = useState<Student | null>(null)

  const pageTitle = ROUTE_TITLES[location.pathname] ?? 'Dashboard'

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

  const navGroups: { title: string; items: NavItem[] }[] = [
    {
      title: 'UTAMA',
      items: [
        { label: 'Dashboard', to: '/', icon: LayoutDashboard },
        { label: 'Transaksi Harian', to: '/transaksi', icon: ReceiptText },
        { label: 'Penarikan Dana', to: '/penarikan', icon: Banknote },
        { label: 'Rekonsiliasi Kas', to: '/rekonsiliasi', icon: ClipboardCheck },
        { label: 'Setor ke Bank', to: '/setor-bank', icon: Landmark },
      ],
    },
    {
      title: 'PENGAWASAN',
      items: [
        { label: 'Log Aktivitas & Edit', to: '/log-audit', icon: History, badge: unreadAuditCount },
        { label: 'Rekap & Laporan', to: '/laporan', icon: FileSpreadsheet },
      ],
    },
    {
      title: 'MASTER DATA',
      items: [
        { label: 'Data Siswa & Kelas', to: '/siswa', icon: GraduationCap },
        { label: 'Wali Kelas', to: '/wali-kelas-list', icon: IdCard },
        { label: 'Kenaikan Kelas Massal', to: '/kenaikan-kelas', icon: ArrowUpCircle },
      ],
    },
  ]

  const openNewTx = (type: TransactionType, studentId?: string) => {
    setTxModal({ open: true, type, studentId })
  }

  const handleExportCsv = () => {
    exportToCsv(
      `rekap-tabungan-siswa-${new Date().toISOString().slice(0, 10)}.csv`,
      ['No Struk', 'Tanggal Menabung', 'Waktu Catat', 'NIS', 'Siswa', 'Kelas', 'Tipe', 'Nominal (Rp)', 'Status Koreksi', 'Penginput', 'Status Kas', 'Alasan Edit'],
      state.transactions.map((t) => [
        t.receiptNo,
        formatDateKeyShort(getTransactionDateKey(t)),
        formatFullDateTime(t.createdAt),
        t.studentNis,
        t.studentName,
        t.className,
        t.type,
        t.type === 'Setor' ? t.amount : -t.amount,
        t.edited ? 'Diedit' : 'Asli',
        `${t.actorName} (${t.actorRole})`,
        t.status,
        t.editReason ?? '',
      ]),
    )
    notify({
      message: 'File CSV siap dibuka di Excel',
      description: `${state.transactions.length} baris transaksi berhasil diekspor.`,
      tone: 'success',
    })
  }

  const renderSidebarContent = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col justify-between bg-surface-card">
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
              className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-outline text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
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
          {navGroups.map((group) => (
            <div key={group.title} className="flex flex-col gap-0.5">
              <div className="px-2.5 py-1">
                <span className="text-[0.75rem] font-medium uppercase tracking-[0.06em] text-muted">
                  {group.title}
                </span>
              </div>
              {group.items.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `flex items-center justify-between gap-2 rounded-sm px-2.5 py-1.5 text-[0.8125rem] leading-[1.3] transition-colors ${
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
                        {typeof item.badge === 'number' && item.badge > 0 && (
                          <span className="inline-flex min-w-[1.25rem] items-center justify-center rounded-full border border-audit-border bg-audit-subtle px-1.5 py-0.5 text-[0.75rem] font-semibold leading-none text-on-audit-subtle tabular-nums">
                            {item.badge}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                )
              })}
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom Footer */}
      <div className="flex flex-col gap-2.5 border-t border-outline p-3">
        <Link
          to="/admin-mobile"
          onClick={onNavigate}
          className="press-scale inline-flex w-full items-center justify-center gap-1.5 rounded-sm border border-outline bg-surface-card px-2.5 py-1.5 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Kembali ke Mode Mobile</span>
        </Link>

        {/* Admin Profile */}
        <div className="flex items-center gap-2.5 border-t border-outline pt-2.5 px-1">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-outline bg-surface-muted">
            <span className="text-[0.75rem] font-semibold text-on-surface">RS</span>
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-[0.75rem] font-semibold text-on-surface">Ibu Ratna Sari</span>
            <span className="truncate text-[0.75rem] text-on-surface-muted">Admin Tata Usaha</span>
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
      <aside className="no-print sticky top-0 hidden h-dvh w-[var(--spacing-sidebar)] shrink-0 overflow-y-auto border-r border-outline lg:block">
        {renderSidebarContent()}
      </aside>

      {/* Mobile / Tablet Navigation Drawer */}
      <NativeDialog
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        variant="drawer"
        ariaLabel="Navigasi Portal Desktop"
      >
        <div className="h-dvh overflow-y-auto border-r border-outline bg-surface-card">
          {renderSidebarContent(() => setDrawerOpen(false))}
        </div>
      </NativeDialog>

      {/* Right Workspace Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Utility Bar (56px) */}
        <header className="no-print sticky top-0 z-20 flex h-[var(--spacing-topbar)] shrink-0 items-center justify-between gap-3 border-b border-outline bg-surface-card px-4 lg:px-6">
          {/* Left: Hamburger (mobile) + Breadcrumb */}
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu navigasi"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-outline bg-surface-card text-on-surface-muted hover:bg-surface-muted hover:text-on-surface lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-[0.8125rem]">
              <Link
                to="/"
                className="hidden text-on-surface-muted transition-colors hover:text-on-surface sm:inline"
              >
                Portal Desktop
              </Link>
              <span className="hidden text-muted sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-semibold text-on-surface">{pageTitle}</span>
            </nav>
          </div>

          {/* Right: Search Command Trigger + Actions */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Cari siswa, NIS, atau kelas (Ctrl+K)"
              className="inline-flex h-8 items-center justify-between gap-2 rounded-sm border border-outline bg-surface px-2.5 text-[0.75rem] text-muted transition-colors hover:border-outline-strong hover:bg-surface-card hover:text-on-surface md:w-64 lg:w-72"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden truncate md:inline">Cari siswa, NIS, atau kelas…</span>
              </span>
              <kbd className="hidden shrink-0 rounded-xs border border-outline bg-surface-card px-1.5 py-0.5 font-mono text-[0.75rem] leading-none text-on-surface-muted md:inline">
                ⌘&nbsp;K
              </kbd>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="press-scale inline-flex h-8 items-center justify-center gap-1.5 rounded-sm border border-outline bg-surface-card px-2.5 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted sm:px-3"
            >
              <Download className="h-3.5 w-3.5 shrink-0 text-on-surface-muted" aria-hidden="true" />
              <span className="hidden sm:inline">Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => openNewTx('Tarik')}
              className="press-scale inline-flex h-8 items-center justify-center gap-1.5 rounded-sm bg-primary px-2.5 text-[0.75rem] font-semibold text-on-primary hover:bg-primary-hover sm:px-3"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Penarikan Dana</span>
              <span className="sm:hidden">Tarik</span>
            </button>
          </div>
        </header>

        {/* Main Scrollable Content */}
        <main
          id="main-content"
          key={location.pathname}
          className="view-enter mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-4 p-4 lg:p-6"
        >
          {children({
            openNewTx,
            openReceipt: (tx) => setReceiptTx(tx),
          })}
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
        actorName="Ibu Ratna"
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
