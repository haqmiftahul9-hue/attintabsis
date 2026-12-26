import { useEffect, useState } from 'react'
import { AlertCircle, X } from 'lucide-react'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import type { SchoolClass, Teacher } from '@/types/savings'

interface TeacherFormDialogProps {
  open: boolean
  mode: 'create' | 'edit'
  schoolClass?: SchoolClass | null
  teacher?: Teacher | null
  onClose: () => void
}

export function TeacherFormDialog({
  open,
  mode,
  schoolClass,
  teacher,
  onClose,
}: TeacherFormDialogProps) {
  const { addTeacherClass, updateTeacherClass } = useSavings()
  const { notify } = useToast()

  const [teacherName, setTeacherName] = useState('')
  const [teacherShortName, setTeacherShortName] = useState('')
  const [nip, setNip] = useState('')
  const [phone, setPhone] = useState('')
  const [className, setClassName] = useState('')
  const [grade, setGrade] = useState('1')
  const [room, setRoom] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setError('')
    if (mode === 'edit' && schoolClass) {
      setTeacherName(teacher ? teacher.name : '')
      setTeacherShortName(teacher ? teacher.shortName : '')
      setNip(teacher && teacher.nip !== '-' ? teacher.nip : '')
      setPhone(teacher && teacher.phone !== '-' ? teacher.phone : '')
      setClassName(schoolClass.name)
      setGrade(String(schoolClass.grade))
      setRoom(schoolClass.room)
    } else {
      setTeacherName('')
      setTeacherShortName('')
      setNip('')
      setPhone('')
      setClassName('')
      setGrade('1')
      setRoom('')
    }
  }, [open, mode, schoolClass, teacher])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const payload = {
      className,
      grade: parseInt(grade, 10) || 1,
      room,
      teacherName,
      teacherShortName,
      nip,
      phone,
    }

    if (mode === 'edit' && schoolClass) {
      const res = updateTeacherClass(teacher?.id ?? null, schoolClass.id, payload)
      if (!res.ok) {
        setError(res.error)
        return
      }
      notify({
        message: 'Data wali kelas diperbarui',
        description: `${res.teacher.name} — Kelas ${res.schoolClass.name}.`,
        tone: 'success',
      })
      onClose()
      return
    }

    const res = addTeacherClass(payload)
    if (!res.ok) {
      setError(res.error)
      return
    }
    notify({
      message: 'Wali kelas & kelas baru ditambahkan',
      description: `${res.teacher.name} mengelola Kelas ${res.schoolClass.name}.`,
      tone: 'success',
    })
    onClose()
  }

  return (
    <NativeDialog open={open} onClose={onClose} labelledBy="teacher-form-title">
      <div className="rounded-lg border border-outline bg-surface-card p-5 text-on-surface shadow-[var(--shadow-overlay)]">
        <header className="mb-4 flex items-start justify-between gap-2">
          <div>
            <h1 id="teacher-form-title" className="text-[1rem] font-semibold">
              {mode === 'edit'
                ? teacher
                  ? `Edit Wali Kelas ${schoolClass?.name ?? ''}`
                  : `Tetapkan Wali Kelas ${schoolClass?.name ?? ''}`
                : 'Tambah Wali Kelas & Kelas'}
            </h1>
            <p className="mt-0.5 text-[0.75rem] text-on-surface-muted">
              Kelola penanggung jawab tabungan beserta identitas rombongan belajar.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form wali kelas"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-outline text-on-surface-muted hover:bg-surface-muted"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-[0.75rem] font-medium">Nama Kelas</span>
              <input
                type="text"
                placeholder="1C"
                value={className}
                onChange={(e) => {
                  setClassName(e.target.value.toUpperCase())
                  setError('')
                }}
                className="h-9 rounded-sm border border-outline bg-surface px-2.5 font-mono text-base focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[0.75rem] font-medium">Tingkat</span>
              <select
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                className="h-9 rounded-sm border border-outline bg-surface-card px-2 text-base focus:border-primary focus:outline-none sm:text-[0.8125rem]"
              >
                {[1, 2, 3, 4, 5, 6].map((g) => (
                  <option key={g} value={String(g)}>
                    Kelas {g}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[0.75rem] font-medium">Ruangan</span>
              <input
                type="text"
                placeholder="R. 105"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                className="h-9 rounded-sm border border-outline bg-surface px-2.5 text-base focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-[0.75rem] font-medium">Nama Lengkap Wali Kelas</span>
            <input
              type="text"
              placeholder="Contoh: Ibu Rina Wati"
              value={teacherName}
              onChange={(e) => {
                setTeacherName(e.target.value)
                setError('')
              }}
              className="h-9 rounded-sm border border-outline bg-surface px-2.5 text-base focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-[0.75rem] font-medium">Nama Panggilan</span>
              <input
                type="text"
                placeholder="Bu Rina"
                value={teacherShortName}
                onChange={(e) => setTeacherShortName(e.target.value)}
                className="h-9 rounded-sm border border-outline bg-surface px-2.5 text-base focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[0.75rem] font-medium">No. HP</span>
              <input
                type="tel"
                placeholder="0812-…"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="h-9 rounded-sm border border-outline bg-surface px-2.5 text-base focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-[0.75rem] font-medium">NIP (opsional)</span>
            <input
              type="text"
              placeholder="19850101 201001 2 001"
              value={nip}
              onChange={(e) => setNip(e.target.value)}
              className="h-9 rounded-sm border border-outline bg-surface px-2.5 font-mono text-base focus:border-primary focus:bg-surface-card focus:outline-none sm:text-[0.8125rem]"
            />
          </label>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-sm border border-withdrawal-border bg-withdrawal-subtle px-3 py-2 text-[0.75rem] text-on-withdrawal-subtle"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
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
              className="h-9 rounded-sm bg-primary text-[0.8125rem] font-semibold text-on-primary hover:bg-primary-hover"
            >
              {mode === 'edit' ? 'Simpan Perubahan' : 'Tambah Wali Kelas'}
            </button>
          </div>
        </form>
      </div>
    </NativeDialog>
  )
}
