import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  Cloud,
  Download,
  HardDrive,
  HelpCircle,
  Keyboard,
  Laptop,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  WifiOff,
} from 'lucide-react'
import { usePlanner, type Theme } from '../context/PlannerContext'
import { useSync } from '../context/SyncContext'
import { useAuth } from '../context/AuthContext'
import { PageHeader } from '../components/PageHeader'
import { exportData, importData } from '../lib/dataTransfer'
import { clearAllData, resetDemoData } from '../data/seed'
import { formatUpdatedAt } from '../lib/dates'
import { SyncBadge } from '../components/SyncBadge'
import { isAndroidShell, isElectronShell, isNativeShell } from '../lib/platform'
import { WebDavSettings } from '../components/WebDavSettings'
import { AiSettings } from '../components/AiSettings'
import { NotificationSettings } from '../components/NotificationSettings'
import { readWebDavConfig, wipeWebDavData } from '../lib/webdav'

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const THEMES: Array<{
  id: Theme
  label: string
  description: string
  icon: typeof Moon
}> = [
  { id: 'dark', label: '深色', description: '安静、专注', icon: Moon },
  { id: 'light', label: '浅色', description: '明亮、轻盈', icon: Sun },
  { id: 'system', label: '跟随系统', description: '自动切换', icon: Monitor },
]

export function Settings() {
  const {
    tasks,
    projects,
    theme,
    setTheme,
    displayName,
    setDisplayName,
    notify,
    uiScale,
    setUiScale,
  } = usePlanner()
  const { status, lastSyncedAt, error, pendingCount, syncNow, cloudEnabled, provider } =
    useSync()
  const { user, signOut } = useAuth()
  const [nameDraft, setNameDraft] = useState(displayName)
  const [importing, setImporting] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [confirmDemo, setConfirmDemo] = useState(false)
  const [resetBusy, setResetBusy] = useState<'clear' | 'demo' | null>(null)
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(isNativeShell)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [activeSection, setActiveSection] = useState('settings-account')

  useEffect(() => {
    setNameDraft(displayName)
  }, [displayName])

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id)
          }
        })
      },
      { rootMargin: '-20% 0px -60% 0px' }
    )

    const sections = document.querySelectorAll('.settings-card')
    sections.forEach((section) => observer.observe(section))

    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as InstallPromptEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setInstallPrompt(null)
    }
    if (!isNativeShell) {
      window.addEventListener('beforeinstallprompt', onPrompt)
      window.addEventListener('appinstalled', onInstalled)
      if (window.matchMedia('(display-mode: standalone)').matches) setInstalled(true)
    }
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const activeTasks = tasks.filter((task) => task.status !== 'done').length
  const completedTasks = tasks.filter((task) => task.status === 'done').length
  const userInitial = (displayName.trim()[0] || user?.email?.[0] || 'T').toUpperCase()
  const isIOS = useMemo(
    () => /iPad|iPhone|iPod/.test(navigator.userAgent),
    [],
  )

  // HashRouter is used in the Android shell, so raw `#section` anchors would be
  // treated as routes. Scrolling explicitly keeps the same behavior everywhere.
  const jumpToSection = (id: string) => (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const handleExport = async () => {
    const count = await exportData()
    notify(`已导出 ${count} 条数据`, 'success')
  }

  const handleImportClick = () => fileInputRef.current?.click()

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setImporting(true)
    try {
      const result = await importData(file)
      notify(`已导入 ${result.tasks} 个任务、${result.projects} 个项目`, 'success')
    } catch (importError) {
      notify(
        importError instanceof Error ? importError.message : '导入失败，请检查文件',
        'error',
      )
    } finally {
      setImporting(false)
    }
  }

  const wipeRemoteIfNeeded = async () => {
    if (provider !== 'webdav') return
    const config = readWebDavConfig()
    if (!config) throw new Error('WebDAV 配置不存在，无法清除云端数据')
    await wipeWebDavData(config)
  }

  const handleClear = async () => {
    if (!confirmClear) {
      setConfirmClear(true)
      window.setTimeout(() => setConfirmClear(false), 5000)
      return
    }
    setResetBusy('clear')
    try {
      await wipeRemoteIfNeeded()
      await clearAllData()
      setConfirmClear(false)
      notify(
        provider === 'webdav'
          ? '本机与 WebDAV 中的任务、项目已清除'
          : '所有本地数据已清除',
      )
    } catch (error) {
      notify(
        error instanceof Error ? error.message : '清除失败，请稍后重试',
        'error',
      )
    } finally {
      setResetBusy(null)
    }
  }

  const handleResetDemo = async () => {
    if (!confirmDemo) {
      setConfirmDemo(true)
      window.setTimeout(() => setConfirmDemo(false), 5000)
      return
    }
    setResetBusy('demo')
    try {
      // Wipe remote tombstones first so old synced examples cannot merge back
      // with the freshly recreated sample set.
      await wipeRemoteIfNeeded()
      await resetDemoData()
      setConfirmDemo(false)
      notify(
        provider === 'webdav'
          ? '示例数据已恢复，旧的同步数据已清理'
          : '示例数据已恢复',
        'success',
      )
    } catch (error) {
      notify(
        error instanceof Error ? error.message : '恢复示例失败，请稍后重试',
        'error',
      )
    } finally {
      setResetBusy(null)
    }
  }

  const handleInstall = async () => {
    if (!installPrompt) return
    await installPrompt.prompt()
    const choice = await installPrompt.userChoice
    if (choice.outcome === 'accepted') {
      setInstalled(true)
      setInstallPrompt(null)
    }
  }

  return (
    <div className="page settings-page">
      <PageHeader
        eyebrow="偏好与数据"
        title="设置"
        description="管理你的工作区、外观与本地数据。"
      />

      <div className="settings-layout">
        <aside className="settings-nav">
          <a href="#settings-account" onClick={jumpToSection('settings-account')} className={activeSection === 'settings-account' ? 'active' : ''}>账户与工作区</a>
          <a href="#settings-sync" onClick={jumpToSection('settings-sync')} className={activeSection === 'settings-sync' ? 'active' : ''}>同步</a>
          <a href="#settings-ai" onClick={jumpToSection('settings-ai')} className={activeSection === 'settings-ai' ? 'active' : ''}>AI 助手</a>
          <a href="#settings-appearance" onClick={jumpToSection('settings-appearance')} className={activeSection === 'settings-appearance' ? 'active' : ''}>外观</a>
          {isAndroidShell && (
            <a href="#settings-notifications" onClick={jumpToSection('settings-notifications')} className={activeSection === 'settings-notifications' ? 'active' : ''}>通知与锁屏</a>
          )}
          <a href="#settings-data" onClick={jumpToSection('settings-data')} className={activeSection === 'settings-data' ? 'active' : ''}>数据</a>
          <a href="#settings-app" onClick={jumpToSection('settings-app')} className={activeSection === 'settings-app' ? 'active' : ''}>应用与支持</a>
        </aside>

        <div className="settings-content">
          <section id="settings-account" className="settings-card">
            <div className="settings-card-header">
              <div>
                <h2>账户与工作区</h2>
                <p>这是只属于你的个人空间。</p>
              </div>
            </div>
            <div className="profile-row">
              <div className="profile-avatar">{userInitial}</div>
              <div className="profile-fields">
                <label className="field compact">
                  <span className="field-label">显示名称</span>
                  <input
                    value={nameDraft}
                    placeholder="怎么称呼你？"
                    maxLength={32}
                    onChange={(event) => setNameDraft(event.target.value)}
                    onBlur={() => {
                      setDisplayName(nameDraft)
                      notify('显示名称已保存')
                    }}
                  />
                </label>
                <div className="profile-workspace">
                  <span>{cloudEnabled ? '云端工作区' : '本地个人空间'}</span>
                  <span className="dot-separator">·</span>
                  <span>{projects.length} 个项目 · {activeTasks} 项待完成</span>
                </div>
              </div>
            </div>
            {cloudEnabled && user && (
              <div className="account-row">
                <div className="account-email">
                  <Cloud size={15} />
                  <div>
                    <span>{user.email}</span>
                    <small>已启用跨设备同步</small>
                  </div>
                </div>
                <button
                  type="button"
                  className="button ghost small"
                  onClick={() => void signOut()}
                >
                  <LogOut size={14} />
                  退出登录
                </button>
              </div>
            )}
            {!cloudEnabled && (
              <div className="local-mode-note">
                <HardDrive size={15} />
                <div>
                  <strong>本地优先模式</strong>
                  <p>
                    所有任务都保存在这台设备上，无需登录即可离线使用。
                    可以在下方启用坚果云 WebDAV 同步，或在构建时配置 Supabase。
                  </p>
                </div>
              </div>
            )}
          </section>

          <section id="settings-sync" className="settings-card">
            <div className="settings-card-header">
              <div>
                <h2>同步</h2>
                <p>本地优先。修改会按同步设置上传；WebDAV 默认每 15 分钟检查一次。</p>
              </div>
              <div className="sync-header-badges">
                <span className="sync-provider-chip">
                  {provider === 'webdav'
                    ? '坚果云 WebDAV'
                    : provider === 'supabase'
                      ? 'Supabase'
                      : '本地模式'}
                </span>
                <SyncBadge />
              </div>
            </div>

            <div className="sync-status-grid">
              <div className="sync-status-item">
                <span className="sync-status-label">
                  {status === 'syncing' ? (
                    <RefreshCw size={13} className="spin" />
                  ) : status === 'offline' ? (
                    <WifiOff size={13} />
                  ) : (
                    <Cloud size={13} />
                  )}
                  当前状态
                </span>
                <strong>
                  {provider === 'local'
                    ? '仅本地'
                    : status === 'synced'
                      ? '已同步'
                      : status === 'syncing'
                        ? '同步中'
                        : status === 'offline'
                          ? '离线'
                          : '同步失败'}
                </strong>
              </div>
              <div className="sync-status-item">
                <span className="sync-status-label">上次成功同步</span>
                <strong>
                  {provider === 'local' ? '未启用' : formatUpdatedAt(lastSyncedAt)}
                </strong>
              </div>
              <div className="sync-status-item">
                <span className="sync-status-label">等待同步</span>
                <strong>
                  {provider === 'local'
                    ? '不适用'
                    : provider === 'webdav'
                      ? pendingCount > 0
                        ? '有本地修改'
                        : '没有待同步修改'
                      : `${pendingCount} 项修改`}
                </strong>
              </div>
            </div>

            {error && <div className="settings-error">{error}</div>}

            <div className="settings-inline-actions">
              {provider !== 'local' ? (
                <button
                  type="button"
                  className="button secondary small"
                  onClick={() => void syncNow()}
                  disabled={status === 'syncing'}
                >
                  <RefreshCw size={14} className={status === 'syncing' ? 'spin' : ''} />
                  立即同步
                </button>
              ) : (
                <div className="sync-explainer">
                  <Cloud size={14} />
                  未启用同步，当前数据仅保存在此设备。
                </div>
              )}
            </div>

            <WebDavSettings />

            <div className="sync-rule-note">
              冲突规则：同一条记录以最后修改时间为准；同步失败时本地修改不会被覆盖，
              WebDAV 会在下次定时同步或点击「立即同步」时重试。
              使用 WebDAV 时以文件内每条记录的更新时间合并，上传前会用 ETag 检查远端是否被其他设备修改；
              空闲检查只发 HEAD，不会反复下载或上传整个文件。
            </div>
          </section>

          <section id="settings-ai" className="settings-card">
            <div className="settings-card-header">
              <div>
                <h2>AI 计划助手</h2>
                <p>用 AI 重排任务、补充计划，改动确认后才会写入。</p>
              </div>
            </div>
            <AiSettings />
          </section>

          <section id="settings-appearance" className="settings-card">
            <div className="settings-card-header">
              <div>
                <h2>外观</h2>
                <p>选择一个让你感到安静的工作环境。</p>
              </div>
            </div>
            <div className="theme-options">
              {THEMES.map((option) => {
                const Icon = option.icon
                return (
                  <button
                    key={option.id}
                    type="button"
                    className={`theme-option${theme === option.id ? ' active' : ''}`}
                    onClick={() => setTheme(option.id)}
                  >
                    <span className={`theme-preview theme-preview-${option.id}`}>
                      <span className="preview-sidebar" />
                      <span className="preview-main">
                        <span />
                        <span />
                        <span />
                      </span>
                    </span>
                    <span className="theme-option-label">
                      <span className="theme-option-name">
                        <Icon size={14} />
                        {option.label}
                      </span>
                      <span className="theme-option-description">{option.description}</span>
                    </span>
                    {theme === option.id && (
                      <span className="theme-check">
                        <Check size={11} strokeWidth={3} />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            {isElectronShell && (
              <div className="ui-scale-setting">
                <div className="ui-scale-copy">
                  <span className="field-label">Windows 界面大小</span>
                  <p>缩放整个窗口的字体与间距，立即生效并记住选择。</p>
                </div>
                <div className="ui-scale-options" role="group" aria-label="界面缩放">
                  {[
                    { value: 0.9, label: '紧凑', hint: '90%' },
                    { value: 1, label: '标准', hint: '100%' },
                    { value: 1.1, label: '较大', hint: '110%' },
                    { value: 1.2, label: '特大', hint: '120%' },
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={Math.abs(uiScale - option.value) < 0.01 ? 'active' : ''}
                      onClick={() => setUiScale(option.value)}
                    >
                      <span>{option.label}</span>
                      <small>{option.hint}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          <NotificationSettings />

          <section id="settings-data" className="settings-card">
            <div className="settings-card-header">
              <div>
                <h2>数据</h2>
                <p>你的数据属于你。随时导出、备份或迁移。</p>
              </div>
              <span className="data-summary">
                {activeTasks + completedTasks} 个任务 · {projects.length} 个项目
              </span>
            </div>

            <div className="settings-action-row">
              <div className="settings-action-copy">
                <Download size={16} />
                <div>
                  <strong>导出为 JSON</strong>
                  <p>包含所有任务、项目与时间记录。</p>
                </div>
              </div>
              <button
                type="button"
                className="button ghost small"
                onClick={() => void handleExport()}
              >
                导出
              </button>
            </div>

            <div className="settings-action-row">
              <div className="settings-action-copy">
                <Upload size={16} />
                <div>
                  <strong>从备份导入</strong>
                  <p>相同 ID 的任务以更新时间较新的版本为准。</p>
                </div>
              </div>
              <button
                type="button"
                className="button ghost small"
                onClick={handleImportClick}
                disabled={importing}
              >
                {importing ? '导入中…' : '选择文件'}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(event) => void handleFileChange(event)}
              />
            </div>

            {!cloudEnabled && (
              <div className="settings-action-row">
                <div className="settings-action-copy">
                  <RotateCcw size={16} />
                  <div>
                    <strong>恢复示例数据</strong>
                    <p>
                      清空现有内容并重新载入一组演示任务
                      {provider === 'webdav' ? '；会同时清理 WebDAV 中的旧同步记录' : ''}。
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className={`button ghost small${confirmDemo ? ' danger' : ''}`}
                  onClick={() => void handleResetDemo()}
                  disabled={resetBusy !== null}
                >
                  {resetBusy === 'demo'
                    ? '清理并恢复中…'
                    : confirmDemo
                      ? '确认恢复？'
                      : '恢复示例'}
                </button>
              </div>
            )}

            <div className="settings-action-row danger-row">
              <div className="settings-action-copy">
                <Trash2 size={16} />
                <div>
                  <strong>清除所有数据</strong>
                  <p>
                    {provider === 'webdav'
                      ? '永久删除本机与 WebDAV 同步文件中的全部任务和项目；其他设备下次同步后会一并清空。'
                      : '永久删除此工作区内的全部任务与项目，操作无法撤销。'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className={`button small${confirmClear ? ' danger-solid' : ' danger-ghost'}`}
                onClick={() => void handleClear()}
                disabled={resetBusy !== null}
              >
                {resetBusy === 'clear'
                  ? '清除中…'
                  : confirmClear
                    ? '再次点击确认清除'
                    : '清除数据'}
              </button>
            </div>
          </section>

          <section id="settings-app" className="settings-card">
            <div className="settings-card-header">
              <div>
                <h2>应用与支持</h2>
                <p>安装到桌面，像原生应用一样使用 Tempo。</p>
              </div>
            </div>

            <div className="settings-action-row">
              <div className="settings-action-copy">
                {installPrompt ? <Smartphone size={16} /> : <Laptop size={16} />}
                <div>
                  <strong>{installed ? '已安装' : '安装 Tempo'}</strong>
                  <p>
                    {isElectronShell
                      ? 'Tempo 正在作为 Windows 桌面应用运行。'
                      : isAndroidShell
                        ? 'Tempo 正在作为 Android 应用运行。'
                        : installed
                          ? 'Tempo 已作为独立应用运行。'
                          : installPrompt
                            ? '支持 Windows、macOS、Linux 与移动设备。'
                            : isIOS
                              ? '在 Safari 中点击分享，然后选择「添加到主屏幕」。'
                              : '使用浏览器菜单中的「安装应用」即可添加。'}
                  </p>
                </div>
              </div>
              {installPrompt && !installed && (
                <button
                  type="button"
                  className="button ghost small"
                  onClick={() => void handleInstall()}
                >
                  安装
                </button>
              )}
            </div>

            <div className="shortcut-card">
              <div className="shortcut-header">
                <Keyboard size={15} />
                <span>键盘快捷键</span>
              </div>
              <div className="shortcut-grid">
                <span>搜索任务</span>
                <span><kbd>⌘</kbd><kbd>K</kbd></span>
                <span>新建任务</span>
                <span><kbd>N</kbd></span>
                <span>关闭面板</span>
                <span><kbd>Esc</kbd></span>
              </div>
            </div>

            <div className="about-row">
              <div className="about-brand">
                <div className="about-mark">T</div>
                <div>
                  <strong>Tempo</strong>
                  <span>个人任务与时间管理 · V1.3.0</span>
                </div>
              </div>
              <span className="about-local">
                <HelpCircle size={13} />
                Local-first · Android · Windows
              </span>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
