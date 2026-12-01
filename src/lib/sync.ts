import type { SupabaseClient } from '@supabase/supabase-js'
import type { Project, Task } from '../types'
import { getDB, getMeta, setMeta } from '../data/db'

const PAGE_SIZE = 500
const PUSH_CHUNK = 100

export interface SyncResult {
  syncedAt: string
  pushed: number
  pulled: number
}

type RemoteTask = Omit<Task, 'pending_sync'>
type RemoteProject = Omit<Project, 'pending_sync'>

function normalizeTimestamp(value: string | null): string | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toISOString()
}

function normalizeTask(row: RemoteTask): RemoteTask {
  return {
    ...row,
    start_at: normalizeTimestamp(row.start_at),
    end_at: normalizeTimestamp(row.end_at),
    due_at: normalizeTimestamp(row.due_at),
    completed_at: normalizeTimestamp(row.completed_at),
    created_at: normalizeTimestamp(row.created_at) ?? row.created_at,
    updated_at: normalizeTimestamp(row.updated_at) ?? row.updated_at,
    deleted_at: normalizeTimestamp(row.deleted_at),
  }
}

function normalizeProject(row: RemoteProject): RemoteProject {
  return {
    ...row,
    created_at: normalizeTimestamp(row.created_at) ?? row.created_at,
    updated_at: normalizeTimestamp(row.updated_at) ?? row.updated_at,
    deleted_at: normalizeTimestamp(row.deleted_at),
  }
}

function withoutLocalFields<T extends { pending_sync?: 0 | 1 }>(
  row: T,
): Omit<T, 'pending_sync'> {
  const { pending_sync: _pending, ...payload } = row
  return payload
}

async function fetchAll<T>(
  client: SupabaseClient,
  table: 'tasks' | 'projects',
  userId: string,
): Promise<T[]> {
  const rows: T[] = []
  let from = 0
  while (true) {
    const { data, error } = await client
      .from(table)
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: true })
      .range(from, from + PAGE_SIZE - 1)
    if (error) throw new Error(error.message)
    const page = (data ?? []) as T[]
    rows.push(...page)
    if (page.length < PAGE_SIZE) break
    from += PAGE_SIZE
  }
  return rows
}

async function mergeTasks(remoteRows: RemoteTask[]): Promise<number> {
  const db = getDB()
  let merged = 0
  await db.transaction('rw', db.tasks, async () => {
    for (const remote of remoteRows) {
      const local = await db.tasks.get(remote.id)
      if (!local) {
        await db.tasks.put({ ...remote, pending_sync: 0 })
        merged += 1
        continue
      }
      // Last write wins. Pending local edits only win when they are at least as new.
      if (local.pending_sync && local.updated_at >= remote.updated_at) continue
      if (remote.updated_at > local.updated_at) {
        await db.tasks.put({ ...remote, pending_sync: 0 })
        merged += 1
      } else if (!local.pending_sync && remote.updated_at === local.updated_at) {
        await db.tasks.put({ ...remote, pending_sync: 0 })
      }
    }
  })
  return merged
}

async function mergeProjects(remoteRows: RemoteProject[]): Promise<number> {
  const db = getDB()
  let merged = 0
  await db.transaction('rw', db.projects, async () => {
    for (const remote of remoteRows) {
      const local = await db.projects.get(remote.id)
      if (!local) {
        await db.projects.put({ ...remote, pending_sync: 0 })
        merged += 1
        continue
      }
      if (local.pending_sync && local.updated_at >= remote.updated_at) continue
      if (remote.updated_at > local.updated_at) {
        await db.projects.put({ ...remote, pending_sync: 0 })
        merged += 1
      }
    }
  })
  return merged
}

async function detachFromQueue(
  table: 'tasks' | 'projects',
  syncedRows: Array<{ id: string; updated_at: string }>,
): Promise<void> {
  const db = getDB()
  if (table === 'tasks') {
    await db.transaction('rw', db.tasks, async () => {
      for (const row of syncedRows) {
        await db.tasks.where('id').equals(row.id).modify((local) => {
          if (local.updated_at === row.updated_at) local.pending_sync = 0
        })
      }
    })
    return
  }
  await db.transaction('rw', db.projects, async () => {
    for (const row of syncedRows) {
      await db.projects.where('id').equals(row.id).modify((local) => {
        if (local.updated_at === row.updated_at) local.pending_sync = 0
      })
    }
  })
}

async function pushPending(
  client: SupabaseClient,
  userId: string,
): Promise<number> {
  const db = getDB()
  const pendingTasks = await db.tasks.filter((task) => task.pending_sync === 1).toArray()
  const pendingProjects = await db.projects
    .filter((project) => project.pending_sync === 1)
    .toArray()

  let pushed = 0
  for (let index = 0; index < pendingProjects.length; index += PUSH_CHUNK) {
    const chunk = pendingProjects.slice(index, index + PUSH_CHUNK)
    const payload = chunk.map((row) => ({
      ...withoutLocalFields(row),
      user_id: userId,
    }))
    const { error } = await client.from('projects').upsert(payload, {
      onConflict: 'id',
    })
    if (error) throw new Error(error.message)
    await detachFromQueue('projects', chunk)
    pushed += chunk.length
  }

  for (let index = 0; index < pendingTasks.length; index += PUSH_CHUNK) {
    const chunk = pendingTasks.slice(index, index + PUSH_CHUNK)
    const payload = chunk.map((row) => ({
      ...withoutLocalFields(row),
      user_id: userId,
    }))
    const { error } = await client.from('tasks').upsert(payload, {
      onConflict: 'id',
    })
    if (error) throw new Error(error.message)
    await detachFromQueue('tasks', chunk)
    pushed += chunk.length
  }

  return pushed
}

export async function runSync(
  client: SupabaseClient,
  userId: string,
): Promise<SyncResult> {
  if (!navigator.onLine) {
    throw new Error('当前处于离线状态')
  }

  const pushed = await pushPending(client, userId)

  const [rawProjects, rawTasks] = await Promise.all([
    fetchAll<RemoteProject>(client, 'projects', userId),
    fetchAll<RemoteTask>(client, 'tasks', userId),
  ])
  const remoteProjects = rawProjects.map(normalizeProject)
  const remoteTasks = rawTasks.map(normalizeTask)

  const pulledProjects = await mergeProjects(remoteProjects)
  const pulledTasks = await mergeTasks(remoteTasks)
  const syncedAt = new Date().toISOString()
  await setMeta('last_synced_at', syncedAt)

  return {
    syncedAt,
    pushed,
    pulled: pulledProjects + pulledTasks,
  }
}

export async function readLastSyncedAt(): Promise<string | null> {
  return getMeta('last_synced_at')
}
