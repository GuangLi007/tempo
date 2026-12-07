import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  CornerDownLeft,
  Layers,
  Sun,
} from 'lucide-react'
import { addHours, setHours, setMinutes, startOfDay } from 'date-fns'
import { usePlanner } from '../context/PlannerContext'
import { createTask } from '../data/models'
import { fromDateKey, formatDayHeading } from '../lib/dates'
import type { Priority } from '../types'
import { PRIORITY_META } from '../lib/constants'

type WhenOption = 'today' | 'tomorrow' | 'none' | 'preset'

function nextQuarterHour(): Date {
  const date = new Date()
  date.setSeconds(0, 0)
  const minutes = date.getMinutes()
  const next = Math.ceil((minutes + 1) / 15) * 15
  if (next >= 60) {
    date.setHours(date.getHours() + 1, 0, 0, 0)
  } else {
    date.setMinutes(next)
  }
  return date
}

export function QuickAdd() {
  const {
    quickAddOpen,
    quickAddDefaults,
    closeQuickAdd,
    projects,
    openTask,
    notify,
  } = usePlanner()
  const [title, setTitle] = useState('')
  const [projectId, setProjectId] = useState('')
  const [priority, setPriority] = useState<Priority>('medium')
  const [when, setWhen] = useState<WhenOption>('today')
  const [submitting, setSubmitting] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const presetDate = useMemo(
    () => (quickAddDefaults.date ? fromDateKey(quickAddDefaults.date) : null),
    [quickAddDefaults.date],
  )

  useEffect(() => {
    if (!quickAddOpen) return
    setTitle('')
    setProjectId(quickAddDefaults.projectId ?? '')
    setPriority('medium')
    setWhen(presetDate ? 'preset' : 'today')
    setSubmitting(false)
    const timer = window.setTimeout(() => inputRef.current?.focus(), 80)
    return () => window.clearTimeout(timer)
  }, [quickAddOpen, quickAddDefaults.projectId, presetDate])

  useEffect(() => {
    if (!quickAddOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeQuickAdd()
    }
    document.addEventListener('keydown', onKeyDown)
    document.body.classList.add('modal-open')
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.classList.remove('modal-open')
    }
  }, [quickAddOpen, closeQuickAdd])

  if (!quickAddOpen) return null

  const resolveTimes = (): { start_at: string | null; end_at: string | null } => {
    if (when === 'none') return { start_at: null, end_at: null }
    if (when === 'preset' && presetDate) {
      const start = setMinutes(setHours(startOfDay(presetDate), 9), 0)
      return { start_at: start.toISOString(), end_at: addHours(start, 1).toISOString() }
    }
    if (when === 'tomorrow') {
      const start = setMinutes(setHours(startOfDay(addHours(new Date(), 1)), 9), 0)
      return { start_at: start.toISOString(), end_at: addHours(start, 1).toISOString() }
    }
    const start = nextQuarterHour()
    return { start_at: start.toISOString(), end_at: addHours(start, 1).toISOString() }
  }

  const submit = async (event?: FormEvent, openDetail = false) => {
    event?.preventDefault()
    if (!title.trim() || submitting) return
    setSubmitting(true)
    try {
      const times = resolveTimes()
      const task = await createTask({
        title: title.trim(),
        project_id: projectId || null,
        priority,
        ...times,
      })
      closeQuickAdd()
      notify('任务已添加到你的计划', 'success')
      if (openDetail) openTask(task.id)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="modal-layer quick-add-layer" role="presentation">
      <div className="modal-scrim" onClick={closeQuickAdd} />
      <form
        className="quick-add modal-card"
        onSubmit={(event) => void submit(event)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault()
            void submit(undefined, true)
          }
        }}
        role="dialog"
        aria-modal="true"
        aria-label="新建任务"
      >
        <div className="quick-add-top">
          <span className="modal-eyebrow">
            <span className="quick-add-spark" />
            新任务
          </span>
          <div className="quick-add-top-actions">
            <button type="button" className="text-button muted" onClick={closeQuickAdd}>
              取消
              <kbd>Esc</kbd>
            </button>
            <button
              type="submit"
              className="button primary quick-add-mobile-submit"
              disabled={!title.trim() || submitting}
            >
              创建
            </button>
          </div>
        </div>

        <input
          ref={inputRef}
          className="quick-add-input"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="准备做点什么？"
          aria-label="任务标题"
          maxLength={180}
          enterKeyHint="done"
        />

        <div className="quick-add-options">
          <div className="quick-add-field">
            <Layers size={14} />
            <select
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
              aria-label="所属项目"
            >
              <option value="">无项目</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
            <ChevronDown size={12} className="select-chevron" />
          </div>

          <div className="quick-add-field date-field">
            {when === 'none' ? <CalendarDays size={14} /> : <Sun size={14} />}
            <select
              value={when}
              onChange={(event) => setWhen(event.target.value as WhenOption)}
              aria-label="计划时间"
            >
              {presetDate && (
                <option value="preset">{formatDayHeading(presetDate)} 09:00</option>
              )}
              <option value="today">今天</option>
              <option value="tomorrow">明天</option>
              <option value="none">暂不安排</option>
            </select>
            <ChevronDown size={12} className="select-chevron" />
          </div>

          <div className="quick-add-priorities" aria-label="优先级">
            {(['high', 'medium', 'low'] as Priority[]).map((item) => (
              <button
                key={item}
                type="button"
                className={`priority-choice${priority === item ? ' active' : ''}`}
                onClick={() => setPriority(item)}
                title={PRIORITY_META[item].label}
              >
                <span
                  className="priority-choice-dot"
                  style={{ background: PRIORITY_META[item].color }}
                />
                {item === 'high' ? '高' : item === 'medium' ? '中' : '低'}
              </button>
            ))}
          </div>
        </div>

        <div className="quick-add-footer">
          <span className="quick-add-hint">
            <CornerDownLeft size={13} />
            Enter 创建
            <span className="hint-divider">·</span>
            <kbd>⌘ ↵</kbd> 打开详情
          </span>
          <button
            type="submit"
            className="button primary quick-add-submit"
            disabled={!title.trim() || submitting}
          >
            创建任务
            <ArrowRight size={14} />
          </button>
        </div>
      </form>
    </div>
  )
}
