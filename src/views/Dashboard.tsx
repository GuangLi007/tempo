import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleCheck,
  Clock3,
  Sparkles,
  Sun,
  Target,
} from 'lucide-react'
import { addDays, isSameDay } from 'date-fns'
import { usePlanner } from '../context/PlannerContext'
import {
  formatLongDate,
  formatTime,
  formatTimeRange,
  greeting,
  isFullDayTask,
  isOverdue,
  isTaskOnDay,
  relativeDay,
  toDate,
  weekdayShort,
  weekStart,
} from '../lib/dates'
import { TaskCheckbox } from '../components/TaskCheckbox'
import { ProjectPill } from '../components/ProjectPill'
import { EmptyState } from '../components/EmptyState'

function taskSortValue(task: { start_at: string | null; due_at: string | null }): string {
  return task.start_at ?? task.due_at ?? '9999'
}

export function Dashboard() {
  const { tasks, projects, projectMap, displayName, openTask } = usePlanner()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const refresh = () => setNow(new Date())
    const timer = window.setInterval(refresh, 15_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  const todayTasks = tasks
    .filter((task) => isTaskOnDay(task, now))
    .slice()
    .sort((a, b) => {
      const aDueToday = !!toDate(a.due_at) && isSameDay(toDate(a.due_at)!, now)
      const bDueToday = !!toDate(b.due_at) && isSameDay(toDate(b.due_at)!, now)
      return Number(bDueToday) - Number(aDueToday) || taskSortValue(a).localeCompare(taskSortValue(b))
    })
  const openToday = todayTasks.filter((task) => task.status !== 'done')
  const doneToday = todayTasks.filter((task) => task.status === 'done')
  // An explicit deadline takes precedence. A timed plan without one is late after its end.
  const overdue = tasks.filter((task) => {
    if (task.status === 'done') return false
    if (task.due_at) return isOverdue(task, now)
    const end = toDate(task.end_at)
    return Boolean(end && end < now)
  })
  const overdueIds = new Set(overdue.map((task) => task.id))
  // Overlapping unfinished plans can all be active at the same time.
  const activeIds = new Set(openToday.filter((task) => {
    const start = toDate(task.start_at)
    const end = toDate(task.end_at)
    return start && end && start <= now && now < end && !isFullDayTask(task)
  }).map((task) => task.id))
  const scheduleTasks = [...todayTasks]
  const overdueToday = openToday.filter((task) => overdueIds.has(task.id)).length
  const completionRate = todayTasks.length
    ? Math.round((doneToday.length / todayTasks.length) * 100)
    : 0

  const weekDays = Array.from({ length: 7 }, (_, index) =>
    addDays(weekStart(now), index),
  )
  const weekTasks = weekDays.map((day) => {
    const dayTasks = tasks.filter((task) => isTaskOnDay(task, day))
    return {
      day,
      total: dayTasks.length,
      done: dayTasks.filter((task) => task.status === 'done').length,
    }
  })
  const weekTotal = weekTasks.reduce((sum, day) => sum + day.total, 0)
  const weekDone = weekTasks.reduce((sum, day) => sum + day.done, 0)

  const upcoming = tasks
    .filter((task) => {
      if (task.status === 'done') return false
      const date = toDate(task.start_at) ?? toDate(task.due_at)
      if (!date) return false
      return date > now && date <= addDays(now, 8)
    })
    .sort((a, b) => taskSortValue(a).localeCompare(taskSortValue(b)))
    .slice(0, 4)

  const projectStats = projects
    .map((project) => {
      const projectTasks = tasks.filter((task) => task.project_id === project.id)
      const done = projectTasks.filter((task) => task.status === 'done').length
      return {
        project,
        total: projectTasks.length,
        done,
        percent: projectTasks.length ? Math.round((done / projectTasks.length) * 100) : 0,
        open: projectTasks.length - done,
      }
    })
    .filter((stat) => stat.total > 0)
    .slice(0, 3)

  const greetingText = greeting(now)
  const name = displayName.trim()

  return (
    <div className="page dashboard-page">
      <section className="dashboard-hero">
        <div className="dashboard-hero-copy">
          <div className="dashboard-date">
            <span className="eyebrow-dot" />
            {formatLongDate(now)}
          </div>
          <h1 className="dashboard-greeting">
            {greetingText}
            {name ? ` ${name}` : ''}
          </h1>
        </div>
        <div className="dashboard-hero-aside">
          <div className="today-progress" aria-label={`今日完成率 ${completionRate}%`}>
            <div
              className="progress-ring"
              style={{ '--progress': `${completionRate * 3.6}deg` } as React.CSSProperties}
            >
              <div className="progress-ring-inner">
                <strong>{completionRate}%</strong>
                <span>今日完成</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="stat-strip" aria-label="今日概览">
        <Link to="/today" className="stat-cell">
          <span className="stat-icon stat-icon-blue">
            <Sun size={16} />
          </span>
          <div>
            <span className="stat-label">今日安排</span>
            <strong className="stat-value">{todayTasks.length}</strong>
          </div>
          <span className="stat-note">{openToday.length} 项待完成</span>
        </Link>
        <Link to="/completed" className="stat-cell">
          <span className="stat-icon stat-icon-green">
            <CircleCheck size={16} />
          </span>
          <div>
            <span className="stat-label">已完成</span>
            <strong className="stat-value">{doneToday.length}</strong>
          </div>
          <span className="stat-note">今天</span>
        </Link>
        <div className="stat-cell">
          <span className="stat-icon stat-icon-purple">
            <Target size={16} />
          </span>
          <div>
            <span className="stat-label">完成率</span>
            <strong className="stat-value">{completionRate}%</strong>
          </div>
          <span className="mini-progress">
            <span style={{ width: `${completionRate}%` }} />
          </span>
        </div>
        <Link to="/today" className="stat-cell">
          <span className={`stat-icon stat-icon-red${overdue.length ? ' has-alert' : ''}`}>
            <AlertCircle size={16} />
          </span>
          <div>
            <span className="stat-label">逾期</span>
            <strong className={`stat-value${overdue.length ? ' danger-text' : ''}`}>
              {overdue.length}
            </strong>
          </div>
          <span className="stat-note">{overdue.length ? '需要留意' : '一切正常'}</span>
        </Link>
      </section>

      <div className="dashboard-grid">
        <div className="dashboard-main-col">
          <section className="panel schedule-panel">
            <div className="panel-header">
              <div>
                <h2>今日计划</h2>
                <p>{openToday.length ? `${openToday.length} 项待完成` : '全部完成'}</p>
              </div>
              <div className="schedule-panel-stats" aria-label="今日概览">
                <span
                  className="schedule-ring"
                  style={{
                    '--ring-done': `${todayTasks.length ? (doneToday.length / todayTasks.length) * 100 : 0}%`,
                    '--ring-open': `${todayTasks.length ? ((openToday.length - overdueToday) / todayTasks.length) * 100 : 0}%`,
                  } as React.CSSProperties}
                  aria-label={`今日安排 ${todayTasks.length}，完成 ${doneToday.length}，逾期 ${overdue.length}`}
                />
              </div>
              <Link to="/today" className="panel-link">
                查看全部
                <ArrowRight size={13} />
              </Link>
            </div>

            {scheduleTasks.length === 0 ? (
              <EmptyState
                icon={<Sparkles size={20} />}
                title="今天还没有安排"
                description="给今天留一点空间，或添加一件真正重要的小事。"
              />
            ) : (
              <div className="today-schedule">
                {scheduleTasks.map((task) => {
                  const project = task.project_id ? projectMap.get(task.project_id) : null
                  const start = toDate(task.start_at)
                  const due = toDate(task.due_at)
                  const isActive = activeIds.has(task.id)
                  const isLate = overdueIds.has(task.id)
                  return (
                    <div
                      key={task.id}
                      className={`schedule-row${task.status === 'done' ? ' is-done' : ''}${isActive ? ' is-current' : ''}`}
                    >
                      <div
                      className="schedule-details"
                      role="button"
                      tabIndex={0}
                      onClick={() => openTask(task.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          openTask(task.id)
                        }
                      }}
                    >
                      <div className={`schedule-time${task.status !== 'done' && due && isSameDay(due, now) ? ' schedule-time-deadline' : ''}`}>
                        {isFullDayTask(task) ? (
                          <span className="schedule-anytime">全天</span>
                        ) : start ? (
                          <>
                            <span>{formatTime(start)}</span>
                            {task.end_at && (
                              <span className="schedule-time-end">
                                {formatTime(task.end_at)}
                              </span>
                            )}
                          </>
                        ) : due ? (
                          <span className="schedule-due">
                            <CalendarDays size={11} />
                            截止 {formatTime(due)}
                          </span>
                        ) : (
                          <span className="schedule-anytime">随时</span>
                        )}
                      </div>
                      <span
                        className="schedule-marker"
                        style={{ background: project?.color ?? 'var(--border-strong)' }}
                      />
                      <div className="schedule-body">
                        <span className="schedule-title">{task.title}</span>
                        <div className="schedule-meta">
                          {project && <ProjectPill project={project} />}
                          {task.status === 'in_progress' && (
                            <span className="schedule-status">进行中</span>
                          )}
                          {isActive && <span className="next-tag">当前安排</span>}
                          {task.status !== 'done' && due && isSameDay(due, now) && <span className={`schedule-deadline-badge${isLate ? ' overdue' : ''}`}>{isLate ? '已逾期' : `今天截止 · ${formatTime(due)}`}</span>}
                          {isLate && due && !isSameDay(due, now) && <span className="schedule-overdue">逾期 · {formatTime(due)}</span>}
                        </div>
                      </div>
                      </div>
                      <TaskCheckbox taskId={task.id} status={task.status} size="sm" />
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          <section className="panel weekly-panel">
            <div className="panel-header">
              <div>
                <h2>本周节奏</h2>
                <p>
                  完成 {weekDone} / {weekTotal} 项
                </p>
              </div>
              <span className="weekly-percent">
                {weekTotal ? Math.round((weekDone / weekTotal) * 100) : 0}%
              </span>
            </div>
            <div className="week-chart">
              {weekTasks.map(({ day, total, done }) => {
                const percent = total ? Math.round((done / total) * 100) : 0
                const today = isSameDay(day, now)
                return (
                  <div
                    key={day.toISOString()}
                    className={`week-bar-column${today ? ' today' : ''}`}
                    title={`${relativeDay(day.toISOString())}：${done}/${total}`}
                  >
                    <span className="week-bar-count">{total || ''}</span>
                    <div className="week-bar-track">
                      <div
                        className="week-bar-fill"
                          style={{ height: `${percent}%` }}
                      />
                    </div>
                    <span className="week-bar-day">{weekdayShort(day)}</span>
                    <span className="week-bar-number">{day.getDate()}</span>
                  </div>
                )
              })}
            </div>
            <div className="weekly-insight">
              <Clock3 size={13} />
              {weekDone === 0
                ? '本周刚刚开始，先完成一件小事。'
                : weekDone >= 5
                  ? '稳定的节奏正在形成，继续保持。'
                  : `已经完成 ${weekDone} 项，下一步是把注意力放在最重要的一项上。`}
            </div>
          </section>
        </div>

        <aside className="dashboard-side-col">
          <section className="panel upcoming-panel">
            <div className="panel-header">
              <div>
                <h2>接下来</h2>
                <p>未来 7 天</p>
              </div>
              <Link to="/upcoming" className="panel-link">
                全部
                <ArrowRight size={13} />
              </Link>
            </div>
            {upcoming.length === 0 ? (
              <div className="side-empty">
                <CheckCircle2 size={18} />
                <p>未来几天暂时没有安排</p>
              </div>
            ) : (
              <div className="upcoming-list">
                {upcoming.map((task) => {
                  const date = toDate(task.start_at) ?? toDate(task.due_at)
                  const project = task.project_id ? projectMap.get(task.project_id) : null
                  return (
                    <button
                      key={task.id}
                      type="button"
                      className="upcoming-item"
                      onClick={() => openTask(task.id)}
                    >
                      <span className="upcoming-date">
                        <strong>{date?.getDate()}</strong>
                        <span>{date ? `${weekdayShort(date)}` : ''}</span>
                      </span>
                      <span className="upcoming-body">
                        <span className="upcoming-title">{task.title}</span>
                        <span className="upcoming-meta">
                          {task.start_at
                            ? formatTimeRange(task.start_at, task.end_at)
                            : '截止'}
                          {project && (
                            <>
                              <span className="meta-separator">·</span>
                              <span
                                className="project-inline"
                                style={{ color: project.color }}
                              >
                                {project.name}
                              </span>
                            </>
                          )}
                        </span>
                      </span>
                      <ChevronRight size={14} className="upcoming-chevron" />
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          <section className="panel projects-overview-panel">
            <div className="panel-header">
              <div>
                <h2>项目</h2>
                <p>{projects.length} 个进行中</p>
              </div>
              <Link to="/projects" className="panel-link">
                管理
                <ArrowRight size={13} />
              </Link>
            </div>
            {projectStats.length === 0 ? (
              <div className="side-empty">
                <CalendarDays size={18} />
                <p>创建项目来归类你的任务</p>
              </div>
            ) : (
              <div className="project-progress-list">
                {projectStats.map(({ project, done, total, percent, open }) => (
                  <Link
                    to={`/projects/${project.id}`}
                    className="project-progress-item"
                    key={project.id}
                  >
                    <div className="project-progress-top">
                      <span className="project-progress-name">
                        <span
                          className="project-dot"
                          style={{ background: project.color }}
                        />
                        {project.name}
                      </span>
                      <span className="project-progress-count">
                        {done}/{total}
                      </span>
                    </div>
                    <div className="project-progress-track">
                      <span
                        style={{
                          width: `${percent}%`,
                          background: project.color,
                        }}
                      />
                    </div>
                    <span className="project-progress-note">{open} 项待完成</span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <div className="dashboard-day-note">
            <span className="day-note-spark">
              <Sparkles size={13} />
            </span>
            <div>
              <strong>给今天一个重点</strong>
              <p>不要用填满日程来代替真正的进展。</p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
