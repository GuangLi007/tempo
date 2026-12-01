export type TaskStatus = 'todo' | 'in_progress' | 'done'
export type Priority = 'high' | 'medium' | 'low'
export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'error' | 'local'

export interface Task {
  id: string
  user_id: string
  title: string
  description: string
  status: TaskStatus
  priority: Priority
  project_id: string | null
  start_at: string | null
  end_at: string | null
  due_at: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
  pending_sync?: 0 | 1
}

export interface Project {
  id: string
  user_id: string
  name: string
  description: string
  color: string
  sort_order: number
  created_at: string
  updated_at: string
  deleted_at: string | null
  pending_sync?: 0 | 1
}

export interface MetaRow {
  key: string
  value: string
}

export interface TaskInput {
  title?: string
  description?: string
  status?: TaskStatus
  priority?: Priority
  project_id?: string | null
  start_at?: string | null
  end_at?: string | null
  due_at?: string | null
}

export interface SyncState {
  status: SyncStatus
  lastSyncedAt: string | null
  error: string | null
  pendingCount: number
}

export interface Filters {
  status: TaskStatus | 'all'
  priority: Priority | 'all'
}
