import type { SavingsState } from '@/types/savings'

const DB_NAME = 'tabsis_cache_v1'
const DB_VERSION = 1
const STORE_NAME = 'snapshots'
const CACHE_SCHEMA_VERSION = 1

export interface CachedSavingsSnapshot {
  version: number
  userId: string
  role: string
  classId: string | null
  savedAt: string
  state: SavingsState
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME)
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
      req.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

export function buildSavingsCacheKey(userId: string, role: string, classId: string | null): string {
  return `${userId}:${role}:${classId ?? ''}`
}

export async function loadSavingsCache(
  userId: string,
  role: string,
  classId: string | null,
): Promise<SavingsState | null> {
  const db = await openCacheDb()
  if (!db) return null
  const key = buildSavingsCacheKey(userId, role, classId)

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const store = tx.objectStore(STORE_NAME)
      const req = store.get(key)
      req.onsuccess = () => {
        const record = req.result as CachedSavingsSnapshot | undefined
        if (
          !record ||
          record.version !== CACHE_SCHEMA_VERSION ||
          record.userId !== userId ||
          record.role !== role ||
          record.classId !== classId ||
          !record.state ||
          !Array.isArray(record.state.classes)
        ) {
          resolve(null)
          return
        }
        resolve(record.state)
      }
      req.onerror = () => resolve(null)
      tx.oncomplete = () => db.close()
      tx.onerror = () => {
        db.close()
        resolve(null)
      }
    } catch {
      db.close()
      resolve(null)
    }
  })
}

export async function saveSavingsCache(
  userId: string,
  role: string,
  classId: string | null,
  state: SavingsState,
): Promise<void> {
  const db = await openCacheDb()
  if (!db) return
  const key = buildSavingsCacheKey(userId, role, classId)
  const record: CachedSavingsSnapshot = {
    version: CACHE_SCHEMA_VERSION,
    userId,
    role,
    classId,
    savedAt: new Date().toISOString(),
    state,
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(record, key)
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => {
        db.close()
        resolve()
      }
    } catch {
      db.close()
      resolve()
    }
  })
}

/**
 * Menghapus seluruh cache snapshot lokal saat pengguna keluar agar data
 * keuangan tidak tertinggal pada perangkat bersama.
 */
export async function clearSavingsCache(): Promise<void> {
  const db = await openCacheDb()
  if (!db) return

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).clear()
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => {
        db.close()
        resolve()
      }
    } catch {
      db.close()
      resolve()
    }
  })
}
