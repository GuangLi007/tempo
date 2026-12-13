import { format, isSameDay, isSameMonth } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { AlarmClock, Flag } from 'lucide-react'
import type { Project, Task } from '../types'
import { formatTime, isFullDayTask } from '../lib/dates'

function tasksForMonthDay(tasks: Task[], day: Date): Task[] {
  return tasks
    .filter((task) => {
      const start = task.start_at ? new Date(task.start_at) : null
      const due = task.due_at ? new Date(task.due_at) : null
      return (
        (start && isSameDay(start, day)) || (due && isSameDay(due, day))
      )
    })
    .sort((a, b) => {
      const aDue = a.status !== 'done' && a.due_at && isSameDay(new Date(a.due_at), day) ? 0 : 1
      const bDue = b.status !== 'done' && b.due_at && isSameDay(new Date(b.due_at), day) ? 0 : 1
      return aDue - bDue || (a.due_at ?? a.start_at ?? '').localeCompare(b.due_at ?? b.start_at ?? '')
    })
}

export function MonthView({
  days,
  anchor,
  tasks,
  projectMap,
  onOpenTask,
  onOpenDay,
}: {
  days: Date[]
  anchor: Date
  tasks: Task[]
  projectMap: Map<string, Project>
  onOpenTask: (id: string) => void
  onOpenDay: (day: Date) => void
}) {
  const today = new Date()
  return (
    <div className="month-view">
      <div className="month-view-title">
        {format(anchor, 'yyyy 年 M 月', { locale: zhCN })}
      </div>
      <div className="month-weekdays">
        {Array.from({ length: 7 }, (_, index) => (
          <span key={index}>{format(new Date(2024, 0, 1 + index), 'EEE', { locale: zhCN })}</span>
        ))}
      </div>
      <div className={`month-grid weeks-${Math.ceil(days.length / 7)}`}>
        {days.map((day) => {
          const dayTasks = tasksForMonthDay(tasks, day)
          const visible = dayTasks.slice(0, 5)
          const outside = !isSameMonth(day, anchor)
          const isToday = isSameDay(day, today)
          return (
            <div
              key={day.toISOString()}
              className={`month-cell${outside ? ' outside' : ''}${isToday ? ' today' : ''}`}
              onClick={() => onOpenDay(day)}
              role="button"
              tabIndex={0}
              aria-label={`${format(day, 'M 月 d 日')}，${dayTasks.length} 项任务`}
              onKeyDown={(event) => {
                if (event.key === 'Enter') onOpenDay(day)
              }}
            >
              <div className="month-cell-top">
                <span className="month-day-number">
                  {day.getMonth() === 0 && day.getDate() === 1
                    ? format(day, 'yyyy/M/d')
                    : format(day, 'd')}
                </span>
              </div>
              <div className="month-cell-tasks">
                {visible.map((task) => {
                  const project = task.project_id ? projectMap.get(task.project_id) : null
                  const isDeadlineDay = task.status !== 'done' && !!task.due_at && isSameDay(new Date(task.due_at), day)
                  return (
                    <button
                      key={task.id}
                      type="button"
                      className={`month-task${task.status === 'done' ? ' done' : ''}${isDeadlineDay ? ' is-deadline' : ''}`}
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
                      {isDeadlineDay ? <Flag size={11} className="month-task-deadline-icon" /> : <span className="month-task-dot" />}
                      {isDeadlineDay ? (
                        <span className="month-task-time">截止 {formatTime(task.due_at)}</span>
                      ) : isFullDayTask(task) ? (
                        <span className="month-task-time">全天</span>
                      ) : task.start_at ? (
                        <span className="month-task-time">{formatTime(task.start_at)}</span>
                      ) : (
                        <AlarmClock size={10} className="month-task-due" />
                      )}
                      <span className="month-task-title">{task.title}</span>
                    </button>
                  )
                })}
                {dayTasks.length > 5 && (
                  <button
                    type="button"
                    className="month-more"
                    onClick={(event) => {
                      event.stopPropagation()
                      onOpenDay(day)
                    }}
                  >
                    +{dayTasks.length - 5}
                    <span className="month-more-suffix"> 项</span>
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
