import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleCheck,
  Clock3,
  Plus,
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
  const { tasks, projects, projectMap, displayName, openTask, openQuickAdd } = usePlanner()
  const now = new Date()
  const todayTasks = tasks
    .filter((task) => isTaskOnDay(task, now))
    .slice()
    .sort((a, b) => taskSortValue(a).localeCompare(taskSortValue(b)))
  const openToday = todayTasks.filter((task) => task.status !== 'done')
  const doneToday = todayTasks.filter((task) => task.status === 'done')
  const overdue = tasks.filter(
    (task) => task.status !== 'done' && isOverdue(task, now),
  )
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

  const nextTask = openToday.find((task) => {
    const start = toDate(task.start_at)
    return start && start >= now
  })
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
            {name ? `，${name}` : ''}
            <span className="greeting-period">。</span>
          </h1>
          <p className="dashboard-subline">
            {openToday.length > 0 ? (
              <>
                今天还有 <strong>{openToday.length}</strong> 项安排
                {nextTask ? (
                  <>
                    ，下一项是
                    <button
                      type="button"
                      className="inline-task-link"
                      onClick={() => openTask(nextTask.id)}
                    >
                      {nextTask.title}
                    </button>
                  </>
                ) : (
                  '，按自己的节奏来。'
                )}
              </>
            ) : todayTasks.length > 0 ? (
              '今天的安排都完成了。留一点时间给自己。'
            ) : (
              '今天还是一张白纸。从一件小事开始。'
            )}
          </p>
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
          <button
            type="button"
            className="button primary dashboard-add"
            onClick={() => openQuickAdd({ date: new Date().toISOString().slice(0, 10) })}
          >
            <Plus size={15} strokeWidth={2.4} />
            添加任务
          </button>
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
              <Link to="/today" className="panel-link">
                查看全部
                <ArrowRight size={13} />
              </Link>
            </div>

            {todayTasks.length === 0 ? (
              <EmptyState
                icon={<Sparkles size={20} />}
                title="今天还没有安排"
                description="给今天留一点空间，或添加一件真正重要的小事。"
                action={
                  <button
                    type="button"
                    className="button secondary small"
                    onClick={() => openQuickAdd({ date: new Date().toISOString().slice(0, 10) })}
                  >
                    <Plus size={14} />
                    添加任务
                  </button>
                }
              />
            ) : (
              <div className="today-schedule">
                {todayTasks.slice(0, 6).map((task) => {
                  const project = task.project_id ? projectMap.get(task.project_id) : null
                  const start = toDate(task.start_at)
                  const due = toDate(task.due_at)
                  const isNext = nextTask?.id === task.id
                  return (
                    <div
                      key={task.id}
                      className={`schedule-row${task.status === 'done' ? ' is-done' : ''}${isNext ? ' is-next' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => openTask(task.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') openTask(task.id)
                      }}
                    >
                      <div className="schedule-time">
                        {start ? (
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
                            截止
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
                          {isNext && <span className="next-tag">下一项</span>}
                        </div>
                      </div>
                      <TaskCheckbox taskId={task.id} status={task.status} size="sm" />
                    </div>
                  )
                })}
              </div>
            )}

            {todayTasks.length > 6 && (
              <Link to="/today" className="schedule-more">
                还有 {todayTasks.length - 6} 项安排
                <ChevronRight size={13} />
              </Link>
            )}
            <button
              type="button"
              className="quick-add-row"
              onClick={() => openQuickAdd({ date: new Date().toISOString().slice(0, 10) })}
            >
              <Plus size={14} />
              为今天添加任务
            </button>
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
                        style={{ height: total ? `${Math.max(percent, 8)}%` : 0 }}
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
            <Link to="/projects" className="project-add-row">
              <Plus size={13} />
              新建项目
            </Link>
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
