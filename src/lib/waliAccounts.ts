import {
  AUTH_EMAIL_DOMAIN,
  isValidUsernameFormat,
  normalizeUsername,
  supabase,
  usernameToAuthEmail,
} from '@/lib/supabase'
import type {
  CreateWaliAccountInput,
  ResetWaliPasswordInput,
  ServiceResult,
  UpdateWaliAccountInput,
  WaliAccount,
  WaliAccountBackendMode,
  WaliAccountCredentials,
  WaliAccountStatus,
} from '@/types/accounts'

export const WALI_PASSWORD_MIN_LENGTH = 8
export const WALI_PASSWORD_MAX_LENGTH = 128
export const WALI_DISPLAY_NAME_MIN_LENGTH = 2
export const WALI_DISPLAY_NAME_MAX_LENGTH = 80
export const EDGE_FUNCTION_NAME = 'manage-wali-accounts'

const DEV_ACCOUNTS_STORAGE_KEY = 'tabsis_dev_wali_accounts_v1'

/** Karakter mudah dibaca (tanpa 0/O/1/l/I) untuk password yang dikirim ke wali kelas */
const UPPER_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const LOWER_CHARS = 'abcdefghjkmnpqrstuvwxyz'
const DIGIT_CHARS = '23456789'
const ALL_CHARS = `${UPPER_CHARS}${LOWER_CHARS}${DIGIT_CHARS}`

function secureRandomIndex(max: number): number {
  const arr = new Uint32Array(1)
  const limit = Math.floor(0xffffffff / max) * max
  let value = 0
  do {
    crypto.getRandomValues(arr)
    value = arr[0]
  } while (value >= limit)
  return value % max
}

export function generateSecurePassword(length = 10): string {
  const safeLength = Math.max(WALI_PASSWORD_MIN_LENGTH, Math.min(32, length))
  const chars: string[] = [
    UPPER_CHARS[secureRandomIndex(UPPER_CHARS.length)],
    LOWER_CHARS[secureRandomIndex(LOWER_CHARS.length)],
    DIGIT_CHARS[secureRandomIndex(DIGIT_CHARS.length)],
  ]
  while (chars.length < safeLength) {
    chars.push(ALL_CHARS[secureRandomIndex(ALL_CHARS.length)])
  }
  // Fisher-Yates shuffle dengan sumber acak kriptografis
  for (let i = chars.length - 1; i > 0; i--) {
    const j = secureRandomIndex(i + 1)
    const tmp = chars[i]
    chars[i] = chars[j]
    chars[j] = tmp
  }
  return chars.join('')
}

export function suggestUsernameFromClass(className: string): string {
  return normalizeUsername(className).replace(/[^a-z0-9._-]/g, '').slice(0, 40)
}

export function validateWaliUsername(raw: string): string {
  const normalized = normalizeUsername(raw)
  if (!normalized) return 'Masukkan username login untuk akun wali kelas.'
  if (!isValidUsernameFormat(raw)) {
    return 'Gunakan huruf kecil, angka, titik, garis bawah, atau tanda hubung (3–40 karakter tanpa spasi).'
  }
  return ''
}

export function validateWaliDisplayName(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return 'Masukkan nama tampilan wali kelas.'
  if (trimmed.length < WALI_DISPLAY_NAME_MIN_LENGTH) {
    return `Nama tampilan minimal ${WALI_DISPLAY_NAME_MIN_LENGTH} karakter.`
  }
  if (trimmed.length > WALI_DISPLAY_NAME_MAX_LENGTH) {
    return `Nama tampilan maksimal ${WALI_DISPLAY_NAME_MAX_LENGTH} karakter.`
  }
  return ''
}

export function validateWaliPassword(raw: string): string {
  if (!raw) return 'Masukkan kata sandi.'
  if (raw.trim().length === 0) return 'Kata sandi tidak boleh hanya berisi spasi.'
  if (raw.length < WALI_PASSWORD_MIN_LENGTH) {
    return `Kata sandi minimal ${WALI_PASSWORD_MIN_LENGTH} karakter.`
  }
  if (raw.length > WALI_PASSWORD_MAX_LENGTH) {
    return `Kata sandi maksimal ${WALI_PASSWORD_MAX_LENGTH} karakter.`
  }
  return ''
}

export function formatCredentialShareText(credentials: WaliAccountCredentials, loginUrl: string): string {
  const heading =
    credentials.purpose === 'reset'
      ? `Reset Kata Sandi Portal Tabungan Siswa — Kelas ${credentials.classId}`
      : `Akun Portal Tabungan Siswa — Kelas ${credentials.classId}`

  return [
    `Assalamu'alaikum ${credentials.displayName},`,
    '',
    heading,
    `Tautan login: ${loginUrl}`,
    `Username: ${credentials.username}`,
    `Kata sandi: ${credentials.password}`,
    '',
    'Silakan simpan informasi ini dengan aman dan segera masuk ke portal kelas Anda.',
    'Jika lupa kata sandi di kemudian hari, hubungi Admin Tata Usaha.',
  ].join('\n')
}

export async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Lanjut ke fallback execCommand di bawah
    }
  }
  if (typeof document === 'undefined') return false
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.insetBlockStart = '0'
    textarea.style.insetInlineStart = '-9999px'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

export function normalizeClassKey(classId: string): string {
  return classId.trim().toUpperCase()
}

function sortAccounts(accounts: WaliAccount[]): WaliAccount[] {
  return [...accounts].sort((a, b) => a.classId.localeCompare(b.classId, 'id'))
}

function buildSeedDevAccounts(): WaliAccount[] {
  // Hanya metadata non-sensitif untuk pratinjau lokal; TIDAK pernah menyimpan password
  return [
    {
      userId: 'dev-wali-1madinah',
      username: '1madinah',
      email: `1madinah@${AUTH_EMAIL_DOMAIN}`,
      displayName: 'Ustadzah Yesi',
      classId: '1 MADINAH',
      status: 'active',
      bannedUntil: null,
      lastSignInAt: '2026-12-22T07:45:00+07:00',
      createdAt: '2026-07-15T08:00:00+07:00',
      updatedAt: '2026-12-22T07:45:00+07:00',
    },
    {
      userId: 'dev-wali-1arafah',
      username: '1arafah',
      email: `1arafah@${AUTH_EMAIL_DOMAIN}`,
      displayName: 'Ustadzah Diana',
      classId: '1 ARAFAH',
      status: 'active',
      bannedUntil: null,
      lastSignInAt: '2026-12-21T08:12:00+07:00',
      createdAt: '2026-07-15T08:05:00+07:00',
      updatedAt: '2026-12-21T08:12:00+07:00',
    },
    {
      userId: 'dev-wali-2shafa',
      username: '2shafa',
      email: `2shafa@${AUTH_EMAIL_DOMAIN}`,
      displayName: 'Ustadzah Elsya',
      classId: '2 SHAFA',
      status: 'disabled',
      bannedUntil: '2126-12-22T00:00:00Z',
      lastSignInAt: '2026-11-30T09:05:00+07:00',
      createdAt: '2026-07-15T08:10:00+07:00',
      updatedAt: '2026-12-01T10:00:00+07:00',
    },
  ]
}

function readDevAccounts(): WaliAccount[] {
  if (typeof window === 'undefined') return buildSeedDevAccounts()
  try {
    const raw = window.localStorage.getItem(DEV_ACCOUNTS_STORAGE_KEY)
    if (!raw) {
      const seeded = buildSeedDevAccounts()
      window.localStorage.setItem(DEV_ACCOUNTS_STORAGE_KEY, JSON.stringify(seeded))
      return seeded
    }
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return buildSeedDevAccounts()
    return parsed as WaliAccount[]
  } catch {
    return buildSeedDevAccounts()
  }
}

function writeDevAccounts(accounts: WaliAccount[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(DEV_ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts))
  } catch {
    // Ignore storage unavailability in preview mode
  }
}

interface EdgePayload {
  action: 'list' | 'create' | 'update' | 'reset_password' | 'set_status' | 'delete'
  [key: string]: unknown
}

async function parseInvokeError(err: unknown): Promise<{ message: string; code?: string }> {
  if (err && typeof err === 'object') {
    const maybeErr = err as { message?: string; context?: unknown; name?: string }

    // FunctionsHttpError exposes the Response in `context`
    if (maybeErr.context && typeof (maybeErr.context as Response).clone === 'function') {
      const res = maybeErr.context as Response
      try {
        const body = (await res.clone().json()) as { error?: string; code?: string }
        if (body?.error && typeof body.error === 'string') {
          return { message: body.error, code: body.code }
        }
      } catch {
        // Fallback by status code below
      }
      if (res.status === 404) {
        return {
          message:
            'Fungsi server "manage-wali-accounts" belum ditemukan di Supabase. Deploy Edge Function terlebih dahulu sesuai panduan di folder supabase/README.md.',
          code: 'function_not_found',
        }
      }
      if (res.status === 401) {
        return {
          message: 'Sesi login Anda tidak valid atau sudah berakhir. Silakan keluar lalu masuk kembali.',
          code: 'unauthorized',
        }
      }
      if (res.status === 403) {
        return {
          message: 'Hanya Admin Tata Usaha yang diizinkan mengelola akun wali kelas.',
          code: 'forbidden',
        }
      }
    }

    if (maybeErr.name === 'FunctionsFetchError') {
      return {
        message:
          'Edge Function "manage-wali-accounts" belum dapat dijangkau. Jika fungsi belum di-deploy di Supabase, browser akan memblokir permintaan ini (CORS/404). Deploy fungsi tersebut lalu klik Coba Muat Ulang.',
        code: 'network',
      }
    }

    if (typeof maybeErr.message === 'string' && maybeErr.message.trim()) {
      return { message: maybeErr.message }
    }
  }

  return { message: 'Terjadi kesalahan saat menghubungi server akun wali kelas.' }
}

async function invokeEdgeFunction<T>(payload: EdgePayload): Promise<ServiceResult<T>> {
  if (!supabase) {
    return {
      ok: false,
      code: 'not_configured',
      error:
        'Server Supabase belum terhubung. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY pada file .env.',
    }
  }

  try {
    const { data, error } = await supabase.functions.invoke<T & { error?: string; code?: string }>(
      EDGE_FUNCTION_NAME,
      { body: payload },
    )

    if (error) {
      const parsed = await parseInvokeError(error)
      return { ok: false, error: parsed.message, code: parsed.code }
    }

    if (!data) {
      return { ok: false, error: 'Server tidak mengembalikan data.' }
    }

    if (typeof (data as { error?: unknown }).error === 'string') {
      return {
        ok: false,
        error: (data as { error: string }).error,
        code: typeof (data as { code?: unknown }).code === 'string' ? (data as { code: string }).code : undefined,
      }
    }

    return { ok: true, data }
  } catch (err) {
    const parsed = await parseInvokeError(err)
    return { ok: false, error: parsed.message, code: parsed.code }
  }
}

export async function fetchWaliAccounts(
  mode: WaliAccountBackendMode,
): Promise<ServiceResult<WaliAccount[]>> {
  if (mode === 'dev_preview') {
    return { ok: true, data: sortAccounts(readDevAccounts()) }
  }

  const res = await invokeEdgeFunction<{ accounts: WaliAccount[] }>({ action: 'list' })
  if (!res.ok) return res
  return { ok: true, data: sortAccounts(Array.isArray(res.data.accounts) ? res.data.accounts : []) }
}

export async function createWaliAccount(
  input: CreateWaliAccountInput,
  mode: WaliAccountBackendMode,
): Promise<ServiceResult<{ account: WaliAccount; credentials: WaliAccountCredentials }>> {
  const classId = input.classId.trim()
  const username = normalizeUsername(input.username)
  const displayName = input.displayName.trim()
  const password = input.password

  if (!classId) return { ok: false, error: 'Pilih kelas untuk akun wali kelas.' }
  const userErr = validateWaliUsername(username)
  if (userErr) return { ok: false, error: userErr }
  const nameErr = validateWaliDisplayName(displayName)
  if (nameErr) return { ok: false, error: nameErr }
  const passErr = validateWaliPassword(password)
  if (passErr) return { ok: false, error: passErr }

  if (mode === 'dev_preview') {
    const current = readDevAccounts()
    if (current.some((a) => normalizeClassKey(a.classId) === normalizeClassKey(classId))) {
      return {
        ok: false,
        code: 'class_taken',
        error: `Kelas ${classId} sudah memiliki akun wali kelas (1 kelas hanya 1 akun).`,
      }
    }
    if (current.some((a) => normalizeUsername(a.username) === username)) {
      return {
        ok: false,
        code: 'username_taken',
        error: `Username "${username}" sudah digunakan. Pilih username lain.`,
      }
    }
    const now = new Date().toISOString()
    const account: WaliAccount = {
      userId: `dev-wali-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      username,
      email: usernameToAuthEmail(username),
      displayName,
      classId,
      status: 'active',
      bannedUntil: null,
      lastSignInAt: null,
      createdAt: now,
      updatedAt: now,
    }
    writeDevAccounts(sortAccounts([...current, account]))
    return {
      ok: true,
      data: {
        account,
        credentials: {
          username: account.username,
          displayName: account.displayName,
          classId: account.classId,
          email: account.email,
          password,
          purpose: 'create',
        },
      },
    }
  }

  const res = await invokeEdgeFunction<{ account: WaliAccount }>({
    action: 'create',
    classId,
    username,
    displayName,
    password,
  })
  if (!res.ok) return res
  const account = res.data.account
  return {
    ok: true,
    data: {
      account,
      credentials: {
        username: account.username,
        displayName: account.displayName,
        classId: account.classId,
        email: account.email,
        password,
        purpose: 'create',
      },
    },
  }
}

export async function updateWaliAccount(
  input: UpdateWaliAccountInput,
  mode: WaliAccountBackendMode,
): Promise<ServiceResult<WaliAccount>> {
  const classId = input.classId.trim()
  const username = normalizeUsername(input.username)
  const displayName = input.displayName.trim()

  if (!input.userId) return { ok: false, error: 'ID akun tidak valid.' }
  if (!classId) return { ok: false, error: 'Pilih kelas untuk akun wali kelas.' }
  const userErr = validateWaliUsername(username)
  if (userErr) return { ok: false, error: userErr }
  const nameErr = validateWaliDisplayName(displayName)
  if (nameErr) return { ok: false, error: nameErr }

  if (mode === 'dev_preview') {
    const current = readDevAccounts()
    const idx = current.findIndex((a) => a.userId === input.userId)
    if (idx === -1) return { ok: false, error: 'Akun wali kelas tidak ditemukan.' }
    if (
      current.some(
        (a) => a.userId !== input.userId && normalizeClassKey(a.classId) === normalizeClassKey(classId),
      )
    ) {
      return {
        ok: false,
        code: 'class_taken',
        error: `Kelas ${classId} sudah memiliki akun wali kelas lain (1 kelas hanya 1 akun).`,
      }
    }
    if (current.some((a) => a.userId !== input.userId && normalizeUsername(a.username) === username)) {
      return {
        ok: false,
        code: 'username_taken',
        error: `Username "${username}" sudah digunakan. Pilih username lain.`,
      }
    }
    const updated: WaliAccount = {
      ...current[idx],
      classId,
      username,
      email: usernameToAuthEmail(username),
      displayName,
      updatedAt: new Date().toISOString(),
    }
    const next = [...current]
    next[idx] = updated
    writeDevAccounts(sortAccounts(next))
    return { ok: true, data: updated }
  }

  const res = await invokeEdgeFunction<{ account: WaliAccount }>({
    action: 'update',
    userId: input.userId,
    classId,
    username,
    displayName,
  })
  if (!res.ok) return res
  return { ok: true, data: res.data.account }
}

export async function resetWaliPassword(
  input: ResetWaliPasswordInput,
  mode: WaliAccountBackendMode,
): Promise<ServiceResult<{ account: WaliAccount; credentials: WaliAccountCredentials }>> {
  if (!input.userId) return { ok: false, error: 'ID akun tidak valid.' }
  const passErr = validateWaliPassword(input.newPassword)
  if (passErr) return { ok: false, error: passErr }

  if (mode === 'dev_preview') {
    const current = readDevAccounts()
    const idx = current.findIndex((a) => a.userId === input.userId)
    if (idx === -1) return { ok: false, error: 'Akun wali kelas tidak ditemukan.' }
    const updated: WaliAccount = {
      ...current[idx],
      updatedAt: new Date().toISOString(),
    }
    const next = [...current]
    next[idx] = updated
    writeDevAccounts(sortAccounts(next))
    return {
      ok: true,
      data: {
        account: updated,
        credentials: {
          username: updated.username,
          displayName: updated.displayName,
          classId: updated.classId,
          email: updated.email,
          password: input.newPassword,
          purpose: 'reset',
        },
      },
    }
  }

  const res = await invokeEdgeFunction<{ account: WaliAccount }>({
    action: 'reset_password',
    userId: input.userId,
    newPassword: input.newPassword,
  })
  if (!res.ok) return res
  const account = res.data.account
  return {
    ok: true,
    data: {
      account,
      credentials: {
        username: account.username,
        displayName: account.displayName,
        classId: account.classId,
        email: account.email,
        password: input.newPassword,
        purpose: 'reset',
      },
    },
  }
}

export async function setWaliAccountStatus(
  userId: string,
  status: WaliAccountStatus,
  mode: WaliAccountBackendMode,
): Promise<ServiceResult<WaliAccount>> {
  if (!userId) return { ok: false, error: 'ID akun tidak valid.' }

  if (mode === 'dev_preview') {
    const current = readDevAccounts()
    const idx = current.findIndex((a) => a.userId === userId)
    if (idx === -1) return { ok: false, error: 'Akun wali kelas tidak ditemukan.' }
    const updated: WaliAccount = {
      ...current[idx],
      status,
      bannedUntil: status === 'disabled' ? '2126-12-22T00:00:00Z' : null,
      updatedAt: new Date().toISOString(),
    }
    const next = [...current]
    next[idx] = updated
    writeDevAccounts(sortAccounts(next))
    return { ok: true, data: updated }
  }

  const res = await invokeEdgeFunction<{ account: WaliAccount }>({
    action: 'set_status',
    userId,
    status,
  })
  if (!res.ok) return res
  return { ok: true, data: res.data.account }
}

export async function deleteWaliAccount(
  userId: string,
  mode: WaliAccountBackendMode,
): Promise<ServiceResult<{ deletedUserId: string }>> {
  if (!userId) return { ok: false, error: 'ID akun tidak valid.' }

  if (mode === 'dev_preview') {
    const current = readDevAccounts()
    if (!current.some((a) => a.userId === userId)) {
      return { ok: false, error: 'Akun wali kelas tidak ditemukan.' }
    }
    writeDevAccounts(sortAccounts(current.filter((a) => a.userId !== userId)))
    return { ok: true, data: { deletedUserId: userId } }
  }

  const res = await invokeEdgeFunction<{ deletedUserId: string }>({
    action: 'delete',
    userId,
  })
  if (!res.ok) return res
  return { ok: true, data: res.data }
}
