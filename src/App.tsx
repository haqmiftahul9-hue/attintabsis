import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { DesktopLayout } from '@/components/layout/DesktopLayout'
import { SavingsProvider } from '@/context/SavingsContext'
import { ToastProvider } from '@/context/ToastContext'
import { DashboardPage } from '@/pages/desktop/DashboardPage'
import { TransactionsPage } from '@/pages/desktop/TransactionsPage'
import { WithdrawalsPage } from '@/pages/desktop/WithdrawalsPage'
import { ReconciliationPage } from '@/pages/desktop/ReconciliationPage'
import { BankDepositsPage } from '@/pages/desktop/BankDepositsPage'
import { AuditLogPage } from '@/pages/desktop/AuditLogPage'
import { ReportsPage } from '@/pages/desktop/ReportsPage'
import { StudentsPage } from '@/pages/desktop/StudentsPage'
import { TeachersPage } from '@/pages/desktop/TeachersPage'
import { BatchPromotionPage } from '@/pages/desktop/BatchPromotionPage'
import { AdminMobilePage } from '@/pages/mobile/AdminMobilePage'
import { WaliKelasMobilePage } from '@/pages/mobile/WaliKelasMobilePage'

function DesktopRoutes() {
  return (
    <DesktopLayout>
      {({ openNewTx, openReceipt }) => (
        <Routes>
          <Route index element={<DashboardPage onPrintReceipt={openReceipt} />} />
          <Route
            path="transaksi"
            element={<TransactionsPage onOpenNewTx={openNewTx} onPrintReceipt={openReceipt} />}
          />
          <Route path="penarikan" element={<WithdrawalsPage onPrintReceipt={openReceipt} />} />
          <Route path="rekonsiliasi" element={<ReconciliationPage />} />
          <Route path="setor-bank" element={<BankDepositsPage />} />
          <Route path="log-audit" element={<AuditLogPage />} />
          <Route path="laporan" element={<ReportsPage />} />
          <Route path="siswa" element={<StudentsPage onOpenNewTx={openNewTx} />} />
          <Route path="wali-kelas-list" element={<TeachersPage />} />
          <Route path="kenaikan-kelas" element={<BatchPromotionPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
    </DesktopLayout>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <SavingsProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/admin-mobile" element={<AdminMobilePage />} />
            <Route path="/wali-kelas" element={<WaliKelasMobilePage />} />
            <Route path="/*" element={<DesktopRoutes />} />
          </Routes>
        </BrowserRouter>
      </SavingsProvider>
    </ToastProvider>
  )
}
