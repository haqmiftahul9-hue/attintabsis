import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Search,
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
  Smartphone,
} from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { useSavings } from '@/context/SavingsContext'
import { formatRupiah } from '@/lib/format'
import type { Student } from '@/types/savings'

interface CommandPaletteProps {
  open: boolean
  onClose: () => void
  onOpenNewTx: (type: 'Setor' | 'Tarik', studentId?: string) => void
  onOpenStudentLedger?: (student: Student) => void
}

const NAV_COMMANDS = [
  { label: 'Dashboard', path: '/', icon: LayoutDashboard, group: 'Halaman' },
  { label: 'Transaksi Harian', path: '/transaksi', icon: ReceiptText, group: 'Halaman' },
  { label: 'Penarikan Dana', path: '/penarikan', icon: Banknote, group: 'Halaman' },
  { label: 'Rekonsiliasi Kas', path: '/rekonsiliasi', icon: ClipboardCheck, group: 'Halaman' },
  { label: 'Setor ke Bank', path: '/setor-bank', icon: Landmark, group: 'Halaman' },
  { label: 'Log Aktivitas & Edit', path: '/log-audit', icon: History, group: 'Halaman' },
  { label: 'Rekap & Laporan', path: '/laporan', icon: FileSpreadsheet, group: 'Halaman' },
  { label: 'Data Siswa & Kelas', path: '/siswa', icon: GraduationCap, group: 'Halaman' },
  { label: 'Wali Kelas', path: '/wali-kelas-list', icon: IdCard, group: 'Halaman' },
  { label: 'Kenaikan Kelas Massal', path: '/kenaikan-kelas', icon: ArrowUpCircle, group: 'Halaman' },
  { label: 'Mode Mobile Admin TU', path: '/admin-mobile', icon: Smartphone, group: 'Mode Tampilan' },
]

export function CommandPalette({ open, onClose, onOpenNewTx, onOpenStudentLedger }: CommandPaletteProps) {
  const { state } = useSavings()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (open) setQuery('')
  }, [open])

  const trimmed = query.trim().toLowerCase()

  const matchedPages = useMemo(
    () =>
      NAV_COMMANDS.filter((item) => !trimmed || item.label.toLowerCase().includes(trimmed)),
    [trimmed],
  )

  const matchedStudents = useMemo(() => {
    if (!trimmed) return state.students.slice(0, 5)
    return state.students
      .filter(
        (s) =>
          s.name.toLowerCase().includes(trimmed) ||
          s.nis.includes(trimmed) ||
          s.className.toLowerCase().includes(trimmed),
      )
      .slice(0, 8)
  }, [state.students, trimmed])

  const go = (path: string) => {
    navigate(path)
    onClose()
  }

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      ariaLabel="Pencarian cepat perintah dan siswa"
      className="dialog-modal w-[calc(100%-2rem)] max-w-lg"
    >
      <div className="overflow-hidden rounded-lg border border-outline bg-surface-card text-on-surface shadow-[var(--shadow-overlay)]">
        <div className="flex items-center border-b border-outline px-3.5 py-2.5">
          <Search className="mr-2.5 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari siswa, NIS, kelas, atau halaman…"
            aria-label="Cari siswa, NIS, kelas, atau halaman"
            className="w-full border-0 bg-transparent text-base text-on-surface placeholder:text-muted focus:outline-none sm:text-[0.875rem]"
          />
          <button
            type="button"
            onClick={onClose}
            className="ml-2 rounded-xs border border-outline bg-surface px-1.5 py-0.5 font-mono text-[0.75rem] text-muted hover:text-on-surface"
          >
            Esc
          </button>
        </div>

        <div className="max-h-[24rem] overflow-y-auto overscroll-contain p-2">
          {matchedPages.length > 0 && (
            <div className="mb-2">
              <p className="px-2.5 py-1 text-[0.75rem] font-medium text-muted">Navigasi</p>
              <div className="flex flex-col">
                {matchedPages.map((cmd) => {
                  const Icon = cmd.icon
                  return (
                    <button
                      key={cmd.path}
                      type="button"
                      onClick={() => go(cmd.path)}
                      className="flex w-full items-center justify-between gap-2 rounded-sm px-2.5 py-2 text-start text-[0.8125rem] text-on-surface transition-colors hover:bg-surface-muted"
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                        <span className="font-medium">{cmd.label}</span>
                      </span>
                      <span className="text-[0.75rem] text-muted">{cmd.group}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {matchedStudents.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[0.75rem] font-medium text-muted">Siswa</p>
              <div className="flex flex-col">
                {matchedStudents.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-sm px-2.5 py-2 transition-colors hover:bg-surface-muted"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[0.8125rem] font-medium text-on-surface">
                        {s.name}{' '}
                        <span className="font-mono text-[0.75rem] font-normal text-muted">
                          {s.nis}
                        </span>
                      </p>
                      <p className="text-[0.75rem] text-on-surface-muted tabular-nums">
                        Kelas {s.className} | Saldo {formatRupiah(s.balance)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {onOpenStudentLedger && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose()
                            onOpenStudentLedger(s)
                          }}
                          className="rounded-xs border border-outline bg-surface-card px-2 py-1 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
                        >
                          Riwayat
                        </button>
                      )}
                      {s.active ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onClose()
                              onOpenNewTx('Setor', s.id)
                            }}
                            className="rounded-xs border border-outline bg-surface-card px-2 py-1 text-[0.75rem] font-medium text-on-deposit-subtle hover:bg-deposit-subtle"
                          >
                            Setor
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onClose()
                              onOpenNewTx('Tarik', s.id)
                            }}
                            className="rounded-xs border border-outline bg-surface-card px-2 py-1 text-[0.75rem] font-medium text-on-withdrawal-subtle hover:bg-withdrawal-subtle"
                          >
                            Tarik
                          </button>
                        </>
                      ) : (
                        <span className="rounded-xs bg-surface-muted px-2 py-0.5 text-[0.75rem] font-medium text-muted">
                          Alumni
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {matchedPages.length === 0 && matchedStudents.length === 0 && (
            <p className="px-3 py-6 text-center text-[0.8125rem] text-muted">
              Tidak ditemukan hasil untuk “{query}”.
            </p>
          )}
        </div>
      </div>
    </NativeDialog>
  )
}
