import { AlertTriangle, Check, Plus } from 'lucide-react'
import type { Project, Task } from '../types'
import {
  formatTime,
  isOverdue,
  isTaskOnDay,
  toDate,
} from '../lib/dates'
import { TaskCheckbox } from '../components/TaskCheckbox'
import { countConflictsForDay } from './calendarUtils'

export function DayAgenda({
  day,
  tasks,
  projectMap,
  onOpenTask,
  onQuickAdd,
}: {
  day: Date
  tasks: Task[]
  projectMap: Map<string, Project>
  onOpenTask: (id: string) => void
  onQuickAdd: () => void
}) {
  const dayTasks = tasks
    .filter((task) => isTaskOnDay(task, day))
    .slice()
    .sort((a, b) => {
      if (a.status === 'done' && b.status !== 'done') return 1
      if (a.status !== 'done' && b.status === 'done') return -1
      return (a.start_at ?? a.due_at ?? '9999').localeCompare(
        b.start_at ?? b.due_at ?? '9999',
      )
    })
  const done = dayTasks.filter((task) => task.status === 'done').length
  const rate = dayTasks.length ? Math.round((done / dayTasks.length) * 100) : 0
  const conflicts = countConflictsForDay(tasks, day)

  return (
    <aside className="day-agenda-panel">
      <div className="day-agenda-header">
        <div>
          <h2>当日安排</h2>
          <p>{dayTasks.length} 项 · {done} 项已完成</p>
        </div>
        <span className="day-agenda-rate">{rate}%</span>
      </div>

      <div className="day-agenda-progress">
        <span style={{ width: `${rate}%` }} />
      </div>

      {conflicts > 0 && (
        <div className="day-agenda-warning">
          <AlertTriangle size={12} />
          有任务时间重叠，可以拖动时间轴调整
        </div>
      )}

      {dayTasks.length === 0 ? (
        <div className="day-agenda-empty">
          <p>这一天还没有安排</p>
          <span>留白也很好，或者添加一件想做的事。</span>
        </div>
      ) : (
        <div className="day-agenda-list">
          {dayTasks.map((task) => {
            const project = task.project_id ? projectMap.get(task.project_id) : null
            const overdue = isOverdue(task)
            const start = toDate(task.start_at)
            const due = toDate(task.due_at)
            return (
              <div
                key={task.id}
                className={`day-agenda-item${task.status === 'done' ? ' is-done' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => onOpenTask(task.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') onOpenTask(task.id)
                }}
              >
                <TaskCheckbox taskId={task.id} status={task.status} size="sm" />
                <div className="day-agenda-body">
                  <span className="day-agenda-title">{task.title}</span>
                  <div className="day-agenda-meta">
                    {start ? (
                      <span>
                        {formatTime(start)}
                        {task.end_at ? ` – ${formatTime(task.end_at)}` : ''}
                      </span>
                    ) : due ? (
                      <span className={overdue ? 'danger' : ''}>
                        截止 {formatTime(due)}
                      </span>
                    ) : (
                      <span>未安排时间</span>
                    )}
                    {project && (
                      <span className="day-agenda-project">
                        <span
                          className="project-dot"
                          style={{ background: project.color }}
                        />
                        {project.name}
                      </span>
                    )}
                  </div>
                </div>
                {task.status === 'done' && (
                  <span className="day-agenda-check">
                    <Check size={10} strokeWidth={3} />
                  </span>
                )}
              </div>
            )
          })}
        </div>
      )}

      <button type="button" className="day-agenda-add" onClick={onQuickAdd}>
        <Plus size={14} />
        为这一天添加任务
      </button>
    </aside>
  )
}
