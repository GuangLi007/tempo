import type { Project, Task } from '../types'
import { getDB, getSession, isCloudSession, notifyDataChanged } from '../data/db'

interface ExportFile {
  app: 'tempo'
  version: 1
  exported_at: string
  projects: Project[]
  tasks: Task[]
}

export async function exportData(): Promise<number> {
  const db = getDB()
  const [projects, tasks] = await Promise.all([
    db.projects.toArray(),
    db.tasks.toArray(),
  ])
  const payload: ExportFile = {
    app: 'tempo',
    version: 1,
    exported_at: new Date().toISOString(),
    projects,
    tasks,
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  const stamp = new Date().toISOString().slice(0, 10)
  anchor.download = `tempo-export-${stamp}.json`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  return tasks.length + projects.length
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function sanitizeTask(value: unknown, userId: string): Task | null {
  if (!isObject(value) || typeof value.id !== 'string' || typeof value.title !== 'string') {
    return null
  }
  const now = new Date().toISOString()
  return {
    id: value.id,
    user_id: userId,
    title: value.title.slice(0, 500),
    description: typeof value.description === 'string' ? value.description : '',
    status:
      value.status === 'done' || value.status === 'in_progress' ? value.status : 'todo',
    priority:
      value.priority === 'high' || value.priority === 'low' ? value.priority : 'medium',
    project_id: typeof value.project_id === 'string' ? value.project_id : null,
    start_at: typeof value.start_at === 'string' ? value.start_at : null,
    end_at: typeof value.end_at === 'string' ? value.end_at : null,
    due_at: typeof value.due_at === 'string' ? value.due_at : null,
    completed_at: typeof value.completed_at === 'string' ? value.completed_at : null,
    created_at: typeof value.created_at === 'string' ? value.created_at : now,
    updated_at: typeof value.updated_at === 'string' ? value.updated_at : now,
    deleted_at: typeof value.deleted_at === 'string' ? value.deleted_at : null,
    pending_sync: isCloudSession() ? 1 : 0,
  }
}

function sanitizeProject(value: unknown, userId: string): Project | null {
  if (!isObject(value) || typeof value.id !== 'string' || typeof value.name !== 'string') {
    return null
  }
  const now = new Date().toISOString()
  return {
    id: value.id,
    user_id: userId,
    name: value.name.slice(0, 120),
    description: typeof value.description === 'string' ? value.description : '',
    color: typeof value.color === 'string' ? value.color : '#8b8cf0',
    sort_order: typeof value.sort_order === 'number' ? value.sort_order : 0,
    created_at: typeof value.created_at === 'string' ? value.created_at : now,
    updated_at: typeof value.updated_at === 'string' ? value.updated_at : now,
    deleted_at: typeof value.deleted_at === 'string' ? value.deleted_at : null,
    pending_sync: isCloudSession() ? 1 : 0,
  }
}

export async function importData(file: File): Promise<{ tasks: number; projects: number }> {
  const text = await file.text()
  const parsed: unknown = JSON.parse(text)
  if (!isObject(parsed) || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.projects)) {
    throw new Error('这不是有效的 Tempo 导出文件')
  }
  const userId = getSession().userId
  const projects = parsed.projects
    .map((item) => sanitizeProject(item, userId))
    .filter((item): item is Project => item !== null)
  const tasks = parsed.tasks
    .map((item) => sanitizeTask(item, userId))
    .filter((item): item is Task => item !== null)

  const db = getDB()
  await db.transaction('rw', db.projects, db.tasks, async () => {
    for (const project of projects) {
      const local = await db.projects.get(project.id)
      if (!local || project.updated_at >= local.updated_at) {
        await db.projects.put(project)
      }
    }
    for (const task of tasks) {
      const local = await db.tasks.get(task.id)
      if (!local || task.updated_at >= local.updated_at) {
        await db.tasks.put(task)
      }
    }
  })
  notifyDataChanged()
  return { tasks: tasks.length, projects: projects.length }
}
