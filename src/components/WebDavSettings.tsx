import { useState } from 'react'
import {
  Check,
  Cloud,
  Eye,
  EyeOff,
  Loader2,
  PlugZap,
  Unplug,
} from 'lucide-react'
import { usePlanner } from '../context/PlannerContext'
import { useSync } from '../context/SyncContext'
import {
  DEFAULT_WEBDAV_PATH,
  DEFAULT_WEBDAV_SERVER,
  clearWebDavConfig,
  readWebDavConfig,
  saveWebDavConfig,
  testWebDavConnection,
  type WebDavConfig,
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
  const [showPassword, setShowPassword] = useState(false)
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'error'
    message: string
  } | null>(null)

  const draft = (): WebDavConfig => ({
    serverUrl,
    username,
    password,
    filePath,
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
      notify('坚果云同步已启用，正在同步…', 'success')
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
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="坚果云应用密码"
                autoComplete="new-password"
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
          <span className="field-label">同步文件路径</span>
          <input
            value={filePath}
            onChange={(event) => setFilePath(event.target.value)}
            placeholder={DEFAULT_WEBDAV_PATH}
            spellCheck={false}
          />
        </label>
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
          {provider === 'webdav' ? '更新并同步' : '保存并启用同步'}
        </button>
        {provider === 'webdav' && (
          <button
            type="button"
            className="text-button danger webdav-disconnect"
            onClick={handleDisconnect}
          >
            <Unplug size={13} />
            断开
          </button>
        )}
      </div>

      <div className="webdav-footnote">
        当前状态：{status === 'synced' ? '已同步' : status === 'syncing' ? '同步中' : status === 'error' ? '同步失败' : status === 'offline' ? '离线' : '未启用'}。
        两台设备使用同一个 WebDAV 文件即可合并；凭据只保存在本机。同步文件是普通 JSON，
        请不要在任务中保存密码等敏感信息。
      </div>
    </div>
  )
}
