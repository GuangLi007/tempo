import { differenceInCalendarDays, isSameDay, startOfDay } from 'date-fns'
import type { Task } from '../types'
import { isFullDayTask } from '../lib/dates'

export const HOUR_HEIGHT = 56

export interface PositionedEvent {
  task: Task
  startMinutes: number
  endMinutes: number
  lane: number
  columns: number
  /** How many lanes this event actually occupies (>=1, <= columns). */
  span: number
  conflict: boolean
}

export interface PositionedDeadline {
  task: Task
  minutes: number
}

export function deadlinesForDay(tasks: Task[], day: Date): PositionedDeadline[] {
  return tasks
    .filter((task) => {
      if (task.status === 'done' || task.deleted_at) return false
      const due = task.due_at ? new Date(task.due_at) : null
      return !!due && !Number.isNaN(due.getTime()) && isSameDay(due, day)
    })
    .map((task) => {
      const due = new Date(task.due_at!)
      return {
        task,
        minutes: Math.min(24 * 60, due.getHours() * 60 + due.getMinutes()),
      }
    })
    .sort((a, b) => a.minutes - b.minutes)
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

export function isAllDayTask(task: Task): boolean {
  if (isFullDayTask(task)) return true
  if (task.start_at) return false
  if (!task.due_at) return false
  return !Number.isNaN(new Date(task.due_at).getTime())
}

export function timedTasksForDay(tasks: Task[], day: Date): Task[] {
  return tasks
    .filter((task) => {
      if (isAllDayTask(task)) return false
      const start = taskStartDate(task)
      return start && isSameDay(start, day)
    })
    .sort((a, b) => (a.start_at ?? '').localeCompare(b.start_at ?? ''))
}

export function allDayTasksForDay(tasks: Task[], day: Date): Task[] {
  return tasks.filter((task) => {
    if (!isAllDayTask(task)) return false
    const start = taskStartDate(task)
    if (start) {
      const startDay = startOfDay(start)
      const endDay = startOfDay(taskEndDate(task))
      const target = startOfDay(day)
      return target >= startDay && target < endDay
    }
    const due = task.due_at ? new Date(task.due_at) : null
    return !!due && !Number.isNaN(due.getTime()) && isSameDay(due, day)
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
      span: 1,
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

    // Widen an event into neighbouring lanes while they stay free for its
    // whole duration, so a long block is not squeezed by a short meeting
    // that merely happens to overlap it. This is what makes the week view
    // readable without a fully tiled layout.
    if (columns > 1) {
      for (const event of group) {
        let span = 1
        while (event.lane + span < columns) {
          const lane = event.lane + span
          const blocked = group.some(
            (other) =>
              other !== event &&
              other.lane === lane &&
              other.startMinutes < event.endMinutes &&
              other.endMinutes > event.startMinutes,
          )
          if (blocked) break
          span += 1
        }
        event.span = span
      }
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
