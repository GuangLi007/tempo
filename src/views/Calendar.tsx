import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isValid,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { AlertTriangle, ChevronLeft, ChevronRight, Move } from 'lucide-react'
import { usePlanner } from '../context/PlannerContext'
import { fromDateKey, isTaskOnDay } from '../lib/dates'
import { countConflicts } from '../calendar/calendarUtils'
import { TimeGrid } from '../calendar/TimeGrid'
import { MonthView } from '../calendar/MonthView'
import { AgendaList } from '../calendar/AgendaList'

type CalendarView = 'list' | 'timeline' | 'overview' | 'week' | 'month'
type TimelineSpan = 1 | 3 | 7

const MOBILE_MODES: Array<{ id: CalendarView; label: string }> = [
  { id: 'list', label: '列表' },
  { id: 'timeline', label: '时间轴' },
  { id: 'overview', label: '总览' },
]

const TIMELINE_SPANS: Array<{ value: TimelineSpan; label: string }> = [
  { value: 1, label: '日' },
  { value: 3, label: '3 天' },
  { value: 7, label: '周' },
]

const DESKTOP_MODES: Array<{ id: CalendarView; label: string }> = [
  { id: 'week', label: '周' },
  { id: 'month', label: '月' },
]

function normalizeView(raw: string | null): CalendarView | null {
  if (raw === 'day' || raw === 'timeline') return 'timeline'
  if (raw === 'list') return 'list'
  if (raw === 'overview') return 'overview'
  if (raw === 'week') return 'week'
  if (raw === 'month') return 'month'
  return null
}

// Phones and touch tablets (including landscape tablets wider than 1024px)
// share the compact shell: bottom tabs, drawer, and list / timeline / overview
// calendar modes.
const COMPACT_SHELL_QUERY = '(max-width: 1024px), (pointer: coarse)'

function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia(COMPACT_SHELL_QUERY).matches,
  )
  useEffect(() => {
    const query = window.matchMedia(COMPACT_SHELL_QUERY)
    const update = () => setMobile(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return mobile
}

export function Calendar() {
  const { tasks, projectMap, openTask } = usePlanner()
  const [searchParams, setSearchParams] = useSearchParams()
  const isMobile = useIsMobile()
  const modes = isMobile ? MOBILE_MODES : DESKTOP_MODES

  const requestedView = normalizeView(searchParams.get('view'))
  const view: CalendarView =
    requestedView && modes.some((mode) => mode.id === requestedView)
      ? requestedView
      : modes[0].id

  const rawDate = searchParams.get('date')
  const parsed = rawDate ? fromDateKey(rawDate) : new Date()
  const anchor = isValid(parsed) ? parsed : new Date()

  const rawSpan = Number(searchParams.get('span'))
  const legacyDay = searchParams.get('view') === 'day'
  const span: TimelineSpan =
    rawSpan === 1 || rawSpan === 7
      ? rawSpan
      : rawSpan === 3
        ? 3
        : legacyDay
          ? 1
          : 3

  const days = useMemo(() => {
    if (view === 'timeline') {
      if (!isMobile || span === 1) return [anchor]
      const start =
        span === 7 ? startOfWeek(anchor, { weekStartsOn: 1 }) : startOfDay(anchor)
      return eachDayOfInterval({ start, end: addDays(start, span - 1) })
    }
    if (view === 'list') {
      const start = startOfDay(anchor)
      return eachDayOfInterval({ start, end: addDays(start, 29) })
    }
    if (view === 'week') {
      const start = startOfWeek(anchor, { weekStartsOn: 1 })
      return eachDayOfInterval({ start, end: addDays(start, 6) })
    }
    const start = startOfWeek(startOfMonth(anchor), { weekStartsOn: 1 })
    const end = endOfWeek(endOfMonth(anchor), { weekStartsOn: 1 })
    return eachDayOfInterval({ start, end })
  }, [anchor, isMobile, span, view])

  const visibleTasks = tasks.filter((task) =>
    days.some((day) => isTaskOnDay(task, day)),
  )
  const conflictCount = countConflicts(tasks, days)

  const title = useMemo(() => {
    if (view === 'timeline') {
      if (span === 1) return format(anchor, 'M 月 d 日 · EEEE', { locale: zhCN })
      const start = days[0]
      const end = days[days.length - 1]
      if (isSameMonth(start, end)) {
        return `${format(start, 'M 月 d 日')} – ${format(end, 'd 日')}`
      }
      return `${format(start, 'M 月 d 日')} – ${format(end, 'M 月 d 日')}`
    }
    if (view === 'month' || view === 'overview' || view === 'list') {
      return format(anchor, 'yyyy 年 M 月', { locale: zhCN })
    }
    const start = startOfWeek(anchor, { weekStartsOn: 1 })
    const end = addDays(start, 6)
    if (isSameMonth(start, end)) {
      return `${format(start, 'yyyy 年 M 月 d 日')} – ${format(end, 'd 日')}`
    }
    return `${format(start, 'yyyy 年 M 月 d 日')} – ${format(end, 'M 月 d 日')}`
  }, [anchor, days, isSameMonth, span, view])

  const updateParams = (next: { view?: CalendarView; date?: Date; span?: TimelineSpan }) => {
    const params = new URLSearchParams(searchParams)
    params.set('view', next.view ?? view)
    if (next.date) params.set('date', format(next.date, 'yyyy-MM-dd'))
    if (next.span != null) params.set('span', String(next.span))
    setSearchParams(params, { replace: true })
  }

  const openDay = (day: Date) => {
    updateParams({
      view: isMobile ? 'timeline' : 'week',
      date: day,
      span: isMobile ? 1 : undefined,
    })
  }

  const selectDay = (day: Date) => {
    if (isMobile && view === 'timeline' && span !== 1) {
      updateParams({ view: 'timeline', date: day, span: 1 })
      return
    }
    updateParams({ date: day })
  }

  const navigate = (direction: -1 | 1) => {
    const date =
      view === 'timeline'
        ? addDays(anchor, direction * span)
        : view === 'week'
          ? addDays(anchor, direction * 7)
          : view === 'list'
            ? addDays(anchor, direction * 14)
            : addMonths(anchor, direction)
    updateParams({ date })
  }

  const swipeStart = useRef<{ x: number; y: number } | null>(null)
  const onMonthTouchStart = (event: React.TouchEvent) => {
    if (event.touches.length !== 1) {
      swipeStart.current = null
      return
    }
    const touch = event.touches[0]
    swipeStart.current = { x: touch.clientX, y: touch.clientY }
  }
  const onMonthTouchEnd = (event: React.TouchEvent) => {
    const start = swipeStart.current
    swipeStart.current = null
    if (!start) return
    const touch = event.changedTouches[0]
    const deltaX = touch.clientX - start.x
    const deltaY = touch.clientY - start.y
    if (
      Math.abs(deltaX) > 56 &&
      Math.abs(deltaX) > Math.abs(deltaY) * 1.4
    ) {
      navigate(deltaX > 0 ? -1 : 1)
    }
  }

  return (
    <div className="page calendar-page">
      <header className="calendar-toolbar">
        <div className="calendar-title-block">
          <div className="eyebrow">日历</div>
          <div className="calendar-title-row">
            <button
              type="button"
              className="calendar-step"
              onClick={() => navigate(-1)}
              aria-label="上一时间段"
            >
              <ChevronLeft size={15} />
            </button>
            <h1>{title}</h1>
            <button
              type="button"
              className="calendar-step"
              onClick={() => navigate(1)}
              aria-label="下一时间段"
            >
              <ChevronRight size={15} />
            </button>
          </div>
          <div className="calendar-meta">
            <span>{visibleTasks.length} 项安排</span>
            <span className="meta-separator">·</span>
            {conflictCount > 0 ? (
              <span className="calendar-conflict-meta">
                <AlertTriangle size={12} />
                {conflictCount} 处时间冲突
              </span>
            ) : (
              <span>时间安排清晰</span>
            )}
          </div>
        </div>

        <div className="calendar-modes" role="tablist" aria-label="日历视图">
          {modes.map((mode) => (
            <button
              key={mode.id}
              type="button"
              role="tab"
              aria-selected={view === mode.id}
              className={view === mode.id ? 'active' : ''}
              onClick={() => updateParams({ view: mode.id })}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </header>

      {isMobile && view === 'timeline' && (
        <div className="calendar-range" role="group" aria-label="时间轴显示范围">
          <button
            type="button"
            className="range-step"
            onClick={() => navigate(-1)}
            aria-label="上一段时间"
          >
            <ChevronLeft size={15} />
          </button>
          <div className="range-options">
            {TIMELINE_SPANS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={span === option.value ? 'active' : ''}
                aria-pressed={span === option.value}
                onClick={() => updateParams({ span: option.value })}
              >
                {option.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="range-step"
            onClick={() => navigate(1)}
            aria-label="下一段时间"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      )}

      {view === 'list' ? (
        <AgendaList
          start={anchor}
          tasks={tasks}
          projectMap={projectMap}
          onOpenTask={openTask}
          onOpenDay={openDay}
        />
      ) : view === 'overview' || view === 'month' ? (
        <div
          className="calendar-swipe-area"
          onTouchStart={onMonthTouchStart}
          onTouchEnd={onMonthTouchEnd}
        >
          <MonthView
            days={days}
            anchor={anchor}
            tasks={tasks}
            projectMap={projectMap}
            onOpenTask={openTask}
            onOpenDay={openDay}
          />
        </div>
      ) : view === 'timeline' ? (
        <TimeGrid
          days={days}
          tasks={tasks}
          projectMap={projectMap}
          onOpenTask={openTask}
          onSelectDay={selectDay}
          onNavigateDay={(direction) => navigate(direction)}
        />
      ) : (
        <TimeGrid
          days={days}
          tasks={tasks}
          projectMap={projectMap}
          onOpenTask={openTask}
          onSelectDay={selectDay}
        />
      )}

      <div className="calendar-footer">
        <span className="calendar-drag-hint">
          <Move size={12} />
          {isMobile ? '长按任务后拖动调整时间' : '拖动任务调整时间'}
          {view === 'week' && <span>· 拖动底部边缘调整时长</span>}
        </span>
        <div className="calendar-legend">
          {projectMap.size > 0 &&
            Array.from(projectMap.values())
              .slice(0, 4)
              .map((project) => (
                <span key={project.id} className="legend-item">
                  <span className="project-dot" style={{ background: project.color }} />
                  {project.name}
                </span>
              ))}
        </div>
      </div>
    </div>
  )
}
