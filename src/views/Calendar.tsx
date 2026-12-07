import { useMemo } from 'react'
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
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { zhCN } from 'date-fns/locale'
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Move,
  Plus,
} from 'lucide-react'
import { usePlanner } from '../context/PlannerContext'
import { fromDateKey, isTaskOnDay } from '../lib/dates'
import { countConflicts } from '../calendar/calendarUtils'
import { TimeGrid } from '../calendar/TimeGrid'
import { MonthView } from '../calendar/MonthView'
import { DayAgenda } from '../calendar/DayAgenda'

type CalendarView = 'day' | 'week' | 'month'

const VIEW_LABELS: Record<CalendarView, string> = {
  day: '日',
  week: '周',
  month: '月',
}

export function Calendar() {
  const { tasks, projectMap, openTask, openQuickAdd } = usePlanner()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawView = searchParams.get('view')
  const defaultView: CalendarView =
    typeof window !== 'undefined' && window.innerWidth <= 800 ? 'day' : 'week'
  const view: CalendarView =
    rawView === 'day' || rawView === 'month' || rawView === 'week' ? rawView : defaultView
  const rawDate = searchParams.get('date')
  const parsed = rawDate ? fromDateKey(rawDate) : new Date()
  const anchor = isValid(parsed) ? parsed : new Date()

  const days = useMemo(() => {
    if (view === 'day') return [anchor]
    if (view === 'week') {
      const start = startOfWeek(anchor, { weekStartsOn: 1 })
      return eachDayOfInterval({ start, end: addDays(start, 6) })
    }
    const start = startOfWeek(startOfMonth(anchor), { weekStartsOn: 1 })
    const end = endOfWeek(endOfMonth(anchor), { weekStartsOn: 1 })
    return eachDayOfInterval({ start, end })
  }, [anchor, view])

  const visibleTasks = tasks.filter((task) =>
    days.some((day) => isTaskOnDay(task, day)),
  )
  const conflictCount = countConflicts(tasks, days)

  const title = useMemo(() => {
    if (view === 'day') return format(anchor, 'M 月 d 日 · EEEE', { locale: zhCN })
    if (view === 'month') return format(anchor, 'yyyy 年 M 月', { locale: zhCN })
    const start = startOfWeek(anchor, { weekStartsOn: 1 })
    const end = addDays(start, 6)
    if (isSameMonth(start, end)) {
      return `${format(start, 'yyyy 年 M 月 d 日')} – ${format(end, 'd 日')}`
    }
    return `${format(start, 'yyyy 年 M 月 d 日')} – ${format(end, 'M 月 d 日')}`
  }, [anchor, view])

  const updateParams = (next: { view?: CalendarView; date?: Date }) => {
    const params = new URLSearchParams(searchParams)
    params.set('view', next.view ?? view)
    if (next.date) params.set('date', format(next.date, 'yyyy-MM-dd'))
    setSearchParams(params, { replace: true })
  }

  const navigate = (direction: -1 | 1) => {
    const date =
      view === 'day'
        ? addDays(anchor, direction)
        : view === 'week'
          ? addDays(anchor, direction * 7)
          : addMonths(anchor, direction)
    updateParams({ date })
  }

  return (
    <div className="page calendar-page">
      <header className="calendar-toolbar">
        <div className="calendar-title-block">
          <div className="eyebrow">日历</div>
          <h1>{title}</h1>
          <div className="calendar-meta">
            <span>{visibleTasks.length} 项安排</span>
            {conflictCount > 0 ? (
              <>
                <span className="meta-separator">·</span>
                <span className="calendar-conflict-meta">
                  <AlertTriangle size={12} />
                  {conflictCount} 处时间冲突
                </span>
              </>
            ) : (
              <>
                <span className="meta-separator">·</span>
                <span>时间安排清晰</span>
              </>
            )}
          </div>
        </div>

        <div className="calendar-controls">
          <div className="calendar-nav">
            <button
              type="button"
              className="icon-button calendar-arrow"
              onClick={() => navigate(-1)}
              aria-label="上一时间段"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="calendar-today-button"
              onClick={() => updateParams({ date: new Date() })}
            >
              今天
            </button>
            <button
              type="button"
              className="icon-button calendar-arrow"
              onClick={() => navigate(1)}
              aria-label="下一时间段"
            >
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="view-switcher" role="tablist" aria-label="日历视图">
            {(['day', 'week', 'month'] as CalendarView[]).map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={view === item}
                className={view === item ? 'active' : ''}
                onClick={() => updateParams({ view: item })}
              >
                {VIEW_LABELS[item]}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="button primary small calendar-add-button"
            onClick={() =>
              openQuickAdd({ date: format(anchor, 'yyyy-MM-dd') })
            }
          >
            <Plus size={14} />
            新建
          </button>
        </div>
      </header>

      {view !== 'day' && (
        <div className="calendar-mobile-note">
          周视图与月视图可左右滑动，查看完整安排
        </div>
      )}

      {view === 'month' ? (
        <MonthView
          days={days}
          anchor={anchor}
          tasks={tasks}
          projectMap={projectMap}
          onOpenTask={openTask}
          onCreate={(day) => openQuickAdd({ date: format(day, 'yyyy-MM-dd') })}
          onOpenDay={(day) => updateParams({ view: 'day', date: day })}
        />
      ) : view === 'day' ? (
        <div className="calendar-day-layout">
          <TimeGrid
            days={days}
            tasks={tasks}
            projectMap={projectMap}
            onOpenTask={openTask}
            onSelectDay={(day) => updateParams({ view: 'day', date: day })}
          />
          <DayAgenda
            day={anchor}
            tasks={tasks}
            projectMap={projectMap}
            onOpenTask={openTask}
            onQuickAdd={() => openQuickAdd({ date: format(anchor, 'yyyy-MM-dd') })}
          />
        </div>
      ) : (
        <TimeGrid
          days={days}
          tasks={tasks}
          projectMap={projectMap}
          onOpenTask={openTask}
          onSelectDay={(day) => updateParams({ view: 'day', date: day })}
        />
      )}

      <div className="calendar-footer">
        <span className="calendar-drag-hint">
          <Move size={12} />
          拖动任务调整时间与日期
          {view !== 'month' && <span>· 拖动底部边缘调整时长</span>}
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
