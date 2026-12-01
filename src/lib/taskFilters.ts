import { addDays, endOfDay, endOfWeek, startOfDay, startOfWeek } from 'date-fns'
import type { Filters, Task, TaskStatus } from '../types'
import type { DateFilter } from '../components/FilterBar'
import { isTaskOnDay, isOverdue, toDate } from './dates'

export function applyFilters(
  tasks: Task[],
  filters: Filters,
  dateFilter: DateFilter,
  now = new Date(),
): Task[] {
  const weekFrom = startOfDay(startOfWeek(now, { weekStartsOn: 1 })).getTime()
  const weekTo = endOfDay(endOfWeek(now, { weekStartsOn: 1 })).getTime()

  return tasks.filter((task) => {
    if (filters.status !== 'all' && task.status !== filters.status) return false
    if (filters.priority !== 'all' && task.priority !== filters.priority) return false

    if (dateFilter === 'today') return isTaskOnDay(task, now)
    if (dateFilter === 'unscheduled') return !task.start_at && !task.due_at
    if (dateFilter === 'overdue') return isOverdue(task, now)
    if (dateFilter === 'week') {
      const start = toDate(task.start_at)?.getTime()
      const due = toDate(task.due_at)?.getTime()
      const inRange = (value?: number) =>
        value !== undefined && value >= weekFrom && value <= weekTo
      return inRange(start) || inRange(due)
    }
    return true
  })
}

export function countByStatus(tasks: Task[]): Record<TaskStatus | 'all', number> {
  const counts: Record<TaskStatus | 'all', number> = {
    all: tasks.length,
    todo: 0,
    in_progress: 0,
    done: 0,
  }
  for (const task of tasks) counts[task.status] += 1
  return counts
}

export function tasksBetween(tasks: Task[], from: Date, to: Date): Task[] {
  const start = startOfDay(from).getTime()
  const end = endOfDay(to).getTime()
  return tasks.filter((task) => {
    const startAt = toDate(task.start_at)?.getTime()
    const dueAt = toDate(task.due_at)?.getTime()
    return (
      (startAt !== undefined && startAt >= start && startAt <= end) ||
      (dueAt !== undefined && dueAt >= start && dueAt <= end)
    )
  })
}

export function nextDays(count: number, from = new Date()): Date[] {
  return Array.from({ length: count }, (_, index) => addDays(startOfDay(from), index))
}
