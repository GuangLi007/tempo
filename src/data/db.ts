import Dexie, { type Table } from 'dexie'
import type { MetaRow, Project, Task } from '../types'

export class TempoDB extends Dexie {
  tasks!: Table<Task, string>
  projects!: Table<Project, string>
  meta!: Table<MetaRow, string>

  constructor(name: string) {
    super(name)
    this.version(1).stores({
      tasks:
        'id, status, priority, project_id, start_at, end_at, due_at, updated_at, deleted_at, pending_sync',
      projects: 'id, updated_at, deleted_at, pending_sync, sort_order',
      meta: 'key',
    })
  }
}

interface DataSession {
  key: string
  userId: string
  cloud: boolean
}

const DEFAULT_SESSION: DataSession = { key: 'local', userId: 'local', cloud: false }
let currentSession: DataSession = DEFAULT_SESSION
let currentDb: TempoDB | null = null

export function configureDataSession(session: DataSession): TempoDB {
  if (
    currentDb &&
    currentSession.key === session.key &&
    currentSession.userId === session.userId
  ) {
    currentSession = session
    return currentDb
  }
  currentDb?.close()
  const safeName = session.key.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 48) || 'local'
  currentDb = new TempoDB(`tempo_${safeName}`)
  currentSession = session
  return currentDb
}

export function getDB(): TempoDB {
  if (!currentDb) {
    currentDb = new TempoDB(`tempo_${DEFAULT_SESSION.key}`)
  }
  return currentDb
}

export function getSession(): DataSession {
  return currentSession
}

export function isCloudSession(): boolean {
  return currentSession.cloud
}

export function notifyDataChanged(): void {
  window.dispatchEvent(new CustomEvent('tempo:data-changed'))
}

export async function getMeta(key: string): Promise<string | null> {
  const row = await getDB().meta.get(key)
  return row?.value ?? null
}

export async function setMeta(key: string, value: string): Promise<void> {
  await getDB().meta.put({ key, value })
}
