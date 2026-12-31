import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2'

const DEFAULT_EMAIL_DOMAIN = 'auth.attintabsis.id'
const USERNAME_PATTERN = /^[a-z0-9._-]{3,40}$/
const PASSWORD_MIN_LENGTH = 8
const PASSWORD_MAX_LENGTH = 128
const DISPLAY_NAME_MIN_LENGTH = 2
const DISPLAY_NAME_MAX_LENGTH = 80
const BAN_DURATION_DISABLED = '876000h' // ~100 tahun

interface WaliAccountDto {
  userId: string
  username: string
  email: string
  displayName: string
  classId: string
  status: 'active' | 'disabled'
  bannedUntil: string | null
  lastSignInAt: string | null
  createdAt: string
  updatedAt: string
}

function getEmailDomain(): string {
  const raw = Deno.env.get('AUTH_EMAIL_DOMAIN')?.trim() ?? ''
  return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(raw) ? raw.toLowerCase() : DEFAULT_EMAIL_DOMAIN
}

function resolveCorsHeaders(req: Request): Record<string, string> {
  const configured = Deno.env.get('ALLOWED_ORIGINS')?.trim() ?? ''
  const requestOrigin = req.headers.get('Origin') ?? ''

  let allowOrigin = '*'
  if (configured) {
    const allowedList = configured
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
    if (requestOrigin && allowedList.includes(requestOrigin)) {
      allowOrigin = requestOrigin
    } else if (allowedList.length > 0) {
      allowOrigin = allowedList[0]
    }
  }

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  }
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, '')
}

function normalizeClassKey(classId: string): string {
  return classId.trim().toUpperCase()
}

function isUserBanned(user: User): boolean {
  const bannedUntil = (user as User & { banned_until?: string | null }).banned_until
  if (!bannedUntil) return false
  const ts = Date.parse(bannedUntil)
  return Number.isFinite(ts) && ts > Date.now()
}

function mapUserToDto(user: User): WaliAccountDto {
  const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>
  const email = user.email ?? ''
  const emailLocal = email.split('@')[0] ?? ''
  const username =
    typeof appMeta.username === 'string' && appMeta.username.trim()
      ? normalizeUsername(appMeta.username)
      : normalizeUsername(emailLocal)
  const classId = typeof appMeta.class_id === 'string' ? appMeta.class_id.trim() : ''
  const displayName =
    typeof appMeta.display_name === 'string' && appMeta.display_name.trim()
      ? appMeta.display_name.trim()
      : classId
        ? `Wali Kelas ${classId}`
        : 'Wali Kelas'
  const bannedUntilRaw = (user as User & { banned_until?: string | null }).banned_until ?? null
  const disabled = isUserBanned(user)

  return {
    userId: user.id,
    username,
    email,
    displayName,
    classId,
    status: disabled ? 'disabled' : 'active',
    bannedUntil: disabled ? bannedUntilRaw : null,
    lastSignInAt: user.last_sign_in_at ?? null,
    createdAt: user.created_at,
    updatedAt: user.updated_at ?? user.created_at,
  }
}

function validatePassword(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw) return 'Masukkan kata sandi.'
  if (raw.trim().length === 0) return 'Kata sandi tidak boleh hanya berisi spasi.'
  if (raw.length < PASSWORD_MIN_LENGTH) {
    return `Kata sandi minimal ${PASSWORD_MIN_LENGTH} karakter.`
  }
  if (raw.length > PASSWORD_MAX_LENGTH) {
    return `Kata sandi maksimal ${PASSWORD_MAX_LENGTH} karakter.`
  }
  return null
}

function validateDisplayName(raw: unknown): string | null {
  if (typeof raw !== 'string') return 'Masukkan nama tampilan wali kelas.'
  const trimmed = raw.trim()
  if (!trimmed) return 'Masukkan nama tampilan wali kelas.'
  if (trimmed.length < DISPLAY_NAME_MIN_LENGTH) {
    return `Nama tampilan minimal ${DISPLAY_NAME_MIN_LENGTH} karakter.`
  }
  if (trimmed.length > DISPLAY_NAME_MAX_LENGTH) {
    return `Nama tampilan maksimal ${DISPLAY_NAME_MAX_LENGTH} karakter.`
  }
  return null
}

function validateUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return 'Masukkan username login untuk akun wali kelas.'
  const normalized = normalizeUsername(raw)
  if (!normalized) return 'Masukkan username login untuk akun wali kelas.'
  if (!USERNAME_PATTERN.test(normalized)) {
    return 'Gunakan huruf kecil, angka, titik, garis bawah, atau tanda hubung (3–40 karakter tanpa spasi).'
  }
  return null
}

function validateClassId(raw: unknown): string | null {
  if (typeof raw !== 'string') return 'Pilih kelas untuk akun wali kelas.'
  const trimmed = raw.trim()
  if (!trimmed) return 'Pilih kelas untuk akun wali kelas.'
  if (trimmed.length > 60) return 'Nama kelas terlalu panjang.'
  return null
}

async function listAllUsers(supabaseAdmin: SupabaseClient): Promise<User[]> {
  const all: User[] = []
  let page = 1
  const perPage = 1000

  while (true) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage })
    if (error) {
      throw new Error(`Gagal memuat daftar akun: ${error.message}`)
    }
    const batch = data?.users ?? []
    all.push(...batch)
    if (batch.length < perPage) break
    page += 1
  }

  return all
}

async function getTargetWaliUser(
  supabaseAdmin: SupabaseClient,
  callerId: string,
  targetUserId: unknown,
  corsHeaders: Record<string, string>,
): Promise<{ user: User; errorResponse?: undefined } | { user?: undefined; errorResponse: Response }> {
  if (typeof targetUserId !== 'string' || !targetUserId.trim()) {
    return { errorResponse: jsonResponse({ error: 'ID akun tidak valid.', code: 'invalid_user_id' }, 400, corsHeaders) }
  }
  const cleanId = targetUserId.trim()
  if (cleanId === callerId) {
    return {
      errorResponse: jsonResponse(
        { error: 'Tindakan ini tidak dapat diterapkan pada akun Admin Anda sendiri.', code: 'self_forbidden' },
        403,
        corsHeaders,
      ),
    }
  }

  const { data, error } = await supabaseAdmin.auth.admin.getUserById(cleanId)
  if (error || !data?.user) {
    return {
      errorResponse: jsonResponse(
        { error: 'Akun wali kelas tidak ditemukan.', code: 'not_found' },
        404,
        corsHeaders,
      ),
    }
  }

  const appMeta = (data.user.app_metadata ?? {}) as Record<string, unknown>
  if (appMeta.role !== 'wali_kelas') {
    return {
      errorResponse: jsonResponse(
        { error: 'Hanya akun dengan peran wali kelas yang dapat dikelola dari menu ini.', code: 'not_wali_account' },
        403,
        corsHeaders,
      ),
    }
  }

  return { user: data.user }
}

Deno.serve(async (req: Request) => {
  const corsHeaders = resolveCorsHeaders(req)

  // Handle CORS preflight lebih dulu sebelum membaca body request
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Metode HTTP tidak diizinkan.' }, 405, corsHeaders)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() ?? ''
  const supabaseAnonKey =
    Deno.env.get('SUPABASE_ANON_KEY')?.trim() ||
    Deno.env.get('SUPABASE_PUBLISHABLE_KEY')?.trim() ||
    ''
  const supabaseServiceKey =
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ||
    Deno.env.get('SUPABASE_SECRET_KEY')?.trim() ||
    ''

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
    return jsonResponse(
      { error: 'Konfigurasi server Supabase pada Edge Function belum lengkap.', code: 'server_misconfigured' },
      500,
      corsHeaders,
    )
  }

  const authHeader = req.headers.get('Authorization') ?? ''
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse(
      { error: 'Autentikasi diperlukan. Silakan masuk terlebih dahulu.', code: 'unauthorized' },
      401,
      corsHeaders,
    )
  }
  const accessToken = authHeader.replace(/^Bearer\s+/i, '').trim()
  if (!accessToken) {
    return jsonResponse(
      { error: 'Token sesi tidak valid. Silakan masuk kembali.', code: 'unauthorized' },
      401,
      corsHeaders,
    )
  }

  try {
    // 1. Verifikasi JWT pemanggil menggunakan client terbatas user (bukan service_role)
    const supabaseCaller = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const {
      data: { user: caller },
      error: callerError,
    } = await supabaseCaller.auth.getUser(accessToken)

    if (callerError || !caller) {
      return jsonResponse(
        { error: 'Sesi login tidak valid atau telah berakhir. Silakan masuk kembali.', code: 'unauthorized' },
        401,
        corsHeaders,
      )
    }

    if (isUserBanned(caller)) {
      return jsonResponse(
        { error: 'Akun Anda sedang dinonaktifkan.', code: 'forbidden' },
        403,
        corsHeaders,
      )
    }

    // 2. Otorisasi ketat hanya dari app_metadata (tidak dapat diubah pengguna)
    const callerMeta = (caller.app_metadata ?? {}) as Record<string, unknown>
    if (callerMeta.role !== 'admin_tu') {
      return jsonResponse(
        { error: 'Hanya Admin Tata Usaha yang berhak mengelola akun wali kelas.', code: 'forbidden' },
        403,
        corsHeaders,
      )
    }

    let body: Record<string, unknown>
    try {
      body = (await req.json()) as Record<string, unknown>
    } catch {
      return jsonResponse({ error: 'Format payload JSON tidak valid.', code: 'invalid_json' }, 400, corsHeaders)
    }

    const action = typeof body.action === 'string' ? body.action : ''
    const emailDomain = getEmailDomain()

    // 3. Admin client hanya di sisi server (service_role)
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    if (action === 'list') {
      const users = await listAllUsers(supabaseAdmin)
      const accounts = users
        .filter((u) => ((u.app_metadata ?? {}) as Record<string, unknown>).role === 'wali_kelas')
        .map(mapUserToDto)
        .sort((a, b) => a.classId.localeCompare(b.classId, 'id'))

      return jsonResponse({ accounts }, 200, corsHeaders)
    }

    if (action === 'create') {
      const classErr = validateClassId(body.classId)
      if (classErr) return jsonResponse({ error: classErr, code: 'validation_error' }, 400, corsHeaders)
      const userErr = validateUsername(body.username)
      if (userErr) return jsonResponse({ error: userErr, code: 'validation_error' }, 400, corsHeaders)
      const nameErr = validateDisplayName(body.displayName)
      if (nameErr) return jsonResponse({ error: nameErr, code: 'validation_error' }, 400, corsHeaders)
      const passErr = validatePassword(body.password)
      if (passErr) return jsonResponse({ error: passErr, code: 'validation_error' }, 400, corsHeaders)

      const classId = (body.classId as string).trim()
      const username = normalizeUsername(body.username as string)
      const displayName = (body.displayName as string).trim()
      const password = body.password as string
      const email = `${username}@${emailDomain}`

      // Pastikan aturan 1 kelas = 1 akun & username/email unik di seluruh user Auth
      const existingUsers = await listAllUsers(supabaseAdmin)
      const classTaken = existingUsers.some((u) => {
        const meta = (u.app_metadata ?? {}) as Record<string, unknown>
        return (
          meta.role === 'wali_kelas' &&
          typeof meta.class_id === 'string' &&
          normalizeClassKey(meta.class_id) === normalizeClassKey(classId)
        )
      })
      if (classTaken) {
        return jsonResponse(
          { error: `Kelas ${classId} sudah memiliki akun wali kelas (1 kelas hanya 1 akun).`, code: 'class_taken' },
          409,
          corsHeaders,
        )
      }

      const usernameTaken = existingUsers.some((u) => {
        const meta = (u.app_metadata ?? {}) as Record<string, unknown>
        const existingEmail = (u.email ?? '').toLowerCase()
        const existingUsername =
          typeof meta.username === 'string' ? normalizeUsername(meta.username) : ''
        return existingEmail === email || existingUsername === username
      })
      if (usernameTaken) {
        return jsonResponse(
          { error: `Username "${username}" sudah digunakan oleh akun lain.`, code: 'username_taken' },
          409,
          corsHeaders,
        )
      }

      const { data, error } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: {
          role: 'wali_kelas',
          username,
          display_name: displayName,
          class_id: classId,
        },
      })

      if (error || !data?.user) {
        return jsonResponse(
          { error: `Gagal membuat akun wali kelas: ${error?.message ?? 'Kesalahan tidak diketahui.'}`, code: 'create_failed' },
          400,
          corsHeaders,
        )
      }

      return jsonResponse({ account: mapUserToDto(data.user) }, 201, corsHeaders)
    }

    if (action === 'update') {
      const targetResult = await getTargetWaliUser(supabaseAdmin, caller.id, body.userId, corsHeaders)
      if (targetResult.errorResponse) return targetResult.errorResponse
      const targetUser = targetResult.user

      const classErr = validateClassId(body.classId)
      if (classErr) return jsonResponse({ error: classErr, code: 'validation_error' }, 400, corsHeaders)
      const userErr = validateUsername(body.username)
      if (userErr) return jsonResponse({ error: userErr, code: 'validation_error' }, 400, corsHeaders)
      const nameErr = validateDisplayName(body.displayName)
      if (nameErr) return jsonResponse({ error: nameErr, code: 'validation_error' }, 400, corsHeaders)

      const classId = (body.classId as string).trim()
      const username = normalizeUsername(body.username as string)
      const displayName = (body.displayName as string).trim()
      const email = `${username}@${emailDomain}`

      const existingUsers = await listAllUsers(supabaseAdmin)
      const classTaken = existingUsers.some((u) => {
        if (u.id === targetUser.id) return false
        const meta = (u.app_metadata ?? {}) as Record<string, unknown>
        return (
          meta.role === 'wali_kelas' &&
          typeof meta.class_id === 'string' &&
          normalizeClassKey(meta.class_id) === normalizeClassKey(classId)
        )
      })
      if (classTaken) {
        return jsonResponse(
          { error: `Kelas ${classId} sudah memiliki akun wali kelas lain (1 kelas hanya 1 akun).`, code: 'class_taken' },
          409,
          corsHeaders,
        )
      }

      const usernameTaken = existingUsers.some((u) => {
        if (u.id === targetUser.id) return false
        const meta = (u.app_metadata ?? {}) as Record<string, unknown>
        const existingEmail = (u.email ?? '').toLowerCase()
        const existingUsername =
          typeof meta.username === 'string' ? normalizeUsername(meta.username) : ''
        return existingEmail === email || existingUsername === username
      })
      if (usernameTaken) {
        return jsonResponse(
          { error: `Username "${username}" sudah digunakan oleh akun lain.`, code: 'username_taken' },
          409,
          corsHeaders,
        )
      }

      const prevMeta = (targetUser.app_metadata ?? {}) as Record<string, unknown>
      const payload: {
        email?: string
        email_confirm?: boolean
        app_metadata: Record<string, unknown>
      } = {
        app_metadata: {
          ...prevMeta,
          role: 'wali_kelas',
          username,
          display_name: displayName,
          class_id: classId,
        },
      }
      if ((targetUser.email ?? '').toLowerCase() !== email) {
        payload.email = email
        payload.email_confirm = true
      }

      const { data, error } = await supabaseAdmin.auth.admin.updateUserById(targetUser.id, payload)
      if (error || !data?.user) {
        return jsonResponse(
          { error: `Gagal memperbarui akun: ${error?.message ?? 'Kesalahan tidak diketahui.'}`, code: 'update_failed' },
          400,
          corsHeaders,
        )
      }

      return jsonResponse({ account: mapUserToDto(data.user) }, 200, corsHeaders)
    }

    if (action === 'reset_password') {
      const targetResult = await getTargetWaliUser(supabaseAdmin, caller.id, body.userId, corsHeaders)
      if (targetResult.errorResponse) return targetResult.errorResponse
      const targetUser = targetResult.user

      const passErr = validatePassword(body.newPassword)
      if (passErr) return jsonResponse({ error: passErr, code: 'validation_error' }, 400, corsHeaders)

      // Update password via Admin Auth API juga mencabut entri auth.sessions lama secara otomatis
      const { data, error } = await supabaseAdmin.auth.admin.updateUserById(targetUser.id, {
        password: body.newPassword as string,
      })

      if (error || !data?.user) {
        return jsonResponse(
          { error: `Gagal mereset kata sandi: ${error?.message ?? 'Kesalahan tidak diketahui.'}`, code: 'reset_failed' },
          400,
          corsHeaders,
        )
      }

      return jsonResponse({ account: mapUserToDto(data.user), sessionsRevoked: true }, 200, corsHeaders)
    }

    if (action === 'set_status') {
      const targetResult = await getTargetWaliUser(supabaseAdmin, caller.id, body.userId, corsHeaders)
      if (targetResult.errorResponse) return targetResult.errorResponse
      const targetUser = targetResult.user

      const status = body.status
      if (status !== 'active' && status !== 'disabled') {
        return jsonResponse({ error: 'Status akun tidak valid.', code: 'validation_error' }, 400, corsHeaders)
      }

      const { data, error } = await supabaseAdmin.auth.admin.updateUserById(targetUser.id, {
        ban_duration: status === 'disabled' ? BAN_DURATION_DISABLED : 'none',
      })

      if (error || !data?.user) {
        return jsonResponse(
          { error: `Gagal mengubah status akun: ${error?.message ?? 'Kesalahan tidak diketahui.'}`, code: 'status_failed' },
          400,
          corsHeaders,
        )
      }

      return jsonResponse({ account: mapUserToDto(data.user) }, 200, corsHeaders)
    }

    if (action === 'delete') {
      const targetResult = await getTargetWaliUser(supabaseAdmin, caller.id, body.userId, corsHeaders)
      if (targetResult.errorResponse) return targetResult.errorResponse
      const targetUser = targetResult.user

      const { error } = await supabaseAdmin.auth.admin.deleteUser(targetUser.id)
      if (error) {
        return jsonResponse(
          { error: `Gagal menghapus akun wali kelas: ${error.message}`, code: 'delete_failed' },
          400,
          corsHeaders,
        )
      }

      return jsonResponse({ deletedUserId: targetUser.id }, 200, corsHeaders)
    }

    return jsonResponse({ error: 'Aksi manajemen akun tidak dikenali.', code: 'unknown_action' }, 400, corsHeaders)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan internal pada server.'
    return jsonResponse({ error: message, code: 'internal_error' }, 500, corsHeaders)
  }
})
