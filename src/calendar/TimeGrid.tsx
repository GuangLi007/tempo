import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { addMinutes, format, isSameDay, startOfDay } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { AlertCircle, Clock3, Flag, Plus } from 'lucide-react'
import type { Project, Task } from '../types'
import { formatTimeRange } from '../lib/dates'
import { rescheduleTask } from '../data/models'
import {
  HOUR_HEIGHT,
  allDayTasksForDay,
  deadlinesForDay,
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

const MIN_HOUR_HEIGHT = 24
const MAX_HOUR_HEIGHT = 180
const LONG_PRESS_MS = 300
const TOUCH_CANCEL_DISTANCE = 10
const SWIPE_DISTANCE = 56
const EDGE_PAGE_DISTANCE = 120
const DAY_WIDTH = 132
const PHONE_GUTTER = 44
const HOUR_HEIGHT_KEY = 'tempo:calendar:hour-height'

function dayKey(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function readStoredHourHeight(): number {
  try {
    const raw = window.localStorage.getItem(HOUR_HEIGHT_KEY)
    const parsed = raw ? Number.parseFloat(raw) : Number.NaN
    if (Number.isFinite(parsed)) {
      return clamp(parsed, MIN_HOUR_HEIGHT, MAX_HOUR_HEIGHT)
    }
  } catch {
    // Private mode or storage disabled: keep the default density.
  }
  return HOUR_HEIGHT
}

export function TimeGrid({
  days,
  tasks,
  projectMap,
  onOpenTask,
  onSelectDay,
  onNavigateDay,
}: {
  days: Date[]
  tasks: Task[]
  projectMap: Map<string, Project>
  onOpenTask: (id: string) => void
  onSelectDay: (day: Date) => void
  /** Only used by the single-day timeline: swipe left/right to change day. */
  onNavigateDay?: (direction: -1 | 1) => void
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const columnsRef = useRef(new Map<string, HTMLDivElement>())
  const dragRef = useRef<DragInternal | null>(null)
  const cleanupRef = useRef<(() => void) | null>(null)
  const pendingScrollRef = useRef<number | null>(null)
  const enterAtRight = useRef(false)
  const widthScaleRef = useRef(1)
  const [dragView, setDragView] = useState<DragView | null>(null)
  const [hourHeight, setHourHeight] = useState(readStoredHourHeight)
  const hourHeightRef = useRef(hourHeight)
  hourHeightRef.current = hourHeight
  const navigateRef = useRef(onNavigateDay)
  navigateRef.current = onNavigateDay
  const multiDayRef = useRef(days.length > 1)
  multiDayRef.current = days.length > 1
  const now = new Date()

  const eventsByDay = useMemo(
    () =>
      days.map((day) => ({
        day,
        events: layoutDayEvents(tasks, day),
        allDay: allDayTasksForDay(tasks, day).filter((task) => !task.due_at || task.status === 'done'),
        deadlines: deadlinesForDay(tasks, day).filter(({ task }) => task.status !== 'done'),
      })),
    [days, tasks],
  )

  useEffect(() => {
    const element = scrollRef.current
    if (!element) return
    // Start around the working day so the schedule is visible immediately.
    element.scrollTop = 7.5 * hourHeightRef.current
    element.scrollLeft = enterAtRight.current ? element.scrollWidth - element.clientWidth : 0
    enterAtRight.current = false
  }, [days[0]?.toISOString(), days.length])

  // Remember the pinch density between visits.
  useEffect(() => {
    try {
      window.localStorage.setItem(HOUR_HEIGHT_KEY, String(hourHeight))
    } catch {
      // Storage disabled: the zoom just will not persist.
    }
  }, [hourHeight])

  // Keep the content under the pinch midpoint stable while the zoom level
  // changes, so the timeline does not jump around.
  useLayoutEffect(() => {
    const element = scrollRef.current
    if (!element || pendingScrollRef.current == null) return
    element.scrollTop = pendingScrollRef.current
    pendingScrollRef.current = null
  }, [hourHeight])

  useEffect(() => {
    const element = scrollRef.current
    if (!element) return

    let pinch: {
      distanceX: number
      distanceY: number
      hourHeight: number
      widthScale: number
      anchorContent: number
      anchorViewport: number
    } | null = null
    let swipe: {
      x: number
      y: number
      startScrollLeft: number
      startMaxScroll: number
      axis?: 'horizontal' | 'vertical'
    } | null = null

    const twoTouches = (event: TouchEvent) =>
      [event.touches[0], event.touches[1]] as const

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        // A second finger means pinch, never a task drag.
        cleanupRef.current?.()
        dragRef.current = null
        document.body.classList.remove('calendar-dragging')
        setDragView(null)
        const [a, b] = twoTouches(event)
        const rect = element.getBoundingClientRect()
        const midY = (a.clientY + b.clientY) / 2 - rect.top
        pinch = {
          distanceX: Math.max(1, Math.abs(a.clientX - b.clientX)),
          distanceY: Math.max(1, Math.abs(a.clientY - b.clientY)),
          hourHeight: hourHeightRef.current,
          widthScale: widthScaleRef.current,
          anchorContent: element.scrollTop + midY,
          anchorViewport: midY,
        }
        swipe = null
      } else if (event.touches.length === 1) {
        const touch = event.touches[0]
        swipe = {
          x: touch.clientX,
          y: touch.clientY,
          startScrollLeft: element.scrollLeft,
          startMaxScroll: Math.max(0, element.scrollWidth - element.clientWidth),
        }
      }
    }

    const onTouchMove = (event: TouchEvent) => {
      const isPinching = event.touches.length === 2
      if (!isPinching) {
        pinch = null
        if (!swipe || !navigateRef.current || event.touches.length !== 1 ||
          document.body.classList.contains('calendar-dragging')) return
        const touch = event.touches[0]
        const dx = touch.clientX - swipe.x
        const dy = touch.clientY - swipe.y
        // Keep vertical scrolling native. Claim horizontal motion before WebView cancels it.
        if (!swipe.axis && Math.hypot(dx, dy) > TOUCH_CANCEL_DISTANCE) {
          swipe.axis = Math.abs(dx) > Math.abs(dy) * 1.4 ? 'horizontal' : 'vertical'
        }
        if (swipe.axis === 'horizontal' && event.cancelable) {
          event.preventDefault()
          element.scrollLeft = swipe.startScrollLeft - dx
        }
        return
      }
      if (!pinch) return
      event.preventDefault()
      const [a, b] = twoTouches(event)
      const distanceX = Math.max(1, Math.abs(a.clientX - b.clientX))
      const distanceY = Math.max(1, Math.abs(a.clientY - b.clientY))
      const next = clamp(
        pinch.hourHeight * (distanceY / pinch.distanceY),
        MIN_HOUR_HEIGHT,
        MAX_HOUR_HEIGHT,
      )
      const widthScale = clamp(pinch.widthScale * (distanceX / pinch.distanceX), 0.35, 2.5)
      widthScaleRef.current = widthScale
      element.style.setProperty('--timeline-content-width', `${PHONE_GUTTER + element.querySelectorAll('.time-column').length * DAY_WIDTH * widthScale}px`)
      pendingScrollRef.current =
        pinch.anchorContent * (next / pinch.hourHeight) - pinch.anchorViewport
      setHourHeight(next)
    }

    const onTouchEnd = (event: TouchEvent) => {
      if (event.touches.length > 0) return
      if (pinch) {
        pinch = null
        swipe = null
        return
      }
      if (!swipe) return
      const touch = event.changedTouches[0]
      const deltaX = touch.clientX - swipe.x
      const deltaY = touch.clientY - swipe.y
      const navigate = navigateRef.current
      if (dragRef.current) return
      if (multiDayRef.current) {
        const startedAtLeftEdge = swipe.startScrollLeft <= 2
        const startedAtRightEdge =
          swipe.startMaxScroll - swipe.startScrollLeft <= 2
        if (
          navigate &&
          ((startedAtLeftEdge && deltaX > EDGE_PAGE_DISTANCE) ||
            (startedAtRightEdge && deltaX < -EDGE_PAGE_DISTANCE)) &&
          Math.abs(deltaX) > Math.abs(deltaY) * 1.4
        ) {
          enterAtRight.current = deltaX > 0
          navigate(deltaX > 0 ? -1 : 1)
        }
        swipe = null
        return
      }
      swipe = null
      if (
        Math.abs(deltaX) > SWIPE_DISTANCE &&
        Math.abs(deltaX) > Math.abs(deltaY) * 1.4
      ) {
        navigate?.(deltaX > 0 ? -1 : 1)
      }
    }

    const resetTouches = () => {
      pinch = null
      swipe = null
    }

    element.addEventListener('touchstart', onTouchStart, { passive: true })
    element.addEventListener('touchmove', onTouchMove, { passive: false })
    element.addEventListener('touchend', onTouchEnd)
    element.addEventListener('touchcancel', resetTouches)

    return () => {
      element.removeEventListener('touchstart', onTouchStart)
      element.removeEventListener('touchmove', onTouchMove)
      element.removeEventListener('touchend', onTouchEnd)
      element.removeEventListener('touchcancel', resetTouches)
    }
  }, [])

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

  const beginPress = (
    event: React.PointerEvent,
    task: Task,
    mode: DragMode,
  ) => {
    if (event.button !== 0) return
    const start = taskStartDate(task)
    if (!start) return
    const end = taskEndDate(task)
    const duration = Math.max(15, (end.getTime() - start.getTime()) / 60_000)
    const isMouse = event.pointerType === 'mouse'
    if (isMouse) event.preventDefault()

    const drag: DragInternal = {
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
    dragRef.current = drag

    let activated = false
    let cancelled = false
    let timer: number | null = null

    const activate = () => {
      if (activated || cancelled) return
      activated = true
      document.body.classList.add('calendar-dragging')
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(8)
      }
    }

    const blockTouchScroll = (touchEvent: TouchEvent) => {
      if (activated && !cancelled) touchEvent.preventDefault()
    }

    // Touch drags need a long press first, otherwise the finger is trying to
    // scroll the grid. Mouse drags stay immediate once the pointer moves.
    if (!isMouse) {
      timer = window.setTimeout(activate, LONG_PRESS_MS)
      window.addEventListener('touchmove', blockTouchScroll, { passive: false })
    }

    const onMove = (moveEvent: PointerEvent) => {
      if (dragRef.current !== drag || cancelled) return
      const deltaX = moveEvent.clientX - drag.originX
      const deltaY = moveEvent.clientY - drag.originY
      const distance = Math.hypot(deltaX, deltaY)

      if (!activated) {
        if (isMouse && distance > 4) {
          activate()
        } else if (!isMouse && distance > TOUCH_CANCEL_DISTANCE) {
          // The finger is scrolling, not holding. Give the gesture back.
          cancelled = true
          if (timer != null) window.clearTimeout(timer)
          cleanup()
          if (dragRef.current === drag) dragRef.current = null
          return
        } else {
          return
        }
      }

      if (!drag.moved && distance < 3) return
      drag.moved = true
      moveEvent.preventDefault()

      const currentHourHeight = hourHeightRef.current
      const isMove = drag.mode === 'move'
      const targetDay = isMove ? targetDayFromX(moveEvent.clientX) : startOfDay(drag.start)
      if (targetDay) drag.targetDay = targetDay
      const baseDay = drag.targetDay ?? startOfDay(drag.start)

      const steps = Math.round((deltaY / currentHourHeight) * 4)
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

    const cleanup = () => {
      if (timer != null) window.clearTimeout(timer)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('touchmove', blockTouchScroll)
      cleanupRef.current = null
    }

    const finish = () => {
      if (cancelled) return
      const wasActivated = activated
      const wasMoved = drag.moved
      cleanup()
      document.body.classList.remove('calendar-dragging')
      setDragView(null)
      if (dragRef.current === drag) dragRef.current = null
      if (!wasActivated || !wasMoved) {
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
      if (dragRef.current === drag) dragRef.current = null
    }

    cleanupRef.current?.()
    cleanupRef.current = cleanup
    window.addEventListener('pointermove', onMove, { passive: false })
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', cancel)
  }

  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const canvasStyle = { '--hour-height': `${hourHeight}px` } as React.CSSProperties
  const timelineStyle = {
    '--timeline-day-count': days.length,
    '--timeline-content-width': `${PHONE_GUTTER + days.length * DAY_WIDTH * widthScaleRef.current}px`,
  } as React.CSSProperties

  return (
    <div
      className={`timegrid${
        days.length === 1
          ? ' timegrid-single'
          : ` timegrid-multi timegrid-count-${days.length}`
      }`}
    >
      <div
        className="timegrid-scroll"
        ref={scrollRef}
        style={timelineStyle}
      >
        <div className="timegrid-canvas" style={canvasStyle}>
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
                      {days.length > 1
                        ? format(day, 'EEE', { locale: zhCN }).replace('周', '')
                        : format(day, 'EEE', { locale: zhCN })}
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
              {eventsByDay.map(({ day, allDay, deadlines }) => (
                <div key={day.toISOString()} className="all-day-cell">
                  {allDay.filter((task) => task.start_at).map((task) => {
                    const project = task.project_id
                      ? projectMap.get(task.project_id)
                      : null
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
                  {deadlines.filter(({ task }) => !task.start_at).map(({ task }) => (
                    <button
                      type="button"
                      key={`deadline-${task.id}`}
                      className={`deadline-all-day${task.status === 'done' ? ' done' : ''}`}
                      onClick={() => onOpenTask(task.id)}
                      aria-label={`${task.title}，截止日期 ${format(new Date(task.due_at!), 'M 月 d 日')}`}
                    >
                      <Flag size={11} />
                      <strong>截止</strong>
                      <span>{task.title}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>

          <div className="timegrid-body" style={{ height: hourHeight * 24 }}>
            <div className="timegrid-gutter" aria-hidden="true">
              {Array.from({ length: 24 }, (_, hour) => (
                <div
                  key={hour}
                  className="timegrid-hour-label"
                  style={{ top: hour * hourHeight }}
                >
                  {hour === 0 ? '' : `${String(hour).padStart(2, '0')}:00`}
                </div>
              ))}
            </div>

            <div className="timegrid-columns">
              {eventsByDay.map(({ day, events, deadlines }) => {
                const key = dayKey(day)
                const today = isSameDay(day, now)
                const isTarget =
                  dragView?.targetDayKey === key && dragView.mode === 'move'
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
                        style={{ top: (nowMinutes / 60) * hourHeight }}
                      >
                        <span className="now-dot" />
                      </div>
                    )}
                    {events.map(
                      ({ task, startMinutes, endMinutes, lane, columns, span, conflict }) => {
                        const project = task.project_id
                          ? projectMap.get(task.project_id)
                          : null
                        const top = (startMinutes / 60) * hourHeight
                        const height = Math.max(
                          ((endMinutes - startMinutes) / 60) * hourHeight,
                          22,
                        )
                        const isDragging =
                          dragView?.title === task.title &&
                          dragRef.current?.task.id === task.id
                        return (
                          <div
                            key={task.id}
                            className={`time-event status-${task.status}${conflict ? ' has-conflict' : ''}${isDragging ? ' is-dragging' : ''}`}
                            style={
                              {
                                top,
                                height,
                                left: `calc(${(lane / columns) * 100}% + 3px)`,
                                width: `calc(${(span / columns) * 100}% - 6px)`,
                                '--event-color': project?.color ?? '#8b8cf0',
                              } as React.CSSProperties
                            }
                            onPointerDown={(event) => beginPress(event, task, 'move')}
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
                              onPointerDown={(event) =>
                                beginPress(event, task, 'resize')
                              }
                              aria-hidden="true"
                            />
                          </div>
                        )
                      },
                    )}
                    {deadlines.map(({ task, minutes }) => {
                      const project = task.project_id ? projectMap.get(task.project_id) : null
                      return (
                        <button
                          type="button"
                          key={`deadline-${task.id}`}
                          className={`deadline-line${task.status === 'done' ? ' done' : ''}`}
                          style={{ top: (minutes / 60) * hourHeight, '--deadline-color': project?.color ?? 'var(--red)' } as React.CSSProperties}
                          onClick={() => onOpenTask(task.id)}
                          aria-label={`${task.title}，截止 ${format(new Date(task.due_at!), 'HH:mm')}`}
                          title={`${task.title} · 截止 ${format(new Date(task.due_at!), 'HH:mm')}`}
                        >
                          <span className="deadline-line-rule" />
                          <span className="deadline-line-label"><Flag size={11} /> {format(new Date(task.due_at!), 'HH:mm')} · {task.title} 截止</span>
                        </button>
                      )
                    })}
                  </div>
                )
              })}
            </div>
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
