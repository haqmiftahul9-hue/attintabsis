import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? ''
const rawPublishableKey =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ||
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  ''

const rawEmailDomain = (import.meta.env.VITE_AUTH_EMAIL_DOMAIN as string | undefined)?.trim() ?? ''

/** Domain email internal untuk memetakan username (mis. 1madinah) ke email Supabase Auth. */
export const AUTH_EMAIL_DOMAIN = /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(rawEmailDomain)
  ? rawEmailDomain.toLowerCase()
  : 'auth.attintabsis.id'

function isValidSupabaseUrl(value: string): boolean {
  if (!value) return false
  try {
    const parsed = new URL(value)
    if (parsed.protocol === 'https:') return true
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true
    }
    return false
  } catch {
    return false
  }
}

export const isSupabaseConfigured =
  isValidSupabaseUrl(rawUrl) && rawPublishableKey.length >= 20

/** Reference ID proyek Supabase (bukan rahasia) dari URL proyek untuk panduan deploy CLI. */
export const supabaseProjectRef: string = (() => {
  if (!isValidSupabaseUrl(rawUrl)) return ''
  try {
    const host = new URL(rawUrl).hostname
    const match = host.match(/^([a-z0-9-]+)\.supabase\.co$/i)
    return match ? match[1] : ''
  } catch {
    return ''
  }
})()

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawUrl, rawPublishableKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: 'pkce',
      },
    })
  : null

/**
 * Normalisasi username menjadi huruf kecil tanpa spasi agar input seperti
 * "1 MADINAH" atau "6 Al Aqsa" konsisten menjadi "1madinah" / "6alaqsa".
 */
export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, '')
}

export const USERNAME_PATTERN = /^[a-z0-9._-]{3,40}$/
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidUsernameFormat(raw: string): boolean {
  return USERNAME_PATTERN.test(normalizeUsername(raw))
}

export function isValidLoginIdentifier(raw: string): boolean {
  const normalized = normalizeUsername(raw)
  if (!normalized || normalized.length > 100) return false
  if (normalized.includes('@')) {
    return EMAIL_PATTERN.test(normalized)
  }
  return USERNAME_PATTERN.test(normalized)
}

export function usernameToAuthEmail(rawUsername: string): string {
  return `${normalizeUsername(rawUsername)}@${AUTH_EMAIL_DOMAIN}`
}

export function loginIdentifierToAuthEmail(rawIdentifier: string): string {
  const normalized = normalizeUsername(rawIdentifier)
  if (normalized.includes('@')) return normalized
  return `${normalized}@${AUTH_EMAIL_DOMAIN}`
}

/**
 * Validasi tujuan redirect agar selalu path internal aplikasi (mencegah Open Redirect).
 */
export function sanitizeInternalRedirect(candidate: string | null, fallback = '/'): string {
  if (!candidate) return fallback
  const trimmed = candidate.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return fallback
  if (/[\u0000-\u001F\\]/.test(trimmed)) return fallback
  if (trimmed === '/login' || trimmed.startsWith('/login?')) return fallback
  return trimmed
}
