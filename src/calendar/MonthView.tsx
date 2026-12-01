import { format, isSameDay, isSameMonth } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { AlarmClock, Plus } from 'lucide-react'
import type { Project, Task } from '../types'
import { formatTime } from '../lib/dates'

function tasksForMonthDay(tasks: Task[], day: Date): Task[] {
  return tasks
    .filter((task) => {
      const start = task.start_at ? new Date(task.start_at) : null
      const due = task.due_at ? new Date(task.due_at) : null
      return (
        (start && isSameDay(start, day)) || (due && isSameDay(due, day))
      )
    })
    .sort((a, b) => (a.start_at ?? a.due_at ?? '').localeCompare(b.start_at ?? b.due_at ?? ''))
}

export function MonthView({
  days,
  anchor,
  tasks,
  projectMap,
  onOpenTask,
  onCreate,
  onOpenDay,
}: {
  days: Date[]
  anchor: Date
  tasks: Task[]
  projectMap: Map<string, Project>
  onOpenTask: (id: string) => void
  onCreate: (day: Date) => void
  onOpenDay: (day: Date) => void
}) {
  const today = new Date()
  return (
    <div className="month-view">
      <div className="month-weekdays">
        {Array.from({ length: 7 }, (_, index) => (
          <span key={index}>{format(new Date(2024, 0, 1 + index), 'EEE', { locale: zhCN })}</span>
        ))}
      </div>
      <div className="month-grid">
        {days.map((day) => {
          const dayTasks = tasksForMonthDay(tasks, day)
          const visible = dayTasks.slice(0, 3)
          const outside = !isSameMonth(day, anchor)
          const isToday = isSameDay(day, today)
          return (
            <div
              key={day.toISOString()}
              className={`month-cell${outside ? ' outside' : ''}${isToday ? ' today' : ''}`}
              onClick={() => onCreate(day)}
              role="button"
              tabIndex={0}
              aria-label={`${format(day, 'M 月 d 日')}，${dayTasks.length} 项任务`}
              onKeyDown={(event) => {
                if (event.key === 'Enter') onCreate(day)
              }}
            >
              <div className="month-cell-top">
                <button
                  type="button"
                  className="month-day-number"
                  onClick={(event) => {
                    event.stopPropagation()
                    onOpenDay(day)
                  }}
                  title="查看这一天"
                >
                  {format(day, 'd')}
                </button>
                <span className="month-cell-plus">
                  <Plus size={12} />
                </span>
              </div>
              <div className="month-cell-tasks">
                {visible.map((task) => {
                  const project = task.project_id ? projectMap.get(task.project_id) : null
                  return (
                    <button
                      key={task.id}
                      type="button"
                      className={`month-task${task.status === 'done' ? ' done' : ''}`}
                      style={
                        {
                          '--event-color': project?.color ?? 'var(--text-tertiary)',
                        } as React.CSSProperties
                      }
                      onClick={(event) => {
                        event.stopPropagation()
                        onOpenTask(task.id)
                      }}
                      title={task.title}
                    >
                      <span className="month-task-dot" />
                      {task.start_at ? (
                        <span className="month-task-time">{formatTime(task.start_at)}</span>
                      ) : (
                        <AlarmClock size={10} className="month-task-due" />
                      )}
                      <span className="month-task-title">{task.title}</span>
                    </button>
                  )
                })}
                {dayTasks.length > 3 && (
                  <button
                    type="button"
                    className="month-more"
                    onClick={(event) => {
                      event.stopPropagation()
                      onOpenDay(day)
                    }}
                  >
                    +{dayTasks.length - 3} 项
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
