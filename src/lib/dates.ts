import {
  differenceInCalendarDays,
  endOfDay,
  format,
  isSameDay,
  isToday,
  isTomorrow,
  isYesterday,
  parseISO,
  startOfDay,
  startOfWeek,
} from 'date-fns'
import { zhCN } from 'date-fns/locale'
import type { Task } from '../types'

export const DATE_KEY = 'yyyy-MM-dd'

export function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null
  const date = value instanceof Date ? value : parseISO(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function dateKey(date: Date): string {
  return format(date, DATE_KEY)
}

export function fromDateKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, (month || 1) - 1, day || 1)
}

export function formatTime(value: string | Date | null | undefined): string {
  const date = toDate(value)
  if (!date) return ''
  return format(date, 'HH:mm')
}

export function formatTimeRange(start: string | null, end: string | null): string {
  if (!start) return ''
  if (!end) return formatTime(start)
  const startDate = toDate(start)
  const endDate = toDate(end)
  if (startDate && endDate) {
    const midnight =
      startDate.getHours() === 0 && startDate.getMinutes() === 0
    if (midnight) {
      const nextDay = startOfDay(startDate)
      nextDay.setDate(nextDay.getDate() + 1)
      // A block that runs to (or past) the next midnight reads better as
      // "all day" than as "00:00 – 00:00".
      if (endDate.getTime() >= nextDay.getTime()) return '全天'
    }
  }
  return `${formatTime(start)} – ${formatTime(end)}`
}

export function isFullDayTask(task: Task): boolean {
  const start = toDate(task.start_at)
  const end = toDate(task.end_at)
  if (!start || !end) return false
  const startDay = startOfDay(start)
  const nextDay = startOfDay(start)
  nextDay.setDate(nextDay.getDate() + 1)
  return (
    start.getTime() <= startDay.getTime() + 60_000 &&
    end.getTime() >= nextDay.getTime()
  )
}

export function formatLongDate(date: Date): string {
  return format(date, 'M 月 d 日 · EEEE', { locale: zhCN })
}

export function formatMonthTitle(date: Date): string {
  return format(date, 'yyyy 年 M 月', { locale: zhCN })
}

export function formatDayHeading(date: Date): string {
  if (isToday(date)) return '今天'
  if (isTomorrow(date)) return '明天'
  if (isYesterday(date)) return '昨天'
  return format(date, 'M 月 d 日', { locale: zhCN })
}

export function weekdayShort(date: Date): string {
  return format(date, 'EEE', { locale: zhCN }).replace('周', '')
}

export function dayNumber(date: Date): string {
  return format(date, 'd')
}

export function dueLabel(value: string | null | undefined, now = new Date()): string {
  const date = toDate(value)
  if (!date) return ''
  if (isToday(date)) return `今天 ${format(date, 'HH:mm')}`
  if (isTomorrow(date)) return `明天 ${format(date, 'HH:mm')}`
  if (isYesterday(date)) return `昨天 ${format(date, 'HH:mm')}`
  const diff = differenceInCalendarDays(date, now)
  if (diff > 1 && diff < 7) return `${format(date, 'EEE HH:mm', { locale: zhCN })}`
  if (date.getFullYear() === now.getFullYear()) return format(date, 'M 月 d 日 HH:mm')
  return format(date, 'yyyy 年 M 月 d 日')
}

export function relativeDay(value: string | null | undefined): string {
  const date = toDate(value)
  if (!date) return ''
  if (isToday(date)) return '今天'
  if (isTomorrow(date)) return '明天'
  if (isYesterday(date)) return '昨天'
  return format(date, 'M 月 d 日', { locale: zhCN })
}

// Date-only deadlines use the end of the selected local calendar day.
export function deadlineFromDate(value: string): string {
  const date = fromDateKey(value)
  date.setHours(23, 59, 59, 999)
  return date.toISOString()
}

export function isOverdue(task: Task, now = new Date()): boolean {
  if (task.status === 'done') return false
  const due = toDate(task.due_at)
  return !!due && due.getTime() < now.getTime()
}

export function isTaskOnDay(task: Task, date: Date): boolean {
  const start = toDate(task.start_at)
  const due = toDate(task.due_at)
  return (!!start && isSameDay(start, date)) || (!!due && isSameDay(due, date))
}

export function tasksOnDay(tasks: Task[], date: Date): Task[] {
  return tasks.filter((task) => !task.deleted_at && isTaskOnDay(task, date))
}

export function timedTasksOnDay(tasks: Task[], date: Date): Task[] {
  return tasks
    .filter((task) => {
      const start = toDate(task.start_at)
      return !!start && isSameDay(start, date) && !task.deleted_at
    })
    .sort((a, b) => (a.start_at || '').localeCompare(b.start_at || ''))
}

export function agendaTasksOnDay(tasks: Task[], date: Date): Task[] {
  return tasksOnDay(tasks, date)
    .slice()
    .sort((a, b) => {
      if (!a.start_at && b.start_at) return -1
      if (a.start_at && !b.start_at) return 1
      return (a.start_at || a.due_at || '').localeCompare(b.start_at || b.due_at || '')
    })
}

export function tasksInRange(tasks: Task[], start: Date, end: Date): Task[] {
  const from = startOfDay(start).getTime()
  const to = endOfDay(end).getTime()
  return tasks.filter((task) => {
    const startAt = toDate(task.start_at)?.getTime()
    const dueAt = toDate(task.due_at)?.getTime()
    return (
      !task.deleted_at &&
      ((startAt !== undefined && startAt >= from && startAt <= to) ||
        (dueAt !== undefined && dueAt >= from && dueAt <= to))
    )
  })
}

export function weekStart(date: Date): Date {
  return startOfWeek(date, { weekStartsOn: 1 })
}

export function greeting(now = new Date()): string {
  const hour = now.getHours()
  if (hour < 6) return '夜深了'
  if (hour < 12) return '早上好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

export function formatUpdatedAt(value: string | null): string {
  const date = toDate(value)
  if (!date) return '尚未同步'
  if (isToday(date)) return `今天 ${format(date, 'HH:mm')}`
  if (isYesterday(date)) return `昨天 ${format(date, 'HH:mm')}`
  return format(date, 'M 月 d 日 HH:mm')
}
