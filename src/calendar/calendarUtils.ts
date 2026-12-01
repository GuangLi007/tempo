import { differenceInCalendarDays, isSameDay, startOfDay } from 'date-fns'
import type { Task } from '../types'

export const HOUR_HEIGHT = 56

export interface PositionedEvent {
  task: Task
  startMinutes: number
  endMinutes: number
  lane: number
  columns: number
  conflict: boolean
}

export function taskStartDate(task: Task): Date | null {
  if (!task.start_at) return null
  const date = new Date(task.start_at)
  return Number.isNaN(date.getTime()) ? null : date
}

export function taskEndDate(task: Task): Date {
  const start = taskStartDate(task)
  if (!start) return new Date()
  if (!task.end_at) return new Date(start.getTime() + 45 * 60_000)
  const end = new Date(task.end_at)
  if (Number.isNaN(end.getTime()) || end <= start) {
    return new Date(start.getTime() + 45 * 60_000)
  }
  return end
}

export function timedTasksForDay(tasks: Task[], day: Date): Task[] {
  return tasks
    .filter((task) => {
      const start = taskStartDate(task)
      return start && isSameDay(start, day)
    })
    .sort((a, b) => (a.start_at ?? '').localeCompare(b.start_at ?? ''))
}

export function allDayTasksForDay(tasks: Task[], day: Date): Task[] {
  return tasks.filter((task) => {
    if (task.start_at) return false
    if (!task.due_at) return false
    const due = new Date(task.due_at)
    return !Number.isNaN(due.getTime()) && isSameDay(due, day)
  })
}

function minutesOnDay(date: Date, day: Date): number {
  if (differenceInCalendarDays(date, day) > 0) return 24 * 60
  return date.getHours() * 60 + date.getMinutes()
}

export function layoutDayEvents(tasks: Task[], day: Date): PositionedEvent[] {
  const adjusted = timedTasksForDay(tasks, day).map((task) => {
    const start = taskStartDate(task)!
    const end = taskEndDate(task)
    return {
      task,
      startMinutes: minutesOnDay(start, day),
      endMinutes: Math.max(minutesOnDay(end, day), minutesOnDay(start, day) + 15),
      lane: 0,
      columns: 1,
      conflict: false,
    }
  })

  let index = 0
  while (index < adjusted.length) {
    const group = [adjusted[index]]
    let groupEnd = adjusted[index].endMinutes
    let cursor = index + 1
    while (cursor < adjusted.length && adjusted[cursor].startMinutes < groupEnd) {
      group.push(adjusted[cursor])
      groupEnd = Math.max(groupEnd, adjusted[cursor].endMinutes)
      cursor += 1
    }

    const laneEnds: number[] = []
    for (const event of group) {
      let lane = laneEnds.findIndex((end) => end <= event.startMinutes)
      if (lane === -1) {
        lane = laneEnds.length
        laneEnds.push(event.endMinutes)
      } else {
        laneEnds[lane] = event.endMinutes
      }
      event.lane = lane
    }
    const columns = laneEnds.length
    for (const event of group) {
      event.columns = columns
    }

    if (group.length > 1) {
      for (const event of group) {
        if (event.task.status === 'done') continue
        event.conflict = group.some(
          (other) =>
            other.task.id !== event.task.id &&
            other.task.status !== 'done' &&
            other.startMinutes < event.endMinutes &&
            other.endMinutes > event.startMinutes,
        )
      }
    }
    index = cursor
  }

  return adjusted
}

export function countConflictsForDay(tasks: Task[], day: Date): number {
  const events = layoutDayEvents(tasks, day).filter(
    (event) => event.conflict && event.task.status !== 'done',
  )
  return events.length
}

export function countConflicts(tasks: Task[], days: Date[]): number {
  return days.reduce((sum, day) => sum + countConflictsForDay(tasks, day), 0)
}

export function startOfCalendarDay(date: Date): Date {
  return startOfDay(date)
}
