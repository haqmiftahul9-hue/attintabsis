export type WaliAccountStatus = 'active' | 'disabled'

export interface WaliAccount {
  userId: string
  username: string
  email: string
  displayName: string
  classId: string
  status: WaliAccountStatus
  bannedUntil: string | null
  lastSignInAt: string | null
  createdAt: string
  updatedAt: string
}

export interface WaliAccountCredentials {
  username: string
  displayName: string
  classId: string
  email: string
  password: string
  purpose: 'create' | 'reset'
}

export interface CreateWaliAccountInput {
  classId: string
  username: string
  displayName: string
  password: string
}

export interface UpdateWaliAccountInput {
  userId: string
  classId: string
  username: string
  displayName: string
}

export interface ResetWaliPasswordInput {
  userId: string
  newPassword: string
}

export type WaliAccountBackendMode = 'supabase' | 'dev_preview'

export type ServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: string }
