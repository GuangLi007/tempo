import { Check } from 'lucide-react'
import type { TaskStatus } from '../types'
import { toggleTaskComplete } from '../data/models'

export function TaskCheckbox({
  taskId,
  status,
  size = 'md',
}: {
  taskId: string
  status: TaskStatus
  size?: 'sm' | 'md'
}) {
  return (
    <button
      type="button"
      className={`task-checkbox ${size} status-${status}`}
      aria-label={status === 'done' ? '标记为未完成' : '标记为已完成'}
      onClick={(event) => {
        event.stopPropagation()
        void toggleTaskComplete(taskId)
      }}
    >
      {status === 'done' ? (
        <Check size={size === 'sm' ? 11 : 13} strokeWidth={3} />
      ) : status === 'in_progress' ? (
        <span className="checkbox-progress-dot" />
      ) : null}
    </button>
  )
}
