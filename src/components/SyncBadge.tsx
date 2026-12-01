import { CloudOff, RefreshCw, RotateCw, Check, HardDrive } from 'lucide-react'
import { useSync } from '../context/SyncContext'
import { formatUpdatedAt } from '../lib/dates'

const LABELS = {
  synced: '已同步',
  syncing: '同步中',
  offline: '离线',
  error: '同步失败',
  local: '仅本地',
} as const

export function SyncBadge({ compact = false }: { compact?: boolean }) {
  const { status, lastSyncedAt, provider } = useSync()
  const effective = provider === 'local' ? 'local' : status
  const label = effective === 'local' ? '仅本地' : LABELS[effective]
  const providerLabel = provider === 'webdav' ? '坚果云' : '云端'
  const title =
    effective === 'local'
      ? '数据已保存在此设备'
      : status === 'synced'
        ? `${providerLabel}上次同步：${formatUpdatedAt(lastSyncedAt)}`
        : status === 'offline'
          ? '当前离线，修改会保存在本地并在联网后同步'
          : status === 'error'
            ? '同步失败，修改已保存在本地，将自动重试'
            : '正在同步本地修改'

  const Icon =
    effective === 'syncing'
      ? RefreshCw
      : effective === 'offline'
        ? CloudOff
        : effective === 'error'
          ? RotateCw
          : effective === 'local'
            ? HardDrive
            : Check

  return (
    <span className={`sync-badge sync-${effective}${compact ? ' compact' : ''}`} title={title}>
      <span className="sync-indicator">
        <Icon size={13} strokeWidth={2.2} className={effective === 'syncing' ? 'spin' : ''} />
      </span>
      <span className="sync-label">{label}</span>
    </span>
  )
}
