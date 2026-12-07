import { useEffect, useMemo, useRef, useState } from 'react'
import { addMinutes, format, isSameDay, startOfDay } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { AlertCircle, Clock3, Plus } from 'lucide-react'
import type { Project, Task } from '../types'
import { formatTimeRange } from '../lib/dates'
import { rescheduleTask } from '../data/models'
import {
  HOUR_HEIGHT,
  allDayTasksForDay,
  layoutDayEvents,
  taskEndDate,
  taskStartDate,
} from './calendarUtils'

type DragMode = 'move' | 'resize'

interface DragInternal {
  task: Task
  mode: DragMode
  start: Date
  end: Date
  duration: number
  originX: number
  originY: number
  moved: boolean
  targetDay: Date | null
  nextStart: Date | null
  nextEnd: Date | null
}

interface DragView {
  title: string
  startLabel: string
  endLabel: string
  x: number
  y: number
  mode: DragMode
  targetDayKey: string | null
}

function dayKey(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

export function TimeGrid({
  days,
  tasks,
  projectMap,
  onOpenTask,
  onSelectDay,
}: {
  days: Date[]
  tasks: Task[]
  projectMap: Map<string, Project>
  onOpenTask: (id: string) => void
  onSelectDay: (day: Date) => void
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const columnsRef = useRef(new Map<string, HTMLDivElement>())
  const dragRef = useRef<DragInternal | null>(null)
  const cleanupRef = useRef<(() => void) | null>(null)
  const [dragView, setDragView] = useState<DragView | null>(null)
  const now = new Date()

  const eventsByDay = useMemo(
    () =>
      days.map((day) => ({
        day,
        events: layoutDayEvents(tasks, day),
        allDay: allDayTasksForDay(tasks, day),
      })),
    [days, tasks],
  )

  useEffect(() => {
    const element = scrollRef.current
    if (!element) return
    // Start around the working day so the schedule is visible immediately.
    element.scrollTop = 7.5 * HOUR_HEIGHT
  }, [days[0]?.toISOString()])

  useEffect(() => {
    return () => {
      cleanupRef.current?.()
      document.body.classList.remove('calendar-dragging')
    }
  }, [])

  const targetDayFromX = (clientX: number): Date | null => {
    for (const [key, element] of columnsRef.current.entries()) {
      const rect = element.getBoundingClientRect()
      if (clientX >= rect.left && clientX <= rect.right) {
        return new Date(`${key}T00:00:00`)
      }
    }
    return null
  }

  const beginDrag = (
    event: React.PointerEvent,
    task: Task,
    mode: DragMode,
  ) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    const start = taskStartDate(task)
    if (!start) return
    const end = taskEndDate(task)
    const duration = Math.max(15, (end.getTime() - start.getTime()) / 60_000)
    dragRef.current = {
      task,
      mode,
      start,
      end,
      duration,
      originX: event.clientX,
      originY: event.clientY,
      moved: false,
      targetDay: startOfDay(start),
      nextStart: start,
      nextEnd: end,
    }

    const onMove = (moveEvent: PointerEvent) => {
      const drag = dragRef.current
      if (!drag) return
      const deltaX = moveEvent.clientX - drag.originX
      const deltaY = moveEvent.clientY - drag.originY
      if (!drag.moved && Math.hypot(deltaX, deltaY) < 4) return
      if (!drag.moved) {
        drag.moved = true
        document.body.classList.add('calendar-dragging')
      }
      moveEvent.preventDefault()

      const isMove = drag.mode === 'move'
      const targetDay = isMove ? targetDayFromX(moveEvent.clientX) : startOfDay(drag.start)
      if (targetDay) drag.targetDay = targetDay
      const baseDay = drag.targetDay ?? startOfDay(drag.start)

      const steps = Math.round((deltaY / HOUR_HEIGHT) * 4)
      const deltaMinutes = steps * 15

      if (drag.mode === 'move') {
        let nextStart = new Date(baseDay)
        nextStart.setHours(drag.start.getHours(), drag.start.getMinutes(), 0, 0)
        nextStart = addMinutes(nextStart, deltaMinutes)
        const dayStart = startOfDay(baseDay)
        const dayEnd = new Date(dayStart)
        dayEnd.setDate(dayEnd.getDate() + 1)
        if (nextStart < dayStart) nextStart = dayStart
        const latest = addMinutes(dayEnd, -drag.duration)
        if (nextStart > latest) nextStart = latest
        drag.nextStart = nextStart
        drag.nextEnd = addMinutes(nextStart, drag.duration)
      } else {
        const base = new Date(baseDay)
        base.setHours(drag.end.getHours(), drag.end.getMinutes(), 0, 0)
        let nextEnd = addMinutes(base, deltaMinutes)
        const minEnd = addMinutes(drag.start, 15)
        const dayEnd = new Date(startOfDay(drag.start))
        dayEnd.setDate(dayEnd.getDate() + 1)
        if (nextEnd < minEnd) nextEnd = minEnd
        if (nextEnd > dayEnd) nextEnd = dayEnd
        drag.nextEnd = nextEnd
        drag.nextStart = drag.start
      }

      setDragView({
        title: drag.task.title,
        startLabel: drag.nextStart ? format(drag.nextStart, 'HH:mm') : '',
        endLabel: drag.nextEnd ? format(drag.nextEnd, 'HH:mm') : '',
        x: moveEvent.clientX,
        y: moveEvent.clientY,
        mode: drag.mode,
        targetDayKey: dayKey(baseDay),
      })
    }

    const finish = () => {
      const drag = dragRef.current
      cleanup()
      document.body.classList.remove('calendar-dragging')
      setDragView(null)
      dragRef.current = null
      if (!drag) return
      if (!drag.moved) {
        onOpenTask(drag.task.id)
        return
      }
      if (drag.nextStart && drag.nextEnd) {
        void rescheduleTask(drag.task.id, drag.nextStart, drag.nextEnd)
      }
    }

    const cancel = () => {
      cleanup()
      document.body.classList.remove('calendar-dragging')
      setDragView(null)
      dragRef.current = null
    }

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', cancel)
      cleanupRef.current = null
    }

    cleanupRef.current?.()
    cleanupRef.current = cleanup
    window.addEventListener('pointermove', onMove, { passive: false })
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', cancel)
  }

  const nowMinutes = now.getHours() * 60 + now.getMinutes()

  return (
    <div className={`timegrid${days.length === 1 ? ' timegrid-single' : ''}`}>
      <div className="timegrid-header">
        <div className="timegrid-gutter-header" />
        <div className="timegrid-day-heads">
          {days.map((day) => {
            const today = isSameDay(day, now)
            return (
              <button
                type="button"
                key={day.toISOString()}
                className={`timegrid-day-head${today ? ' today' : ''}`}
                onClick={() => onSelectDay(day)}
                title="查看这一天"
              >
                <span className="timegrid-weekday">
                  {format(day, 'EEE', { locale: zhCN }).replace('周', '')}
                </span>
                <span className="timegrid-daynumber">{format(day, 'd')}</span>
                <span className="timegrid-month">{format(day, 'M 月')}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="timegrid-all-day">
        <div className="timegrid-gutter-label">全天</div>
        <div className="timegrid-all-day-columns">
          {eventsByDay.map(({ day, allDay }) => (
            <div key={day.toISOString()} className="all-day-cell">
              {allDay.map((task) => {
                const project = task.project_id ? projectMap.get(task.project_id) : null
                return (
                  <button
                    type="button"
                    key={task.id}
                    className={`all-day-chip${task.status === 'done' ? ' done' : ''}`}
                    onClick={() => onOpenTask(task.id)}
                    style={{
                      '--event-color': project?.color ?? 'var(--text-tertiary)',
                    } as React.CSSProperties}
                  >
                    <span className="all-day-dot" />
                    <span>{task.title}</span>
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="timegrid-scroll" ref={scrollRef}>
        <div
          className="timegrid-body"
          style={{ height: HOUR_HEIGHT * 24 }}
        >
          <div className="timegrid-gutter" aria-hidden="true">
            {Array.from({ length: 24 }, (_, hour) => (
              <div
                key={hour}
                className="timegrid-hour-label"
                style={{ top: hour * HOUR_HEIGHT }}
              >
                {hour === 0 ? '' : `${String(hour).padStart(2, '0')}:00`}
              </div>
            ))}
          </div>

          <div className="timegrid-columns">
            {eventsByDay.map(({ day, events }) => {
              const key = dayKey(day)
              const today = isSameDay(day, now)
              const isTarget = dragView?.targetDayKey === key && dragView.mode === 'move'
              return (
                <div
                  key={key}
                  ref={(element) => {
                    if (element) columnsRef.current.set(key, element)
                    else columnsRef.current.delete(key)
                  }}
                  className={`time-column${today ? ' today' : ''}${isTarget ? ' drag-target' : ''}`}
                >
                  {today && (
                    <div
                      className="now-line"
                      style={{ top: (nowMinutes / 60) * HOUR_HEIGHT }}
                    >
                      <span className="now-dot" />
                    </div>
                  )}
                  {events.map(({ task, startMinutes, endMinutes, lane, columns, conflict }) => {
                    const project = task.project_id ? projectMap.get(task.project_id) : null
                    const top = (startMinutes / 60) * HOUR_HEIGHT
                    const height = Math.max(
                      ((endMinutes - startMinutes) / 60) * HOUR_HEIGHT,
                      22,
                    )
                    const isDragging = dragView?.title === task.title && dragRef.current?.task.id === task.id
                    return (
                      <div
                        key={task.id}
                        className={`time-event status-${task.status}${conflict ? ' has-conflict' : ''}${isDragging ? ' is-dragging' : ''}`}
                        style={
                          {
                            top,
                            height,
                            left: `calc(${(lane / columns) * 100}% + 3px)`,
                            width: `calc(${100 / columns}% - 6px)`,
                            '--event-color': project?.color ?? '#8b8cf0',
                          } as React.CSSProperties
                        }
                        onPointerDown={(event) => beginDrag(event, task, 'move')}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') onOpenTask(task.id)
                        }}
                        role="button"
                        tabIndex={0}
                        aria-label={`${task.title}，${formatTimeRange(task.start_at, task.end_at)}`}
                      >
                        <div className="time-event-content">
                          <span className="time-event-title">{task.title}</span>
                          {height > 34 && (
                            <span className="time-event-time">
                              {formatTimeRange(task.start_at, task.end_at)}
                            </span>
                          )}
                        </div>
                        {conflict && (
                          <span className="event-conflict" title="时间冲突">
                            <AlertCircle size={11} />
                          </span>
                        )}
                        <span
                          className="event-resize-handle"
                          onPointerDown={(event) => beginDrag(event, task, 'resize')}
                          aria-hidden="true"
                        />
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {dragView && (
        <div
          className="calendar-drag-ghost"
          style={{ left: dragView.x + 16, top: dragView.y + 18 }}
        >
          <span className="drag-ghost-icon">
            {dragView.mode === 'resize' ? <Clock3 size={12} /> : <Plus size={12} />}
          </span>
          <span className="drag-ghost-time">
            {dragView.startLabel} – {dragView.endLabel}
          </span>
          <span className="drag-ghost-title">{dragView.title}</span>
        </div>
      )}
    </div>
  )
}
