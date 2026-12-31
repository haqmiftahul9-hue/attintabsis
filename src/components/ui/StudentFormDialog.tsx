import { useEffect, useState } from 'react'
import { AlertCircle, X } from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import { formatRupiahInput, parseRupiahInput } from '@/lib/format'
import type { Student } from '@/types/savings'

interface StudentFormDialogProps {
  open: boolean
  mode: 'create' | 'edit'
  student?: Student | null
  defaultClassId?: string
  lockClass?: boolean
  actorName?: string
  actorRole?: 'Admin TU' | 'Wali Kelas'
  onClose: () => void
}

export function StudentFormDialog({
  open,
  mode,
  student,
  defaultClassId,
  lockClass = false,
  actorName = 'Admin Tata Usaha',
  actorRole = 'Admin TU',
  onClose,
}: StudentFormDialogProps) {
  const { state, addStudent, updateStudent } = useSavings()
  const { notify } = useToast()

  const [nis, setNis] = useState('')
  const [name, setName] = useState('')
  const [classId, setClassId] = useState('')
  const [parentName, setParentName] = useState('')
  const [parentPhone, setParentPhone] = useState('')
  const [initialBalanceRaw, setInitialBalanceRaw] = useState('')
  const [active, setActive] = useState(true)
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    setFormError('')
    setSubmitting(false)
    if (mode === 'edit' && student) {
      setNis(student.nis)
      setName(student.name)
      setClassId(state.classes.some((c) => c.id === student.classId) ? student.classId : (state.classes[0]?.id ?? ''))
      setParentName(student.parentName)
      setParentPhone(student.parentPhone === '-' ? '' : student.parentPhone)
      setActive(student.active)
      setInitialBalanceRaw('')
    } else {
      const fallbackClass =
        (defaultClassId && state.classes.some((c) => c.id === defaultClassId) ? defaultClassId : undefined) ??
        state.classes[0]?.id ??
        ''
      setNis('')
      setName('')
      setClassId(fallbackClass)
      setParentName('')
      setParentPhone('')
      setInitialBalanceRaw('')
      setActive(true)
    }
    // Intentionally omit state.classes to avoid wiping input while dialog is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, student, defaultClassId])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return

    setSubmitting(true)
    try {
      if (mode === 'edit' && student) {
        const res = await updateStudent({
          id: student.id,
          nis,
          name,
          classId: lockClass ? student.classId : classId,
          parentName,
          parentPhone,
          active,
        })

        if (!res.ok) {
          setFormError(res.error)
          return
        }

        notify({
          message: 'Data siswa diperbarui',
          description: `${res.student.name} (${res.student.active ? `Kelas ${res.student.className}` : 'Alumni'}).`,
          tone: 'success',
        })
        onClose()
        return
      }

      const res = await addStudent({
        nis,
        name,
        classId: lockClass && defaultClassId ? defaultClassId : classId,
        parentName,
        parentPhone,
        initialBalance: parseRupiahInput(initialBalanceRaw),
        actorName,
        actorRole,
        status: actorRole === 'Admin TU' ? 'Diterima' : 'Menunggu',
      })

      if (!res.ok) {
        setFormError(res.error)
        return
      }

      notify({
        message: 'Siswa baru ditambahkan',
        description: `${res.student.name} masuk ke Kelas ${res.student.className}.`,
        tone: 'success',
      })
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  const title = mode === 'edit' ? 'Edit Data Siswa' : 'Tambah Siswa Baru'

  return (
    <NativeDialog open={open} onClose={onClose} labelledBy="student-form-title">
      <div className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-lg border border-outline bg-surface-card p-4 text-on-surface shadow-[var(--shadow-overlay)] sm:p-5">
        <header className="mb-4 flex items-start justify-between gap-2">
          <div>
            <h1 id="student-form-title" className="text-[1rem] font-semibold">
              {title}
            </h1>
            {mode === 'edit' && student && (
              <p className="mt-0.5 text-[0.75rem] text-on-surface-muted">
                Perubahan nama atau NIS akan disinkronkan ke riwayat transaksi siswa.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form siswa"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-outline text-on-surface-muted hover:bg-surface-muted"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={handleSubmit} noValidate className="flex min-w-0 flex-col gap-3">
          <div className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-[0.75rem] font-medium">NIS</span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="202499"
                value={nis}
                onChange={(e) => {
                  setNis(e.target.value.replace(/\D/g, ''))
                  setFormError('')
                }}
                className="h-9 w-full min-w-0 rounded-sm border border-outline bg-surface px-2.5 font-mono text-base focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-[0.75rem] font-medium">Kelas</span>
              <select
                value={lockClass && defaultClassId && mode === 'create' ? defaultClassId : classId}
                disabled={lockClass}
                onChange={(e) => setClassId(e.target.value)}
                className="h-9 w-full min-w-0 rounded-sm border border-outline bg-surface-card px-2.5 text-base disabled:opacity-65 focus:border-primary focus:outline-none sm:text-[0.8125rem]"
              >
                {state.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    Kelas {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-[0.75rem] font-medium">Nama Lengkap</span>
            <input
              type="text"
              placeholder="Nama lengkap siswa…"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setFormError('')
              }}
              className="h-9 w-full min-w-0 rounded-sm border border-outline bg-surface px-2.5 text-base focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
            />
          </label>

          <div className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-[0.75rem] font-medium">Orang Tua / Wali</span>
              <input
                type="text"
                placeholder="Nama wali…"
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                className="h-9 w-full min-w-0 rounded-sm border border-outline bg-surface px-2.5 text-base focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-[0.75rem] font-medium">No. HP</span>
              <input
                type="tel"
                placeholder="0812-…"
                value={parentPhone}
                onChange={(e) => setParentPhone(e.target.value)}
                className="h-9 w-full min-w-0 rounded-sm border border-outline bg-surface px-2.5 text-base focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
            </label>
          </div>

          {mode === 'create' ? (
            <label className="flex flex-col gap-1">
              <span className="text-[0.75rem] font-medium">Saldo Awal (Rp, opsional)</span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={initialBalanceRaw}
                onChange={(e) => setInitialBalanceRaw(formatRupiahInput(e.target.value))}
                className="h-9 rounded-sm border border-outline bg-surface px-2.5 text-base tabular-nums focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
              {actorRole === 'Wali Kelas' && (
                <span className="text-[0.75rem] text-muted">
                  Jika diisi, setoran awal akan berstatus Menunggu verifikasi kas fisik TU.
                </span>
              )}
            </label>
          ) : (
            <label className="flex flex-col gap-1">
              <span className="text-[0.75rem] font-medium">Status Siswa</span>
              <select
                value={active ? 'active' : 'alumni'}
                onChange={(e) => setActive(e.target.value === 'active')}
                className="h-9 rounded-sm border border-outline bg-surface-card px-2.5 text-base focus:border-primary focus:outline-none sm:text-[0.8125rem]"
              >
                <option value="active">Aktif</option>
                <option value="alumni">Alumni (Arsip)</option>
              </select>
            </label>
          )}

          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-sm border border-withdrawal-border bg-withdrawal-subtle px-3 py-2 text-[0.75rem] text-on-withdrawal-subtle"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <div className="mt-1 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-sm border border-outline bg-surface-card text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 rounded-sm bg-primary text-[0.8125rem] font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60"
            >
              {submitting ? 'Menyimpan…' : mode === 'edit' ? 'Simpan Perubahan' : 'Simpan Siswa'}
            </button>
          </div>
        </form>
      </div>
    </NativeDialog>
  )
}
