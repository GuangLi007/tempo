import { useCallback, useEffect, useState } from 'react'
import { Bell, BellRing, Clock3, Lock } from 'lucide-react'
import { usePlanner } from '../context/PlannerContext'
import {
  getNotificationState,
  notificationsEnabled,
  notificationsSupported,
  openExactAlarmSettings,
  openNotificationSettings,
  requestNotificationPermission,
  sendTestNotification,
  sendTestNotificationLater,
  setNativeNotificationsEnabled,
  syncNotifications,
  type NotificationState,
} from '../lib/notifications'

/**
 * Android-only card that explains and controls the native notification layer.
 * It is intentionally additive: nothing here changes how tasks are edited.
 */
export function NotificationSettings() {
  const { tasks, notify } = usePlanner()
  const supported = notificationsSupported()
  const [state, setState] = useState<NotificationState | null>(null)
  const [enabled, setEnabled] = useState(notificationsEnabled)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    const next = await getNotificationState()
    if (next) setState(next)
  }, [])

  useEffect(() => {
    if (!supported) return
    void refresh()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [supported, refresh])

  if (!supported) return null

  const granted = state?.granted ?? false
  const exactAlarm = state?.exactAlarm ?? true

  const toggle = async () => {
    const next = !enabled
    setEnabled(next)
    setBusy(true)
    try {
      const result = await setNativeNotificationsEnabled(next)
      if (result) setState(result)
      if (!next) {
        notify('任务提醒已关闭')
        return
      }
      const permission = await requestNotificationPermission()
      if (permission) setState(permission)
      if (permission && !permission.granted) {
        notify('提醒已开启；还需要在系统设置中允许通知', 'error')
      } else {
        notify('任务提醒已开启', 'success')
      }
      void syncNotifications(tasks)
    } finally {
      setBusy(false)
    }
  }

  const askPermission = async () => {
    setBusy(true)
    try {
      const permission = await requestNotificationPermission()
      if (permission) setState(permission)
      if (permission?.granted) {
        notify('通知权限已允许', 'success')
        void syncNotifications(tasks)
      } else {
        notify('系统没有允许通知，可在通知设置中手动开启', 'error')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <section id="settings-notifications" className="settings-card">
      <div className="settings-card-header">
        <div>
          <h2>通知与锁屏</h2>
          <p>在通知栏查看当前任务，截止时在亮屏和锁屏界面提醒。</p>
        </div>
        <span className="sync-provider-chip">{enabled ? '已开启' : '已关闭'}</span>
      </div>

      <div className="settings-action-row">
        <div className="settings-action-copy">
          {enabled ? <BellRing size={16} /> : <Bell size={16} />}
          <div>
            <strong>任务提醒</strong>
            <p>通知栏常驻当前任务；未完成的任务会在截止日自动提醒。</p>
          </div>
        </div>
        <button
          type="button"
          className="button ghost small"
          onClick={() => void toggle()}
          disabled={busy}
        >
          {enabled ? '关闭' : '开启'}
        </button>
      </div>

      <div className="settings-action-row">
        <div className="settings-action-copy">
          <Bell size={16} />
          <div>
            <strong>通知权限</strong>
            <p>
              {granted
                ? '系统已允许 Tempo 发送通知。'
                : '需要允许通知后，任务卡片和截止提醒才会显示。'}
            </p>
          </div>
        </div>
        {granted ? (
          <span className="sync-provider-chip">已允许</span>
        ) : (
          <div className="notification-actions">
            <button
              type="button"
              className="button ghost small"
              onClick={() => void askPermission()}
              disabled={busy}
            >
              允许
            </button>
            <button
              type="button"
              className="button ghost small"
              onClick={() => void openNotificationSettings()}
            >
              系统设置
            </button>
          </div>
        )}
      </div>

      <div className="settings-action-row">
        <div className="settings-action-copy">
          <Clock3 size={16} />
          <div>
            <strong>精确提醒</strong>
            <p>
              {exactAlarm
                ? '已允许精确闹钟，截止提醒会准点触发。'
                : '未允许精确闹钟时，系统可能把提醒延迟几分钟。'}
            </p>
          </div>
        </div>
        {exactAlarm ? (
          <span className="sync-provider-chip">已开启</span>
        ) : (
          <button
            type="button"
            className="button ghost small"
            onClick={() => void openExactAlarmSettings()}
          >
            去设置
          </button>
        )}
      </div>

      <div className="settings-action-row">
        <div className="settings-action-copy">
          <BellRing size={16} />
          <div>
            <strong>测试锁屏提醒</strong>
            <p>发送一条测试通知，然后锁屏确认能否直接看到；「10 秒后」可以先锁屏再等待。</p>
          </div>
        </div>
        <div className="notification-actions">
          <button
            type="button"
            className="button ghost small"
            onClick={() => {
              void sendTestNotificationLater(10)
              notify('10 秒后会发送测试提醒，可先锁屏等待')
            }}
            disabled={!enabled}
          >
            10 秒后
          </button>
          <button
            type="button"
            className="button ghost small"
            onClick={() => {
              void sendTestNotification()
              notify('测试通知已发送')
            }}
            disabled={!enabled}
          >
            发送
          </button>
        </div>
      </div>

      <div className="local-mode-note">
        <Lock size={15} />
        <div>
          <strong>OPPO / ColorOS 锁屏设置</strong>
          <p>
            在「设置 → 通知与状态栏 → Tempo」中允许锁屏通知和横幅通知，
            并在电池设置中允许后台活动，提醒才能在亮屏和锁屏界面直接显示。
          </p>
        </div>
      </div>

      <div className="sync-rule-note">
        日期型截止会在前一天 18:00 和当天 09:00 提醒；带具体时间的截止会在到期时提醒。
        手机重启或更新应用后，未完成的提醒会自动恢复。
      </div>
    </section>
  )
}
