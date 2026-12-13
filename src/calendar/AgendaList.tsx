import { addDays, format, isSameDay, startOfDay } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { CalendarDays } from 'lucide-react'
import type { Project, Task } from '../types'
import { formatTime, isFullDayTask, isOverdue, toDate } from '../lib/dates'
import { TaskCheckbox } from '../components/TaskCheckbox'

function sortTasks(tasks: Task[], day: Date): Task[] {
  return tasks.slice().sort((a, b) => {
    if (a.status === 'done' && b.status !== 'done') return 1
    if (a.status !== 'done' && b.status === 'done') return -1
    const aDueToday = !!toDate(a.due_at) && isSameDay(toDate(a.due_at)!, day)
    const bDueToday = !!toDate(b.due_at) && isSameDay(toDate(b.due_at)!, day)
    return Number(bDueToday) - Number(aDueToday) || (a.start_at ?? a.due_at ?? '9999').localeCompare(
      b.start_at ?? b.due_at ?? '9999',
    )
  })
}

function timeLabel(task: Task, day: Date): string {
  const start = toDate(task.start_at)
  const due = toDate(task.due_at)
  const hasPlanToday = !!start && isSameDay(start, day)
  const hasDeadlineToday = !!due && isSameDay(due, day)
  const plan = hasPlanToday
    ? isFullDayTask(task)
      ? '全天'
      : task.end_at
        ? `${formatTime(start!)}–${formatTime(task.end_at)}`
        : formatTime(start!)
    : ''
  const deadline = hasDeadlineToday ? `截止 ${formatTime(due!)}` : ''
  if (hasPlanToday && hasDeadlineToday) return `${plan} · ${deadline}`
  if (hasDeadlineToday) return deadline
  if (plan) return plan
  if (start) {
    const end = toDate(task.end_at)
    return end ? `${formatTime(start)} – ${formatTime(end)}` : formatTime(start)
  }
  return '未安排'
}

export function AgendaList({
  start,
  tasks,
  projectMap,
  onOpenTask,
  onOpenDay,
  dayCount = 30,
}: {
  start: Date
  tasks: Task[]
  projectMap: Map<string, Project>
  onOpenTask: (id: string) => void
  onOpenDay: (day: Date) => void
  dayCount?: number
}) {
  const today = startOfDay(new Date())
  const first = startOfDay(start)
  const groups = Array.from({ length: dayCount }, (_, index) => addDays(first, index))
    .map((day) => ({
      day,
      items: sortTasks(tasks.filter((task) => {
        const startsToday = !!toDate(task.start_at) && isSameDay(toDate(task.start_at)!, day)
        const dueToday = !!toDate(task.due_at) && isSameDay(toDate(task.due_at)!, day)
        return startsToday || dueToday
      }), day),
    }))
    .filter(({ day, items }) => items.length > 0 || isSameDay(day, today))

  return (
    <div className="agenda-list">
      {groups.map(({ day, items }) => {
        const isToday = isSameDay(day, today)
        const isTomorrow = isSameDay(day, addDays(today, 1))
        const label = isToday
          ? '今天'
          : isTomorrow
            ? '明天'
            : format(day, 'M 月 d 日', { locale: zhCN })
        return (
          <section className="agenda-day" key={day.toISOString()}>
            <button
              type="button"
              className={`agenda-day-head${isToday ? ' today' : ''}`}
              onClick={() => onOpenDay(day)}
            >
              <span className="agenda-day-label">{label}</span>
              <span className="agenda-day-weekday">
                {format(day, 'EEEE', { locale: zhCN })}
              </span>
              <span className="agenda-day-count">
                {items.length ? `${items.length} 项` : '无安排'}
              </span>
            </button>

            <div className="agenda-day-items">
              {items.length === 0 ? (
                <div className="agenda-day-empty">这一天还没有安排</div>
              ) : (
                items.map((task) => {
                  const project = task.project_id ? projectMap.get(task.project_id) : null
                  const dueDate = toDate(task.due_at)
                  const deadlineDay = !!dueDate && isSameDay(dueDate, day)
                  const overdue = !!dueDate && task.status !== 'done' && isOverdue(task)
                  return (
                    <div
                      key={task.id}
                      className={`agenda-row${task.status === 'done' ? ' is-done' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => onOpenTask(task.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') onOpenTask(task.id)
                      }}
                    >
                      <span
                        className="agenda-row-marker"
                        style={{ background: project?.color ?? 'var(--accent)' }}
                        aria-hidden="true"
                      />
                      <div className="agenda-row-body">
                        <span className="agenda-row-title">{task.title}</span>
                        <div className="agenda-row-meta">
                          <span className={`agenda-row-time${overdue ? ' overdue' : ''}${deadlineDay ? ' has-deadline' : ''}`}>
                            {deadlineDay && <CalendarDays size={11} />}
                            {overdue ? '逾期 · ' : ''}{timeLabel(task, day)}
                          </span>
                          {project && (
                            <span className="agenda-row-project">
                              <span
                                className="project-dot"
                                style={{ background: project.color }}
                              />
                              {project.name}
                            </span>
                          )}
                        </div>
                      </div>
                      <TaskCheckbox taskId={task.id} status={task.status} size="sm" />
                    </div>
                  )
                })
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}
