import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { DesktopLayout } from '@/components/layout/DesktopLayout'
import { ProtectedRoute } from '@/components/ui/ProtectedRoute'
import { AuthProvider } from '@/context/AuthContext'
import { SavingsProvider } from '@/context/SavingsContext'
import { ToastProvider } from '@/context/ToastContext'
import { LoginPage } from '@/pages/LoginPage'
import { DashboardPage } from '@/pages/desktop/DashboardPage'
import { TransactionsPage } from '@/pages/desktop/TransactionsPage'
import { WithdrawalsPage } from '@/pages/desktop/WithdrawalsPage'
import { ReconciliationPage } from '@/pages/desktop/ReconciliationPage'
import { BankDepositsPage } from '@/pages/desktop/BankDepositsPage'
import { AuditLogPage } from '@/pages/desktop/AuditLogPage'
import { ReportsPage } from '@/pages/desktop/ReportsPage'
import { StudentsPage } from '@/pages/desktop/StudentsPage'
import { TeachersPage } from '@/pages/desktop/TeachersPage'
import { WaliAccountsPage } from '@/pages/desktop/WaliAccountsPage'
import { BatchPromotionPage } from '@/pages/desktop/BatchPromotionPage'
import { AdminMobilePage } from '@/pages/mobile/AdminMobilePage'
import { WaliKelasMobilePage } from '@/pages/mobile/WaliKelasMobilePage'

function DesktopRoutes() {
  return (
    <DesktopLayout>
      {({ openNewTx, openReceipt }) => (
        <Routes>
          <Route
            index
            element={<DashboardPage onOpenNewTx={openNewTx} onPrintReceipt={openReceipt} />}
          />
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
          <Route path="akun-wali-kelas" element={<WaliAccountsPage />} />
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
      <AuthProvider>
        <SavingsProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/admin-mobile"
                element={
                  <ProtectedRoute allowedRoles={['admin_tu']}>
                    <AdminMobilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/wali-kelas"
                element={
                  <ProtectedRoute allowedRoles={['wali_kelas', 'admin_tu']}>
                    <WaliKelasMobilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/*"
                element={
                  <ProtectedRoute allowedRoles={['admin_tu']}>
                    <DesktopRoutes />
                  </ProtectedRoute>
                }
              />
            </Routes>
          </BrowserRouter>
        </SavingsProvider>
      </AuthProvider>
    </ToastProvider>
  )
}
