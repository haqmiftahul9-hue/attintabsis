import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Search, PencilLine, Trash2, BookOpen } from 'lucide-react'
import { Pagination, DEFAULT_PAGE_SIZE } from '@/components/ui/Pagination'
import { StudentFormDialog } from '@/components/ui/StudentFormDialog'
import { DeleteStudentDialog } from '@/components/ui/DeleteStudentDialog'
import { StudentLedgerDialog } from '@/components/ui/StudentLedgerDialog'
import { useAuth } from '@/context/AuthContext'
import { useSavings } from '@/context/SavingsContext'
import { formatRupiah } from '@/lib/format'
import type { Student, TransactionType } from '@/types/savings'

interface StudentsPageProps {
  onOpenNewTx: (type: TransactionType, studentId?: string) => void
}

export function StudentsPage({ onOpenNewTx }: StudentsPageProps) {
  const { profile } = useAuth()
  const actorName = profile?.displayName ?? 'Admin Tata Usaha'
  const { state } = useSavings()
  const [searchParams] = useSearchParams()

  const [search, setSearch] = useState('')
  const [classFilter, setClassFilter] = useState(() => searchParams.get('kelas') || 'Semua')
  const [page, setPage] = useState(1)
  const [formState, setFormState] = useState<{ open: boolean; mode: 'create' | 'edit'; student: Student | null }>({
    open: false,
    mode: 'create',
    student: null,
  })
  const [deletingStudent, setDeletingStudent] = useState<Student | null>(null)
  const [ledgerStudent, setLedgerStudent] = useState<Student | null>(null)

  useEffect(() => {
    const kelas = searchParams.get('kelas')
    if (kelas) {
      setClassFilter(kelas)
      setPage(1)
    }
  }, [searchParams])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.students.filter((s) => {
      if (classFilter === 'Alumni') return !s.active
      if (!s.active) return false
      if (classFilter !== 'Semua' && s.classId !== classFilter) return false
      if (
        q &&
        !s.name.toLowerCase().includes(q) &&
        !s.nis.includes(q) &&
        !s.parentName.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [state.students, search, classFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / DEFAULT_PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const visible = filtered.slice((safePage - 1) * DEFAULT_PAGE_SIZE, safePage * DEFAULT_PAGE_SIZE)

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.125rem] font-semibold tracking-[-0.02em] text-on-surface">
            Data Siswa &amp; Kelas
          </h1>
          <p className="mt-0.5 text-[0.8125rem] text-on-surface-muted tabular-nums">
            {state.students.filter((s) => s.active).length} siswa aktif terdaftar pada {state.classes.length} kelas.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setFormState({
              open: true,
              mode: 'create',
              student: null,
            })
          }
          className="press-scale inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-sm bg-primary px-3 text-[0.8125rem] font-semibold text-on-primary hover:bg-primary-hover sm:w-auto"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tambah Siswa
        </button>
      </header>

      <section className="overflow-hidden rounded-md border border-outline bg-surface-card">
        <search className="flex flex-wrap items-center justify-between gap-3 border-b border-outline px-4 py-3">
          <div className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <label className="relative flex h-9 w-full min-w-0 items-center rounded-sm border border-outline bg-surface px-2.5 focus-within:border-primary focus-within:bg-surface-card sm:h-8 sm:w-64">
              <Search className="mr-1.5 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Cari nama, NIS, atau wali…"
                className="w-full min-w-0 border-0 bg-transparent p-0 text-base text-on-surface placeholder:text-muted focus:outline-none sm:text-[0.75rem]"
              />
            </label>
            <select
              aria-label="Filter kelas siswa"
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value)
                setPage(1)
              }}
              className="h-9 w-full min-w-0 rounded-sm border border-outline bg-surface-card px-2.5 text-base font-medium focus:border-primary focus:outline-none sm:h-8 sm:w-auto sm:text-[0.75rem]"
            >
              <option value="Semua">Semua Kelas Aktif</option>
              {state.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  Kelas {c.name}
                </option>
              ))}
              <option value="Alumni">Alumni</option>
            </select>
          </div>

          <span className="text-[0.75rem] text-on-surface-muted tabular-nums">
            Total {filtered.length} siswa
          </span>
        </search>

        <div tabIndex={0} role="region" aria-label="Daftar data siswa" className="table-scroll-region">
          {visible.length === 0 ? (
            <p className="px-6 py-12 text-center text-[0.8125rem] text-muted">
              Tidak ada siswa yang sesuai pencarian.
            </p>
          ) : (
            <table className="responsive-table responsive-table--stackable">
              <thead>
                <tr className="text-[0.75rem] font-medium text-on-surface-muted">
                  <th scope="col" className="px-3.5 py-2.5 ps-4 text-start font-medium">Nama Siswa</th>
                  <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-start font-medium">NIS</th>
                  <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-start font-medium">Kelas</th>
                  <th scope="col" className="px-3.5 py-2.5 text-start font-medium">Orang Tua / Wali</th>
                  <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-end font-medium">Saldo</th>
                  <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 pe-4 text-end font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((s) => (
                  <tr key={s.id}>
                    <td data-stack-hide-label="true" data-stack-span="full" className="min-w-[11rem] max-w-[19rem] px-3.5 py-2.5 ps-4 text-[0.8125rem] font-medium text-on-surface">
                      <button
                        type="button"
                        title={s.name}
                        onClick={() => setLedgerStudent(s)}
                        className="link-underline block w-fit max-w-full truncate text-start font-medium text-on-surface hover:underline"
                      >
                        {s.name}
                      </button>
                    </td>
                    <td data-label="NIS" className="whitespace-nowrap px-3.5 py-2.5 font-mono text-[0.75rem] text-on-surface-muted tabular-nums">
                      {s.nis}
                    </td>
                    <td data-stack-hide-label="true" data-stack-align="end" className="whitespace-nowrap px-3.5 py-2.5">
                      <span className="class-badge">{s.className}</span>
                    </td>
                    <td data-label="Wali" className="whitespace-nowrap px-3.5 py-2.5 text-[0.75rem] text-on-surface-muted">
                      <span>{s.parentName}</span>
                      {s.parentPhone && s.parentPhone !== '-' && (
                        <span className="block font-mono text-[0.75rem] text-muted tabular-nums">
                          {s.parentPhone}
                        </span>
                      )}
                    </td>
                    <td
                      data-label="Saldo"
                      data-stack-align="end"
                      className={`whitespace-nowrap px-3.5 py-2.5 text-end text-[0.8125rem] font-semibold tabular-nums ${
                        s.balance < 0 ? 'text-on-withdrawal-subtle' : 'text-on-surface'
                      }`}
                    >
                      {formatRupiah(s.balance)}
                    </td>
                    <td data-stack-hide-label="true" data-stack-span="full" className="whitespace-nowrap px-3.5 py-2.5 pe-4 text-end">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1 sm:flex-nowrap">
                        {s.active && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenNewTx('Setor', s.id)}
                              className="inline-flex h-8 items-center rounded-xs border border-transparent px-2 text-[0.75rem] font-medium text-on-deposit-subtle hover:border-deposit-border hover:bg-deposit-subtle sm:h-7"
                            >
                              Setor
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenNewTx('Tarik', s.id)}
                              className="inline-flex h-8 items-center rounded-xs border border-transparent px-2 text-[0.75rem] font-medium text-on-withdrawal-subtle hover:border-withdrawal-border hover:bg-withdrawal-subtle sm:h-7"
                            >
                              Tarik
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setLedgerStudent(s)}
                          title="Lihat riwayat tabungan"
                          aria-label={`Lihat riwayat tabungan ${s.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-xs border border-transparent text-on-surface-muted hover:border-outline hover:bg-surface-muted hover:text-on-surface sm:h-7 sm:w-7"
                        >
                          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormState({ open: true, mode: 'edit', student: s })}
                          title="Edit siswa"
                          aria-label={`Edit siswa ${s.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-xs border border-transparent text-on-surface-muted hover:border-outline hover:bg-surface-muted hover:text-on-surface sm:h-7 sm:w-7"
                        >
                          <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingStudent(s)}
                          title="Hapus siswa"
                          aria-label={`Hapus siswa ${s.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-xs border border-transparent text-on-withdrawal-subtle hover:border-withdrawal-border hover:bg-withdrawal-subtle sm:h-7 sm:w-7"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <Pagination
          currentPage={safePage}
          totalItems={filtered.length}
          pageSize={DEFAULT_PAGE_SIZE}
          onPageChange={setPage}
          itemLabel="siswa"
        />
      </section>

      <StudentFormDialog
        open={formState.open}
        mode={formState.mode}
        student={formState.student}
        defaultClassId={
          classFilter !== 'Semua' && classFilter !== 'Alumni'
            ? classFilter
            : (state.classes[0]?.id ?? '1 MADINAH')
        }
        actorName={actorName}
        actorRole="Admin TU"
        onClose={() => setFormState((prev) => ({ ...prev, open: false }))}
      />

      <DeleteStudentDialog
        student={deletingStudent}
        onClose={() => setDeletingStudent(null)}
      />

      <StudentLedgerDialog
        student={ledgerStudent}
        onClose={() => setLedgerStudent(null)}
      />
    </>
  )
}
