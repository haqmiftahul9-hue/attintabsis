import {
  Home,
  ReceiptText,
  Banknote,
  ClipboardCheck,
  Landmark,
  History,
  FileSpreadsheet,
  GraduationCap,
  IdCard,
  KeyRound,
  ArrowUpCircle,
  type LucideIcon,
} from 'lucide-react'

export interface AdminNavItem {
  label: string
  /** Label ringkas untuk bottom navigation mobile */
  shortLabel?: string
  to: string
  icon: LucideIcon
  /** Tampilkan badge jumlah audit belum ditinjau */
  hasAuditBadge?: boolean
  /** ID tab yang sudah tampil langsung di bottom navigation mobile admin */
  mobileTabId?: 'beranda' | 'transaksi' | 'log-edit'
}

export interface AdminNavGroup {
  title: string
  items: AdminNavItem[]
}

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    title: 'UTAMA',
    items: [
      { label: 'Beranda', to: '/', icon: Home, mobileTabId: 'beranda' },
      {
        label: 'Transaksi Harian',
        shortLabel: 'Transaksi',
        to: '/transaksi',
        icon: ReceiptText,
        mobileTabId: 'transaksi',
      },
      { label: 'Penarikan Dana', to: '/penarikan', icon: Banknote },
      { label: 'Rekonsiliasi Kas', to: '/rekonsiliasi', icon: ClipboardCheck },
      { label: 'Setor ke Bank', to: '/setor-bank', icon: Landmark },
    ],
  },
  {
    title: 'PENGAWASAN',
    items: [
      {
        label: 'Log Edit & Audit',
        shortLabel: 'Log Edit',
        to: '/log-audit',
        icon: History,
        hasAuditBadge: true,
        mobileTabId: 'log-edit',
      },
      { label: 'Rekap & Laporan', to: '/laporan', icon: FileSpreadsheet },
    ],
  },
  {
    title: 'MASTER DATA',
    items: [
      { label: 'Data Siswa & Kelas', to: '/siswa', icon: GraduationCap },
      { label: 'Wali Kelas', to: '/wali-kelas-list', icon: IdCard },
      { label: 'Akun Wali Kelas', to: '/akun-wali-kelas', icon: KeyRound },
      { label: 'Kenaikan Kelas Massal', to: '/kenaikan-kelas', icon: ArrowUpCircle },
    ],
  },
]

export const ADMIN_ROUTE_TITLES: Record<string, string> = Object.fromEntries(
  ADMIN_NAV_GROUPS.flatMap((group) => group.items.map((item) => [item.to, item.label])),
)

export const ADMIN_MOBILE_PRIMARY_ITEMS: (AdminNavItem & {
  mobileTabId: NonNullable<AdminNavItem['mobileTabId']>
})[] = ADMIN_NAV_GROUPS.flatMap((group) =>
  group.items.filter(
    (item): item is AdminNavItem & { mobileTabId: NonNullable<AdminNavItem['mobileTabId']> } =>
      Boolean(item.mobileTabId),
  ),
)

export const ADMIN_MOBILE_MORE_GROUPS: AdminNavGroup[] = ADMIN_NAV_GROUPS.map((group) => ({
  title: group.title,
  items: group.items.filter((item) => !item.mobileTabId),
})).filter((group) => group.items.length > 0)
