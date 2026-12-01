import type { Priority, TaskStatus } from '../types'

export const STATUS_META: Record<TaskStatus, { label: string; short: string }> = {
  todo: { label: '待办', short: '待办' },
  in_progress: { label: '进行中', short: '进行中' },
  done: { label: '已完成', short: '完成' },
}

export const PRIORITY_META: Record<Priority, { label: string; color: string }> = {
  high: { label: '高优先级', color: '#f0786b' },
  medium: { label: '中优先级', color: '#e2b45e' },
  low: { label: '低优先级', color: '#7693c8' },
}

export const PROJECT_COLORS = [
  '#8b8cf0',
  '#64b5a3',
  '#e0a06d',
  '#ce8ccf',
  '#74a8d8',
  '#d9c46a',
  '#d58181',
  '#95a5b8',
]

export const NAV_ITEMS = [
  { id: 'dashboard', label: '概览', path: '/', icon: 'layout-dashboard' },
  { id: 'inbox', label: '收件箱', path: '/inbox', icon: 'inbox' },
  { id: 'today', label: '今天', path: '/today', icon: 'sun' },
  { id: 'upcoming', label: '即将到来', path: '/upcoming', icon: 'calendar-clock' },
  { id: 'calendar', label: '日历', path: '/calendar', icon: 'calendar-days' },
  { id: 'projects', label: '项目', path: '/projects', icon: 'folder' },
  { id: 'completed', label: '已完成', path: '/completed', icon: 'circle-check' },
] as const
