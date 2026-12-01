import { useEffect, useRef, useState } from 'react'
import {
  AlarmClock,
  CalendarDays,
  Check,
  ChevronDown,
  Circle,
  Clock3,
  Flag,
  FolderKanban,
  PanelRightClose,
  Trash2,
} from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { usePlanner } from '../context/PlannerContext'
import { deleteTask, updateTask } from '../data/models'
import type { Priority, Task, TaskStatus } from '../types'
import { PRIORITY_META } from '../lib/constants'
import { dueLabel, formatTime, formatUpdatedAt } from '../lib/dates'

function toDateTimeLocal(value: string | null): string {
  if (!value) return ''
  const date = parseISO(value)
  if (Number.isNaN(date.getTime())) return ''
  return format(date, "yyyy-MM-dd'T'HH:mm")
}

function fromDateTimeLocal(value: string): string | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function PropertyRow({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="property-row">
      <div className="property-label">
        {icon}
        <span>{label}</span>
      </div>
      <div className="property-control">{children}</div>
    </div>
  )
}

function TaskPanelInner({ task }: { task: Task }) {
  const { projects, projectMap, closeTask, openQuickAdd, notify, tasks } =
    usePlanner()
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const titleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const descriptionTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestTitle = useRef(task.title)
  const latestDescription = useRef(task.description)
  const taskRef = useRef(task)
  const deletedRef = useRef(false)
  taskRef.current = task
  const project = task.project_id ? projectMap.get(task.project_id) : null

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeTask()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [closeTask])

  useEffect(() => {
    return () => {
      if (titleTimer.current) clearTimeout(titleTimer.current)
      if (descriptionTimer.current) clearTimeout(descriptionTimer.current)
      if (deletedRef.current) return
      const current = taskRef.current
      const nextTitle = latestTitle.current.trim() || '未命名任务'
      const patch: { title?: string; description?: string } = {}
      if (nextTitle !== current.title) patch.title = nextTitle
      if (latestDescription.current !== current.description) {
        patch.description = latestDescription.current
      }
      if (Object.keys(patch).length > 0) {
        void updateTask(task.id, patch)
      }
    }
  }, [task.id])

  const flushTitle = () => {
    if (titleTimer.current) {
      clearTimeout(titleTimer.current)
      titleTimer.current = null
    }
    const value = latestTitle.current.trim() || '未命名任务'
    if (value !== task.title) void updateTask(task.id, { title: value })
    if (!latestTitle.current.trim()) setTitle('未命名任务')
  }

  const flushDescription = () => {
    if (descriptionTimer.current) {
      clearTimeout(descriptionTimer.current)
      descriptionTimer.current = null
    }
    if (latestDescription.current !== task.description) {
      void updateTask(task.id, { description: latestDescription.current })
    }
  }

  const onTitleChange = (value: string) => {
    setTitle(value)
    latestTitle.current = value
    if (titleTimer.current) clearTimeout(titleTimer.current)
    titleTimer.current = setTimeout(() => {
      void updateTask(task.id, { title: value.trim() || '未命名任务' })
      titleTimer.current = null
    }, 450)
  }

  const onDescriptionChange = (value: string) => {
    setDescription(value)
    latestDescription.current = value
    if (descriptionTimer.current) clearTimeout(descriptionTimer.current)
    descriptionTimer.current = setTimeout(() => {
      void updateTask(task.id, { description: value })
      descriptionTimer.current = null
    }, 450)
  }

  const setStatus = (status: TaskStatus) => {
    void updateTask(task.id, { status })
  }

  const setStart = (value: string) => {
    const startAt = fromDateTimeLocal(value)
    if (!startAt) {
      void updateTask(task.id, { start_at: null })
      return
    }
    let endAt = task.end_at
    if (endAt && new Date(endAt).getTime() < new Date(startAt).getTime()) {
      endAt = new Date(new Date(startAt).getTime() + 60 * 60_000).toISOString()
    }
    if (!endAt) {
      endAt = new Date(new Date(startAt).getTime() + 60 * 60_000).toISOString()
    }
    void updateTask(task.id, { start_at: startAt, end_at: endAt })
  }

  const setEnd = (value: string) => {
    const endAt = fromDateTimeLocal(value)
    if (endAt && task.start_at && new Date(endAt) < new Date(task.start_at)) {
      notify('结束时间不能早于开始时间', 'error')
      return
    }
    void updateTask(task.id, { end_at: endAt })
  }

  const setDue = (value: string) => {
    void updateTask(task.id, { due_at: fromDateTimeLocal(value) })
  }

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true)
      window.setTimeout(() => setConfirmDelete(false), 4000)
      return
    }
    deletedRef.current = true
    await deleteTask(task.id)
    closeTask()
    notify('任务已移至回收站', 'default')
  }

  const overlaps = tasks.some((other) => {
    if (other.id === task.id || other.status === 'done' || task.status === 'done') return false
    if (!task.start_at || !task.end_at || !other.start_at || !other.end_at) return false
    return (
      new Date(task.start_at) < new Date(other.end_at) &&
      new Date(task.end_at) > new Date(other.start_at)
    )
  })

  return (
    <div className="task-panel-inner">
      <div className="task-panel-header">
        <div className="task-panel-breadcrumb">
          <span>任务</span>
          <span className="breadcrumb-sep">/</span>
          {project ? (
            <span className="breadcrumb-project">
              <span className="project-dot" style={{ background: project.color }} />
              {project.name}
            </span>
          ) : (
            <span className="breadcrumb-muted">收件箱</span>
          )}
        </div>
        <button
          type="button"
          className="icon-button subtle"
          aria-label="关闭详情"
          onClick={closeTask}
        >
          <PanelRightClose size={17} />
        </button>
      </div>

      <div className="task-panel-scroll">
        <div className="status-switcher" role="group" aria-label="任务状态">
          {(['todo', 'in_progress', 'done'] as TaskStatus[]).map((status) => (
            <button
              key={status}
              type="button"
              className={`status-switch status-switch-${status}${task.status === status ? ' active' : ''}`}
              onClick={() => setStatus(status)}
            >
              <span className="status-switch-icon">
                {status === 'done' ? (
                  <Check size={12} strokeWidth={3} />
                ) : status === 'in_progress' ? (
                  <Clock3 size={12} />
                ) : (
                  <Circle size={9} />
                )}
              </span>
              {status === 'todo' ? '待办' : status === 'in_progress' ? '进行中' : '已完成'}
            </button>
          ))}
        </div>

        <textarea
          className="task-panel-title"
          value={title}
          rows={2}
          onChange={(event) => onTitleChange(event.target.value)}
          onBlur={flushTitle}
          aria-label="任务标题"
          maxLength={180}
        />

        <div className="task-properties">
          <PropertyRow icon={<FolderKanban size={14} />} label="项目">
            <div className="panel-select-shell">
              <span
                className="project-dot"
                style={{ background: project?.color ?? 'var(--text-quaternary)' }}
              />
              <select
                value={task.project_id ?? ''}
                onChange={(event) =>
                  void updateTask(task.id, { project_id: event.target.value || null })
                }
                aria-label="所属项目"
              >
                <option value="">无项目</option>
                {projects.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={12} className="select-chevron" />
            </div>
          </PropertyRow>

          <PropertyRow icon={<Flag size={14} />} label="优先级">
            <div className="panel-priorities">
              {(['high', 'medium', 'low'] as Priority[]).map((priority) => (
                <button
                  key={priority}
                  type="button"
                  className={`panel-priority${task.priority === priority ? ' active' : ''}`}
                  onClick={() => void updateTask(task.id, { priority })}
                  style={
                    task.priority === priority
                      ? {
                          color: PRIORITY_META[priority].color,
                          background: `color-mix(in srgb, ${PRIORITY_META[priority].color} 13%, transparent)`,
                        }
                      : undefined
                  }
                >
                  <span
                    className="priority-choice-dot"
                    style={{ background: PRIORITY_META[priority].color }}
                  />
                  {priority === 'high' ? '高' : priority === 'medium' ? '中' : '低'}
                </button>
              ))}
            </div>
          </PropertyRow>

          <PropertyRow icon={<CalendarDays size={14} />} label="计划开始">
            <div className="datetime-control">
              <input
                type="datetime-local"
                value={toDateTimeLocal(task.start_at)}
                onChange={(event) => setStart(event.target.value)}
                aria-label="计划开始时间"
              />
              {task.start_at && (
                <button
                  type="button"
                  className="clear-field"
                  onClick={() => void updateTask(task.id, { start_at: null, end_at: null })}
                  aria-label="清除开始时间"
                >
                  ×
                </button>
              )}
            </div>
          </PropertyRow>

          <PropertyRow icon={<Clock3 size={14} />} label="计划结束">
            <div className="datetime-control">
              <input
                type="datetime-local"
                value={toDateTimeLocal(task.end_at)}
                onChange={(event) => setEnd(event.target.value)}
                aria-label="计划结束时间"
              />
              {task.end_at && (
                <button
                  type="button"
                  className="clear-field"
                  onClick={() => void updateTask(task.id, { end_at: null })}
                  aria-label="清除结束时间"
                >
                  ×
                </button>
              )}
            </div>
          </PropertyRow>

          <PropertyRow icon={<AlarmClock size={14} />} label="截止时间">
            <div className="datetime-control">
              <input
                type="datetime-local"
                value={toDateTimeLocal(task.due_at)}
                onChange={(event) => setDue(event.target.value)}
                aria-label="截止时间"
              />
              {task.due_at && (
                <button
                  type="button"
                  className="clear-field"
                  onClick={() => void updateTask(task.id, { due_at: null })}
                  aria-label="清除截止时间"
                >
                  ×
                </button>
              )}
            </div>
          </PropertyRow>
        </div>

        {task.due_at && (
          <div className="panel-due-note">
            截止于 {dueLabel(task.due_at)}
            {task.start_at && task.end_at && (
              <span>
                {' '}
                · 计划 {formatTime(task.start_at)}–{formatTime(task.end_at)}
              </span>
            )}
          </div>
        )}

        {overlaps && (
          <div className="panel-warning">
            <span className="warning-dot" />
            这个任务与其他安排存在时间重叠
          </div>
        )}

        <div className="description-block">
          <div className="section-label">描述</div>
          <textarea
            className="task-description"
            value={description}
            onChange={(event) => onDescriptionChange(event.target.value)}
            onBlur={flushDescription}
            placeholder="添加背景、链接或下一步行动…"
            rows={5}
          />
        </div>

        <div className="panel-subtasks-cta">
          <div>
            <span className="section-label">下一步</span>
            <p>把这个任务拆成更小的一步，会更容易开始。</p>
          </div>
          <button
            type="button"
            className="text-button"
            onClick={() => openQuickAdd({ projectId: task.project_id, date: task.start_at?.slice(0, 10) })}
          >
            + 添加任务
          </button>
        </div>

        <div className="task-panel-metadata">
          <div>
            <span>创建于</span>
            <span>{formatUpdatedAt(task.created_at)}</span>
          </div>
          <div>
            <span>最后更新</span>
            <span>{formatUpdatedAt(task.updated_at)}</span>
          </div>
          {task.completed_at && (
            <div>
              <span>完成于</span>
              <span>{formatUpdatedAt(task.completed_at)}</span>
            </div>
          )}
        </div>
      </div>

      <div className="task-panel-footer">
        <span className="autosave-note">
          <span className="autosave-dot" />
          自动保存到本地
        </span>
        <button
          type="button"
          className={`delete-task-button${confirmDelete ? ' confirming' : ''}`}
          onClick={() => void handleDelete()}
        >
          <Trash2 size={14} />
          {confirmDelete ? '确认删除？' : '删除'}
        </button>
      </div>

    </div>
  )
}

export function TaskPanel() {
  const { openTaskId, tasks, closeTask } = usePlanner()
  const task = openTaskId ? tasks.find((item) => item.id === openTaskId) : null
  if (!openTaskId) return null

  return (
    <div className="task-panel-layer">
      <div className="task-panel-scrim" onClick={closeTask} />
      <aside className="task-panel" aria-label="任务详情">
        {task ? (
          <TaskPanelInner key={task.id} task={task} />
        ) : (
          <div className="task-panel-missing">
            <p>任务不存在或已被删除</p>
            <button type="button" className="button secondary" onClick={closeTask}>
              关闭
            </button>
          </div>
        )}
      </aside>
    </div>
  )
}
