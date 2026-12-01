import { AlertCircle, CalendarDays, CheckCircle2, Clock3 } from 'lucide-react'
import type { Project, Task } from '../types'
import { dueLabel, formatTime, formatTimeRange, isOverdue, relativeDay, toDate } from '../lib/dates'
import { TaskCheckbox } from './TaskCheckbox'
import { PriorityMark } from './PriorityMark'
import { ProjectPill } from './ProjectPill'

export function TaskRow({
  task,
  project,
  showProject = true,
  showDate = false,
  onClick,
}: {
  task: Task
  project?: Project | null
  showProject?: boolean
  showDate?: boolean
  onClick: () => void
}) {
  const overdue = isOverdue(task)
  const start = toDate(task.start_at)
  const due = toDate(task.due_at)
  const completed = toDate(task.completed_at)

  let schedule = ''
  if (start) {
    if (showDate) {
      schedule = `${relativeDay(task.start_at)} ${formatTimeRange(task.start_at, task.end_at)}`
    } else {
      schedule = formatTimeRange(task.start_at, task.end_at)
    }
  }

  return (
    <div
      className={`task-row${task.status === 'done' ? ' is-done' : ''}${overdue ? ' is-overdue' : ''}`}
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onClick()
        }
      }}
    >
      <div className="task-row-leading">
        <TaskCheckbox taskId={task.id} status={task.status} />
      </div>

      <div className="task-row-body">
        <div className="task-row-titleline">
          <span className="task-row-title">{task.title}</span>
          {task.status === 'in_progress' && <span className="status-text">进行中</span>}
        </div>
        <div className="task-row-meta">
          {showProject && task.project_id && <ProjectPill project={project} />}
          {task.status === 'done' && completed ? (
            <span className="meta-item done-meta">
              <CheckCircle2 size={12} />
              完成于 {formatTime(completed)}
            </span>
          ) : (
            <>
              {schedule && (
                <span className="meta-item">
                  <Clock3 size={12} />
                  {schedule}
                </span>
              )}
              {due && (
                <span className={`meta-item${overdue ? ' danger' : ''}`}>
                  {overdue ? <AlertCircle size={12} /> : <CalendarDays size={12} />}
                  {overdue ? '已逾期 · ' : '截止 '}
                  {dueLabel(task.due_at)}
                </span>
              )}
              {!schedule && !due && task.status !== 'done' && (
                <span className="meta-item muted">未安排时间</span>
              )}
            </>
          )}
        </div>
      </div>

      <div className="task-row-aside">
        <PriorityMark priority={task.priority} />
      </div>
    </div>
  )
}
