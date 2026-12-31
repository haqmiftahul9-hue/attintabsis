import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Users, Plus, Search, PencilLine, Trash2, AlertTriangle, UserRound, KeyRound, X } from 'lucide-react'
import { Pagination, DEFAULT_PAGE_SIZE } from '@/components/ui/Pagination'
import { TeacherFormDialog } from '@/components/ui/TeacherFormDialog'
import { NativeDialog } from '@/components/ui/NativeDialog'
import { useSavings } from '@/context/SavingsContext'
import { useToast } from '@/context/ToastContext'
import { formatRupiah, getInitials } from '@/lib/format'
import type { SchoolClass, Teacher } from '@/types/savings'

export function TeachersPage() {
  const { state, deleteTeacher, deleteEmptyClass } = useSavings()
  const { notify } = useToast()

  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [formState, setFormState] = useState<{
    open: boolean
    mode: 'create' | 'edit'
    schoolClass: SchoolClass | null
    teacher: Teacher | null
  }>({ open: false, mode: 'create', schoolClass: null, teacher: null })
  const [confirmDelete, setConfirmDelete] = useState<{
    schoolClass: SchoolClass
    teacher: Teacher | null
    studentCount: number
  } | null>(null)

  const classCards = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.classes
      .map((cls) => {
        const teacher = state.teachers.find((t) => t.id === cls.teacherId) ?? null
        const students = state.students.filter((s) => s.active && s.classId === cls.id)
        const savedToday = students.filter((s) => s.savedToday).length
        const balance = students.reduce((sum, s) => sum + s.balance, 0)
        const pending = state.transactions
          .filter((tx) => tx.classId === cls.id && tx.status === 'Menunggu')
          .reduce((sum, tx) => sum + tx.amount, 0)
        return {
          cls,
          teacher,
          students,
          savedToday,
          balance,
          pending,
        }
      })
      .filter(({ cls }) => {
        if (!q) return true
        return (
          cls.name.toLowerCase().includes(q) ||
          cls.room.toLowerCase().includes(q) ||
          cls.teacherName.toLowerCase().includes(q)
        )
      })
  }, [state.classes, state.teachers, state.students, state.transactions, search])

  const totalPages = Math.max(1, Math.ceil(classCards.length / DEFAULT_PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const visibleCards = classCards.slice(
    (safePage - 1) * DEFAULT_PAGE_SIZE,
    safePage * DEFAULT_PAGE_SIZE,
  )

  const handleConfirmDeleteTeacher = async () => {
    if (!confirmDelete?.teacher) return
    const res = await deleteTeacher(confirmDelete.teacher.id)
    if (!res.ok) {
      notify({ message: res.error, tone: 'error' })
      return
    }
    notify({
      message: 'Wali kelas dihapus',
      description: `${confirmDelete.teacher.name} dilepas dari Kelas ${confirmDelete.schoolClass.name}.`,
      tone: 'info',
    })
    setConfirmDelete(null)
  }

  const handleConfirmDeleteEmptyClass = async () => {
    if (!confirmDelete) return
    const res = await deleteEmptyClass(confirmDelete.schoolClass.id)
    if (!res.ok) {
      notify({ message: res.error, tone: 'error' })
      return
    }
    notify({
      message: `Kelas ${confirmDelete.schoolClass.name} dihapus`,
      tone: 'info',
    })
    setConfirmDelete(null)
  }

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[1.5rem] font-bold tracking-tight text-slate-900">
            Wali Kelas
          </h1>
          <p className="mt-0.5 text-[0.875rem] text-slate-500 tabular-nums">
            {state.teachers.length} wali kelas aktif mengelola {state.classes.length} rombongan belajar.
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Link
            to="/akun-wali-kelas"
            className="press-scale inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-sm border border-outline bg-surface-card px-3 text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted sm:flex-none"
          >
            <KeyRound className="h-4 w-4 text-on-surface-muted" aria-hidden="true" />
            <span>Akun Login Wali</span>
          </Link>
          <button
            type="button"
            onClick={() =>
              setFormState({ open: true, mode: 'create', schoolClass: null, teacher: null })
            }
            className="press-scale inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-sm bg-primary px-3 text-[0.8125rem] font-semibold text-on-primary hover:bg-primary-hover sm:flex-none"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah Wali Kelas
          </button>
        </div>
      </header>

      <section className="card-shadow overflow-hidden rounded-[32px] border border-slate-100 bg-white">
        <search className="flex flex-wrap items-center justify-between gap-3 border-b border-outline px-4 py-3">
          <label className="relative flex h-9 w-full min-w-0 items-center rounded-sm border border-outline bg-surface px-2.5 focus-within:border-primary focus-within:bg-surface-card sm:h-8 sm:w-64">
            <Search className="mr-1.5 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Cari nama wali atau kelas…"
              className="w-full min-w-0 border-0 bg-transparent p-0 text-base text-on-surface placeholder:text-muted focus:outline-none sm:text-[0.75rem]"
            />
          </label>
          <span className="text-[0.75rem] text-on-surface-muted tabular-nums">
            Total {classCards.length} kelas
          </span>
        </search>

        {visibleCards.length === 0 ? (
          <p className="px-6 py-12 text-center text-[0.8125rem] text-muted">
            Tidak ada wali kelas atau kelas yang sesuai pencarian.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
            {visibleCards.map(({ cls, teacher, students, savedToday, balance, pending }) => (
              <article
                key={cls.id}
                className="flex h-full flex-col justify-between gap-4 rounded-[24px] border border-slate-100 bg-[#F9F9FB]/60 p-5 transition-colors hover:border-slate-200 hover:bg-white"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-outline bg-surface-muted text-[0.75rem] font-semibold text-on-surface">
                    {teacher ? (
                      getInitials(teacher.name)
                    ) : (
                      <UserRound className="h-4 w-4 text-muted" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h2
                        className={`min-w-0 truncate text-[0.875rem] font-semibold leading-[1.3] ${
                          teacher ? 'text-on-surface' : 'text-on-audit-subtle'
                        }`}
                      >
                        {teacher ? teacher.name : 'Belum ditugaskan'}
                      </h2>
                      <span className="class-badge font-semibold text-on-surface">
                        {cls.name}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[0.75rem] text-on-surface-muted tabular-nums">
                      {teacher
                        ? [
                            teacher.phone && teacher.phone !== '-' ? teacher.phone : 'Kontak belum diisi',
                            cls.room && cls.room !== '-' ? cls.room : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        : cls.room && cls.room !== '-'
                          ? `Ruang ${cls.room} · Tetapkan wali`
                          : 'Tetapkan wali kelas'}
                    </p>
                  </div>
                </div>

                <dl className="grid grid-cols-1 gap-3 border-y border-outline py-3 text-[0.75rem] min-[340px]:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="text-muted">Saldo Kelas</dt>
                    <dd className="mt-0.5 break-words font-semibold text-on-surface tabular-nums">
                      {formatRupiah(balance)}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted">Menabung Hari Ini</dt>
                    <dd className="mt-0.5 break-words font-semibold text-on-surface tabular-nums">
                      {savedToday} / {students.length} siswa
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {pending > 0 ? (
                    <span className="rounded-xs bg-audit-subtle px-2 py-0.5 text-[0.75rem] font-medium text-on-audit-subtle tabular-nums">
                      Belum setor: {formatRupiah(pending)}
                    </span>
                  ) : (
                    <span className="text-[0.75rem] text-on-deposit-subtle">Kas tersinkron</span>
                  )}
                  <div className="flex flex-wrap items-center gap-1">
                    <Link
                      to={`/akun-wali-kelas?kelas=${encodeURIComponent(cls.id)}`}
                      aria-label={`Kelola akun login ${cls.name}`}
                      className="press-scale inline-flex items-center gap-1 rounded-sm border border-outline bg-surface-card px-2 py-1 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
                    >
                      <KeyRound className="h-3 w-3" aria-hidden="true" />
                      <span>Akun</span>
                    </Link>
                    <Link
                      to={`/siswa?kelas=${encodeURIComponent(cls.id)}`}
                      className="press-scale inline-flex items-center gap-1 rounded-sm border border-outline bg-surface-card px-2 py-1 text-[0.75rem] font-medium text-on-surface hover:bg-surface-muted"
                    >
                      <Users className="h-3 w-3" aria-hidden="true" />
                      <span>Siswa</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        setFormState({ open: true, mode: 'edit', schoolClass: cls, teacher })
                      }
                      aria-label={`Edit wali kelas ${cls.name}`}
                      className="inline-flex items-center gap-1 rounded-sm border border-outline bg-surface-card px-2 py-1 text-[0.75rem] font-medium text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
                    >
                      <PencilLine className="h-3 w-3" aria-hidden="true" />
                      <span>{teacher ? 'Edit' : 'Atur'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDelete({
                          schoolClass: cls,
                          teacher,
                          studentCount: students.length,
                        })
                      }
                      aria-label={`Hapus ${teacher ? teacher.name : `kelas ${cls.name}`}`}
                      className="inline-flex items-center justify-center rounded-sm border border-outline bg-surface-card p-1 text-on-withdrawal-subtle hover:bg-withdrawal-subtle"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        <Pagination
          currentPage={safePage}
          totalItems={classCards.length}
          pageSize={DEFAULT_PAGE_SIZE}
          onPageChange={setPage}
          itemLabel="kelas"
        />
      </section>

      <TeacherFormDialog
        open={formState.open}
        mode={formState.mode}
        schoolClass={formState.schoolClass}
        teacher={formState.teacher}
        onClose={() => setFormState((prev) => ({ ...prev, open: false }))}
      />

      <NativeDialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        labelledBy="delete-teacher-title"
      >
        {confirmDelete && (
          <div className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-lg border border-outline bg-surface-card p-4 text-on-surface shadow-[var(--shadow-overlay)] sm:p-5">
            <header className="mb-3 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-on-withdrawal-subtle" aria-hidden="true" />
                <div>
                  <h1 id="delete-teacher-title" className="text-[1rem] font-semibold">
                    {confirmDelete.teacher
                      ? `Hapus Wali Kelas ${confirmDelete.schoolClass.name}?`
                      : `Hapus Kelas ${confirmDelete.schoolClass.name}?`}
                  </h1>
                  <p className="mt-0.5 text-[0.75rem] text-on-surface-muted">
                    {confirmDelete.teacher
                      ? confirmDelete.teacher.name
                      : `Ruang ${confirmDelete.schoolClass.room}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                aria-label="Tutup dialog hapus"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-outline text-on-surface-muted hover:bg-surface-muted"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            <p className="rounded-sm border border-outline bg-surface p-3 text-[0.75rem] text-on-surface-muted">
              {confirmDelete.teacher ? (
                <>
                  Data wali kelas akan dihapus. Kelas <strong>{confirmDelete.schoolClass.name}</strong> dan{' '}
                  <strong className="tabular-nums">{confirmDelete.studentCount} siswa aktif</strong> tetap aman
                  dengan status wali <em>Belum ditugaskan</em>.
                </>
              ) : confirmDelete.studentCount > 0 ? (
                <>
                  Kelas <strong>{confirmDelete.schoolClass.name}</strong> masih memiliki{' '}
                  <strong className="tabular-nums">{confirmDelete.studentCount} siswa aktif</strong> sehingga
                  belum dapat dihapus. Pindahkan siswa terlebih dahulu atau tetapkan wali baru.
                </>
              ) : (
                <>
                  Kelas <strong>{confirmDelete.schoolClass.name}</strong> tidak memiliki siswa aktif dan aman untuk
                  dihapus permanen.
                </>
              )}
            </p>

            <div className="mt-4 flex flex-col gap-2">
              {confirmDelete.teacher && confirmDelete.studentCount === 0 && (
                <button
                  type="button"
                  onClick={handleConfirmDeleteEmptyClass}
                  className="h-9 w-full rounded-sm border border-withdrawal-border bg-withdrawal-subtle text-[0.8125rem] font-medium text-on-withdrawal-subtle hover:bg-withdrawal-subtle/80"
                >
                  Hapus Wali &amp; Kelas Kosong
                </button>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(null)}
                  className="h-9 rounded-sm border border-outline bg-surface-card text-[0.8125rem] font-medium text-on-surface hover:bg-surface-muted"
                >
                  Batal
                </button>
                {confirmDelete.teacher ? (
                  <button
                    type="button"
                    onClick={handleConfirmDeleteTeacher}
                    className="h-9 rounded-sm bg-withdrawal text-[0.8125rem] font-semibold text-on-primary hover:bg-on-withdrawal-subtle"
                  >
                    Hapus Wali Kelas
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={confirmDelete.studentCount > 0}
                    onClick={handleConfirmDeleteEmptyClass}
                    className="h-9 rounded-sm bg-withdrawal text-[0.8125rem] font-semibold text-on-primary disabled:cursor-not-allowed disabled:opacity-45 hover:bg-on-withdrawal-subtle"
                  >
                    Hapus Kelas
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </NativeDialog>
    </>
  )
}
