import type { Priority } from '../types'
import { PRIORITY_META } from '../lib/constants'

export function PriorityMark({
  priority,
  withLabel = false,
}: {
  priority: Priority
  withLabel?: boolean
}) {
  return (
    <span
      className={`priority-mark priority-${priority}${withLabel ? ' with-label' : ''}`}
      title={PRIORITY_META[priority].label}
    >
      <span className="priority-bars" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {withLabel && <span>{PRIORITY_META[priority].label}</span>}
    </span>
  )
}
