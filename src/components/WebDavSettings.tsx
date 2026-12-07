import { useState } from 'react'
import {
  Check,
  Cloud,
  Eye,
  EyeOff,
  Loader2,
  PlugZap,
  RefreshCw,
  Unplug,
} from 'lucide-react'
import { usePlanner } from '../context/PlannerContext'
import { useSync } from '../context/SyncContext'
import {
  DEFAULT_SYNC_INTERVAL,
  DEFAULT_WEBDAV_PATH,
  DEFAULT_WEBDAV_SERVER,
  SYNC_INTERVAL_OPTIONS,
  SYNC_MODE_OPTIONS,
  clearWebDavConfig,
  readWebDavConfig,
  saveWebDavConfig,
  testWebDavConnection,
  overwriteWebDavRemote,
  type WebDavConfig,
  type WebDavSyncMode,
} from '../lib/webdav'

export function WebDavSettings() {
  const { notify } = usePlanner()
  const { provider, syncNow, status } = useSync()
  const existing = readWebDavConfig()
  const [serverUrl, setServerUrl] = useState(
    existing?.serverUrl ?? DEFAULT_WEBDAV_SERVER,
  )
  const [username, setUsername] = useState(existing?.username ?? '')
  const [password, setPassword] = useState(existing?.password ?? '')
  const [filePath, setFilePath] = useState(existing?.filePath ?? DEFAULT_WEBDAV_PATH)
  const [syncMode, setSyncMode] = useState<WebDavSyncMode>(
    existing?.syncMode ?? 'bidirectional',
  )
  const [autoSync, setAutoSync] = useState(existing?.autoSync ?? true)
  const [intervalMinutes, setIntervalMinutes] = useState(
    existing?.intervalMinutes ?? DEFAULT_SYNC_INTERVAL,
  )
  const [showPassword, setShowPassword] = useState(false)
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [repairing, setRepairing] = useState(false)
  const [confirmRepair, setConfirmRepair] = useState(false)
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'error'
    message: string
  } | null>(null)

  const draft = (): WebDavConfig => ({
    serverUrl,
    username,
    password,
    filePath,
    syncMode,
    autoSync,
    intervalMinutes,
  })

  const handleTest = async () => {
    setTesting(true)
    setFeedback(null)
    try {
      const result = await testWebDavConnection(draft())
      setFeedback({
        tone: result.ok ? 'success' : 'error',
        message: result.message,
      })
    } catch (error) {
      setFeedback({
        tone: 'error',
        message: error instanceof Error ? error.message : '连接测试失败',
      })
    } finally {
      setTesting(false)
    }
  }

  const handleSave = async () => {
    setSaving(true)
    setFeedback(null)
    try {
      const config = saveWebDavConfig(draft())
      setServerUrl(config.serverUrl)
      setFilePath(config.filePath)
      notify('WebDAV 同步设置已保存，正在执行一次同步…', 'success')
      window.setTimeout(() => void syncNow(), 50)
    } catch (error) {
      setFeedback({
        tone: 'error',
        message: error instanceof Error ? error.message : '保存失败',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDisconnect = () => {
    clearWebDavConfig()
    setFeedback(null)
    notify('已断开 WebDAV 同步，本地数据保留')
  }

  const handleRepairRemote = async () => {
    if (!confirmRepair) {
      setConfirmRepair(true)
      window.setTimeout(() => setConfirmRepair(false), 5000)
      return
    }
    const config = readWebDavConfig()
    if (!config) {
      setFeedback({ tone: 'error', message: '请先保存并启用 WebDAV 同步' })
      return
    }
    setRepairing(true)
    setFeedback(null)
    try {
      await overwriteWebDavRemote(config)
      setConfirmRepair(false)
      setFeedback({
        tone: 'success',
        message: '已用本机数据重建远端同步文件',
      })
      notify('已用本机数据重建远端同步文件', 'success')
      window.setTimeout(() => void syncNow(), 50)
    } catch (error) {
      setFeedback({
        tone: 'error',
        message: error instanceof Error ? error.message : '重建失败',
      })
    } finally {
      setRepairing(false)
    }
  }

  return (
    <div className="webdav-panel">
      <div className="webdav-panel-head">
        <div className="webdav-panel-icon">
          <Cloud size={15} />
        </div>
        <div>
          <strong>坚果云 / WebDAV</strong>
          <p>通过坚果云应用密码同步一个 JSON 数据文件。</p>
        </div>
        {provider === 'webdav' && (
          <span className="webdav-active">
            <Check size={11} strokeWidth={3} />
            已启用
          </span>
        )}
      </div>

      <div className="webdav-guide">
        坚果云网页版 → 账户信息 → 安全选项 → 添加应用密码。这里填写的是应用密码，
        不是你的坚果云登录密码。首次启用前，建议先在「数据」中清除示例任务，避免它被合并到云端。
        如果使用子目录路径，请先在坚果云中创建该目录；使用根目录文件名最稳定。
      </div>

      <div className="webdav-fields">
        <label className="field">
          <span className="field-label">WebDAV 地址</span>
          <input
            value={serverUrl}
            onChange={(event) => setServerUrl(event.target.value)}
            placeholder={DEFAULT_WEBDAV_SERVER}
            spellCheck={false}
          />
        </label>

        <div className="webdav-two-col">
          <label className="field">
            <span className="field-label">账号邮箱</span>
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="name@example.com"
              autoComplete="username"
              spellCheck={false}
            />
          </label>
          <label className="field">
            <span className="field-label">应用密码</span>
            <div className="password-field">
              <input
                type="text"
                className={showPassword ? '' : 'secure-text'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="坚果云应用密码"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
              <button
                type="button"
                className="password-field-toggle"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
              >
                {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </label>
        </div>

        <label className="field">
          <span className="field-label field-label-row">
            同步文件路径
            <button
              type="button"
              className="text-button webdav-root-hint"
              onClick={() => setFilePath(DEFAULT_WEBDAV_PATH)}
            >
              改用根目录文件
            </button>
          </span>
          <input
            value={filePath}
            onChange={(event) => setFilePath(event.target.value)}
            placeholder={DEFAULT_WEBDAV_PATH}
            spellCheck={false}
          />
        </label>

        <div className="webdav-two-col">
          <label className="field">
            <span className="field-label">同步方向</span>
            <select
              value={syncMode}
              onChange={(event) =>
                setSyncMode(event.target.value as WebDavSyncMode)
              }
            >
              {SYNC_MODE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">自动同步</span>
            <select
              value={autoSync ? String(intervalMinutes) : 'manual'}
              onChange={(event) => {
                if (event.target.value === 'manual') {
                  setAutoSync(false)
                  return
                }
                setAutoSync(true)
                setIntervalMinutes(Number(event.target.value))
              }}
            >
              <option value="manual">仅手动</option>
              {SYNC_INTERVAL_OPTIONS.map((minutes) => (
                <option key={minutes} value={minutes}>
                  每 {minutes} 分钟
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="webdav-sync-policy-note">
          {SYNC_MODE_OPTIONS.find((option) => option.value === syncMode)?.description}
          {autoSync
            ? ` 自动同步每 ${intervalMinutes} 分钟检查一次；空闲时只检查远端是否变化，不传输文件。本地编辑不会立即上传。`
            : ' 仅手动同步。点击一次同步才会传输本地修改。'}
        </div>

        {syncMode !== 'bidirectional' && (
          <div className="webdav-mode-warning">
            {syncMode === 'upload'
              ? '仅发送会用本机数据覆盖云端，云端独有任务会丢失。'
              : '仅接收会用云端数据替换本机，本机独有任务会丢失。'}
          </div>
        )}
      </div>

      {feedback && (
        <div className={`webdav-feedback ${feedback.tone}`}>
          {feedback.message}
        </div>
      )}

      <div className="webdav-actions">
        <button
          type="button"
          className="button ghost small"
          onClick={() => void handleTest()}
          disabled={testing}
        >
          {testing ? <Loader2 size={13} className="spin" /> : <PlugZap size={13} />}
          测试连接
        </button>
        <button
          type="button"
          className="button primary small"
          onClick={() => void handleSave()}
          disabled={saving || !username.trim() || !password}
        >
          {saving ? <Loader2 size={13} className="spin" /> : <Cloud size={13} />}
          {provider === 'webdav' ? '保存设置' : '保存并启用同步'}
        </button>
        {provider === 'webdav' && (
          <>
            <button
              type="button"
              className="text-button webdav-repair"
              onClick={() => void handleRepairRemote()}
              disabled={repairing}
              title="远端 JSON 被手动编辑或损坏时，用本机完整数据重写远端文件"
            >
              {repairing ? (
                <Loader2 size={13} className="spin" />
              ) : (
                <RefreshCw size={13} />
              )}
              {confirmRepair ? '确认用本机覆盖？' : '重建远端文件'}
            </button>
            <button
              type="button"
              className="text-button danger webdav-disconnect"
              onClick={handleDisconnect}
            >
              <Unplug size={13} />
              断开
            </button>
          </>
        )}
      </div>

      <div className="webdav-footnote">
        当前状态：{status === 'synced' ? '已同步' : status === 'syncing' ? '同步中' : status === 'error' ? '同步失败' : status === 'offline' ? '离线' : '未启用'}。
        两台设备使用同一个 WebDAV 文件即可合并；凭据只保存在本机。同步文件是普通 JSON，
        请不要在任务中保存密码等敏感信息。若同步文件被外部编辑损坏，不要继续手改，
        点击「重建远端文件」用本机数据恢复。
      </div>
    </div>
  )
}
