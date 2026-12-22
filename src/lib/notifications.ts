import type { Task } from '../types'
import { isAndroidShell } from './platform'

export interface NotificationState {
  enabled: boolean
  granted: boolean
  exactAlarm: boolean
  sdk?: number
}

interface TempoNotificationsPlugin {
  getState: () => Promise<NotificationState>
  sync: (options: { payload: string; enabled: boolean }) => Promise<NotificationState>
  setEnabled: (options: { enabled: boolean }) => Promise<NotificationState>
  refresh: () => Promise<NotificationState>
  requestPermission: () => Promise<NotificationState>
  openNotificationSettings: () => Promise<void>
  openExactAlarmSettings: () => Promise<void>
  openAppSettings: () => Promise<void>
  testNotification: () => Promise<void>
  testNotificationLater: (options: { seconds: number }) => Promise<void>
}

const ENABLED_KEY = 'tempo.notifications.enabled'
const MAX_TASKS = 200

let cachedPlugin: TempoNotificationsPlugin | null = null

function getPlugin(): TempoNotificationsPlugin | null {
  if (!isAndroidShell) return null
  if (cachedPlugin) return cachedPlugin
  const register = window.Capacitor?.registerPlugin
  if (typeof register !== 'function') return null
  cachedPlugin = register('TempoNotifications') as TempoNotificationsPlugin
  return cachedPlugin
}

export function notificationsSupported(): boolean {
  return isAndroidShell && typeof window.Capacitor?.registerPlugin === 'function'
}

export function notificationsEnabled(): boolean {
  return localStorage.getItem(ENABLED_KEY) !== '0'
}

function isoMs(value: string | null | undefined): number {
  if (!value) return 0
  const time = Date.parse(value)
  return Number.isFinite(time) ? time : 0
}

/** Date-only deadlines are normalized to 23:59:59.999 local time by the web layer. */
function isDateOnlyDeadline(value: string | null | undefined): boolean {
  if (!value) return false
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return false
  return (
    date.getHours() === 23 &&
    date.getMinutes() === 59 &&
    date.getSeconds() === 59
  )
}

export function buildNotificationPayload(tasks: Task[]): string {
  const items = tasks
    .filter((task) => !task.deleted_at && task.status !== 'done')
    .slice(0, MAX_TASKS)
    .map((task) => ({
      id: task.id,
      title: (task.title || '未命名任务').slice(0, 120),
      status: task.status,
      start: isoMs(task.start_at),
      end: isoMs(task.end_at),
      due: isoMs(task.due_at),
      dateOnly: isDateOnlyDeadline(task.due_at),
    }))
  return JSON.stringify({ tasks: items })
}

export async function syncNotifications(
  tasks: Task[],
): Promise<NotificationState | null> {
  const plugin = getPlugin()
  if (!plugin) return null
  try {
    return await plugin.sync({
      payload: buildNotificationPayload(tasks),
      enabled: notificationsEnabled(),
    })
  } catch {
    return null
  }
}

export async function getNotificationState(): Promise<NotificationState | null> {
  const plugin = getPlugin()
  if (!plugin) return null
  try {
    return await plugin.getState()
  } catch {
    return null
  }
}

export async function requestNotificationPermission(): Promise<NotificationState | null> {
  const plugin = getPlugin()
  if (!plugin) return null
  try {
    return await plugin.requestPermission()
  } catch {
    return null
  }
}

export async function setNativeNotificationsEnabled(
  enabled: boolean,
): Promise<NotificationState | null> {
  localStorage.setItem(ENABLED_KEY, enabled ? '1' : '0')
  const plugin = getPlugin()
  if (!plugin) return null
  try {
    return await plugin.setEnabled({ enabled })
  } catch {
    return null
  }
}

export async function openNotificationSettings(): Promise<void> {
  await getPlugin()?.openNotificationSettings().catch(() => undefined)
}

export async function openExactAlarmSettings(): Promise<void> {
  await getPlugin()?.openExactAlarmSettings().catch(() => undefined)
}

export async function openAppNotificationSettings(): Promise<void> {
  await getPlugin()?.openAppSettings().catch(() => undefined)
}

export async function sendTestNotification(): Promise<void> {
  await getPlugin()?.testNotification().catch(() => undefined)
}

/** Fires the test card from a real alarm, matching a reminder that arrives while locked. */
export async function sendTestNotificationLater(seconds = 10): Promise<void> {
  await getPlugin()?.testNotificationLater({ seconds }).catch(() => undefined)
}

export async function refreshNotificationCard(): Promise<void> {
  await getPlugin()?.refresh().catch(() => undefined)
}
