import { useState } from 'react'
import { AlertTriangle, X } from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import { formatRupiah } from '@/lib/format'
import type { Student } from '@/types/savings'

interface DeleteStudentDialogProps {
  student: Student | null
  onClose: () => void
}

export function DeleteStudentDialog({ student, onClose }: DeleteStudentDialogProps) {
  const { state, deleteStudent, updateStudent } = useSavings()
  const { notify } = useToast()
  const [submitting, setSubmitting] = useState(false)

  const txCount = student ? state.transactions.filter((t) => t.studentId === student.id).length : 0

  const handleArchive = async () => {
    if (!student || submitting) return
    setSubmitting(true)
    try {
      const res = await updateStudent({
        id: student.id,
        nis: student.nis,
        name: student.name,
        classId: student.classId,
        parentName: student.parentName,
        parentPhone: student.parentPhone,
        active: false,
      })
      if (!res.ok) {
        notify({ message: res.error, tone: 'error' })
        return
      }
      notify({
        message: 'Siswa dipindahkan ke Alumni',
        description: `${student.name} diarsipkan beserta saldo ${formatRupiah(student.balance)}.`,
        tone: 'info',
      })
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!student || submitting) return
    setSubmitting(true)
    try {
      const res = await deleteStudent(student.id)
      if (!res.ok) {
        notify({ message: res.error, tone: 'error' })
        return
      }
      notify({
        message: 'Data siswa dihapus permanen',
        description:
          res.removedTxCount > 0
            ? `${student.name} beserta ${res.removedTxCount} transaksi terkait dihapus.`
            : `${student.name} berhasil dihapus.`,
        tone: 'info',
      })
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <NativeDialog open={Boolean(student)} onClose={onClose} labelledBy="delete-student-title">
      {student && (
        <div className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-lg border border-outline bg-surface-card p-4 text-on-surface shadow-[var(--shadow-overlay)] sm:p-5">
          <header className="mb-3 flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-on-withdrawal-subtle" aria-hidden="true" />
              <div className="min-w-0">
                <h1 id="delete-student-title" className="text-[1rem] font-semibold">
                  Hapus Data Siswa?
                </h1>
                <p className="mt-0.5 break-words text-[0.75rem] text-on-surface-muted">
                  {student.name} • NIS <span className="font-mono">{student.nis}</span> • {student.className}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup konfirmasi hapus siswa"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-outline text-on-surface-muted hover:bg-surface-muted"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          <div className="rounded-sm border border-audit-border bg-audit-subtle p-3 text-[0.75rem] text-on-audit-subtle">
            <p>
              Saldo saat ini: <strong className="tabular-nums">{formatRupiah(student.balance)}</strong> ({txCount}{' '}
              transaksi tercatat).
            </p>
            <p className="mt-1">
              Menghapus permanen akan menghapus siswa beserta riwayat transaksinya. Jika hanya lulus atau pindah,
              pilih <strong>Jadikan Alumni</strong> agar arsip saldo tetap tersimpan.
            </p>
          </div>

          <div className="mt-4 flex flex-col gap-2">
            {student.active && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleArchive()}
                className="h-9 w-full rounded-sm border border-outline bg-surface-card text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted disabled:opacity-60"
              >
                Jadikan Alumni (Aman)
              </button>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-sm border border-outline bg-surface-card text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDelete()}
                className="h-9 rounded-sm bg-withdrawal text-[0.8125rem] font-semibold text-on-primary hover:bg-on-withdrawal-subtle disabled:opacity-60"
              >
                {submitting ? 'Menghapus…' : 'Hapus Permanen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </NativeDialog>
  )
}
