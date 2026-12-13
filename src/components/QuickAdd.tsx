import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  ChevronDown,
  CornerDownLeft,
  Layers,
  Sparkles,
} from 'lucide-react'
import { addHours, format } from 'date-fns'
import { usePlanner } from '../context/PlannerContext'
import { createTask } from '../data/models'
import { deadlineFromDate } from '../lib/dates'
import type { Priority } from '../types'
import { PRIORITY_META } from '../lib/constants'

type CreationMode = 'ai' | 'task' | 'deadline'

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
    openAi,
    projects,
    openTask,
    notify,
  } = usePlanner()
  const [title, setTitle] = useState('')
  const [deadlineDate, setDeadlineDate] = useState('')
  const [deadlineTime, setDeadlineTime] = useState('')
  const [projectId, setProjectId] = useState('')
  const [priority, setPriority] = useState<Priority>('medium')
  const [mode, setMode] = useState<CreationMode>('ai')
  const [scheduled, setScheduled] = useState(false)
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const presetDate = quickAddDefaults.date

  useEffect(() => {
    if (!quickAddOpen) return
    setTitle('')
    setDeadlineDate('')
    setDeadlineTime('')
    setProjectId(quickAddDefaults.projectId ?? '')
    setPriority('medium')
    setMode(presetDate ? 'task' : 'ai')
    setScheduled(Boolean(presetDate))
    const start = presetDate ? new Date(`${presetDate}T09:00`) : nextQuarterHour()
    setStartTime(format(start, "yyyy-MM-dd'T'HH:mm"))
    setEndTime(format(addHours(start, 1), "yyyy-MM-dd'T'HH:mm"))
    setSubmitting(false)
  }, [quickAddOpen, quickAddDefaults.projectId, presetDate])

  useEffect(() => {
    if (!quickAddOpen || mode === 'ai') return
    const timer = window.setTimeout(() => inputRef.current?.focus(), 80)
    return () => window.clearTimeout(timer)
  }, [quickAddOpen, mode])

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

  const isDeadline = mode === 'deadline'
  const canSubmit = mode !== 'ai' && Boolean(title.trim()) && (!isDeadline || Boolean(deadlineDate)) && !submitting

  const submit = async (event?: FormEvent, openDetail = false) => {
    event?.preventDefault()
    if (!canSubmit) return
    const start = new Date(startTime)
    const end = new Date(endTime)
    if (scheduled && !(end > start)) {
      notify('请选择开始和结束时间，结束须晚于开始', 'error')
      return
    }
    setSubmitting(true)
    try {
      const task = await createTask({
        title: title.trim(),
        project_id: projectId || null,
        priority,
        due_at: isDeadline && deadlineDate
          ? deadlineTime
            ? new Date(`${deadlineDate}T${deadlineTime}`).toISOString()
            : deadlineFromDate(deadlineDate)
          : null,
        start_at: scheduled ? start.toISOString() : null,
        end_at: scheduled ? end.toISOString() : null,
      })
      closeQuickAdd()
      notify('任务已添加到你的计划', 'success')
      if (openDetail) openTask(task.id)
    } catch {
      notify('创建失败，请重试', 'error')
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
          if (mode !== 'ai' && event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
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
              <kbd className="quick-add-escape-hint">Esc</kbd>
            </button>
            <button
              type="submit"
              className="button primary quick-add-mobile-submit"
               disabled={!canSubmit}
               hidden={mode === 'ai'}
            >
              创建
            </button>
          </div>
        </div>

        <div className="quick-add-modes" role="group" aria-label="新建方式">
          {([['ai', 'AI 规划'], ['task', '待办任务'], ['deadline', '截止事项']] as const).map(([value, label]) => (
            <button key={value} type="button" className={`button ${mode === value ? 'primary' : 'secondary'}`} aria-pressed={mode === value} onClick={() => setMode(value)}>{label}</button>
          ))}
        </div>
        {mode === 'ai' ? (
          <button type="button" className="button primary quick-add-ai" onClick={openAi}>
            <Sparkles size={16} /> AI 帮我安排
          </button>
        ) : <>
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

        {isDeadline && <div className="quick-add-options">
          <label className="quick-add-field">
            截止日期
            <input type="date" value={deadlineDate} onChange={(event) => setDeadlineDate(event.target.value)} />
          </label>
          {deadlineDate && (
            <label className="quick-add-field">
              截止时刻（选填）
              <input type="time" value={deadlineTime} onChange={(event) => setDeadlineTime(event.target.value)} />
            </label>
          )}
        </div>}
        <div className="quick-add-options">
          <label><input type="checkbox" checked={scheduled} onChange={(event) => setScheduled(event.target.checked)} /> 设置执行时段</label>
          {scheduled && (
            <div className="quick-add-times">
              <label>开始时间<input type="datetime-local" required value={startTime} onChange={(event) => setStartTime(event.target.value)} /></label>
              <label>结束时间<input type="datetime-local" required value={endTime} onChange={(event) => setEndTime(event.target.value)} /></label>
            </div>
          )}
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
            disabled={!canSubmit}
          >
            创建任务
            <ArrowRight size={14} />
          </button>
        </div>
        </>}
      </form>
    </div>
  )
}
