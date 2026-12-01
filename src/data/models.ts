import type { Project, Task, TaskInput, TaskStatus } from '../types'
import { getDB, getSession, isCloudSession, notifyDataChanged } from './db'

function pending(): 0 | 1 {
  return isCloudSession() ? 1 : 0
}

function nowIso(): string {
  return new Date().toISOString()
}

function completionFields(
  status: TaskStatus,
  previous: TaskStatus | null,
  completedAt: string | null,
): Pick<Task, 'completed_at'> {
  if (status === 'done') {
    if (previous === 'done' && completedAt) return { completed_at: completedAt }
    return { completed_at: nowIso() }
  }
  return { completed_at: null }
}

export async function createTask(input: TaskInput = {}): Promise<Task> {
  const db = getDB()
  const session = getSession()
  const now = nowIso()
  const status = input.status ?? 'todo'
  const task: Task = {
    id: crypto.randomUUID(),
    user_id: session.userId,
    title: input.title?.trim() || '未命名任务',
    description: input.description ?? '',
    status,
    priority: input.priority ?? 'medium',
    project_id: input.project_id ?? null,
    start_at: input.start_at ?? null,
    end_at: input.end_at ?? null,
    due_at: input.due_at ?? null,
    completed_at: status === 'done' ? now : null,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    pending_sync: pending(),
  }
  await db.tasks.add(task)
  notifyDataChanged()
  return task
}

export async function updateTask(
  id: string,
  patch: Partial<TaskInput & { completed_at?: string | null }>,
): Promise<Task | null> {
  const db = getDB()
  const existing = await db.tasks.get(id)
  if (!existing) return null
  const now = nowIso()
  const changes: Partial<Task> = {
    ...patch,
    updated_at: now,
    pending_sync: pending(),
  }

  if (patch.title !== undefined) {
    changes.title = patch.title.trim() || '未命名任务'
  }

  if (patch.status !== undefined) {
    Object.assign(
      changes,
      completionFields(patch.status, existing.status, existing.completed_at),
    )
    if (existing.status === 'done' && patch.status !== 'done') {
      changes.completed_at = null
    }
  }

  if (patch.start_at !== undefined || patch.end_at !== undefined) {
    const nextStart =
      patch.start_at !== undefined ? patch.start_at : existing.start_at
    const nextEnd = patch.end_at !== undefined ? patch.end_at : existing.end_at
    if (nextStart && nextEnd && new Date(nextEnd).getTime() < new Date(nextStart).getTime()) {
      changes.end_at = new Date(new Date(nextStart).getTime() + 30 * 60_000).toISOString()
    }
  }

  await db.tasks.update(id, changes)
  notifyDataChanged()
  return { ...existing, ...changes } as Task
}

export async function toggleTaskComplete(id: string): Promise<void> {
  const db = getDB()
  const task = await db.tasks.get(id)
  if (!task) return
  const next: TaskStatus = task.status === 'done' ? 'todo' : 'done'
  await updateTask(id, { status: next })
}

export async function setTaskStatus(id: string, status: TaskStatus): Promise<void> {
  await updateTask(id, { status })
}

export async function deleteTask(id: string): Promise<void> {
  const db = getDB()
  await db.tasks.update(id, {
    deleted_at: nowIso(),
    updated_at: nowIso(),
    pending_sync: pending(),
  })
  notifyDataChanged()
}

export async function restoreTask(id: string): Promise<void> {
  const db = getDB()
  await db.tasks.update(id, {
    deleted_at: null,
    updated_at: nowIso(),
    pending_sync: pending(),
  })
  notifyDataChanged()
}

export async function rescheduleTask(
  id: string,
  start: Date,
  end: Date,
): Promise<void> {
  await updateTask(id, {
    start_at: start.toISOString(),
    end_at: end.toISOString(),
  })
}

export async function createProject(input: {
  name: string
  color: string
  description?: string
}): Promise<Project> {
  const db = getDB()
  const session = getSession()
  const now = nowIso()
  const count = await db.projects.count()
  const project: Project = {
    id: crypto.randomUUID(),
    user_id: session.userId,
    name: input.name.trim() || '新项目',
    description: input.description ?? '',
    color: input.color,
    sort_order: count,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    pending_sync: pending(),
  }
  await db.projects.add(project)
  notifyDataChanged()
  return project
}

export async function updateProject(
  id: string,
  patch: Partial<Pick<Project, 'name' | 'color' | 'description'>>,
): Promise<void> {
  await getDB().projects.update(id, {
    ...patch,
    updated_at: nowIso(),
    pending_sync: pending(),
  })
  notifyDataChanged()
}

export async function deleteProject(id: string): Promise<void> {
  const db = getDB()
  const now = nowIso()
  await db.transaction('rw', db.projects, db.tasks, async () => {
    await db.projects.update(id, {
      deleted_at: now,
      updated_at: now,
      pending_sync: pending(),
    })
    await db.tasks
      .where('project_id')
      .equals(id)
      .modify((task) => {
        task.project_id = null
        task.updated_at = now
        task.pending_sync = pending()
      })
  })
  notifyDataChanged()
}
