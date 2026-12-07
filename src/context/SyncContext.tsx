import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { SyncState, SyncStatus } from '../types'
import { useAuth } from './AuthContext'
import { cloudEnabled, supabase } from '../lib/supabase'
import { getDB } from '../data/db'
import { readLastSyncedAt, runSync } from '../lib/sync'
import {
  WEBDAV_CONFIG_EVENT,
  markWebDavDirty,
  readWebDavConfig,
  readWebDavDirtyRevision,
  syncWebDavSmart,
  type WebDavConfig,
} from '../lib/webdav'

export type SyncProvider = 'local' | 'supabase' | 'webdav'

interface SyncContextValue extends SyncState {
  syncNow: () => Promise<void>
  cloudEnabled: boolean
  provider: SyncProvider
}

const SyncContext = createContext<SyncContextValue | null>(null)

function friendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  if (/fetch|network|failed to fetch|load failed|不可用|连接/i.test(message)) {
    return message.length > 120 ? '网络连接中断，修改已保存在本地' : message
  }
  if (/jwt|session|auth/i.test(message)) {
    return '登录状态已过期，请重新登录'
  }
  return message || '同步失败，将自动重试'
}

export function SyncProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [webdavConfig, setWebdavConfig] = useState<WebDavConfig | null>(() =>
    readWebDavConfig(),
  )
  const [status, setStatus] = useState<SyncStatus>('local')
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [webdavDirty, setWebdavDirty] = useState(
    () => readWebDavDirtyRevision() > 0,
  )
  const inFlight = useRef(false)
  const queued = useRef(false)
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mounted = useRef(true)

  const provider: SyncProvider = webdavConfig
    ? 'webdav'
    : cloudEnabled && user
      ? 'supabase'
      : 'local'
  const providerKey = `${provider}:${user?.id ?? ''}:${webdavConfig?.serverUrl ?? ''}:${
    webdavConfig?.filePath ?? ''
  }:${webdavConfig?.username ?? ''}:${webdavConfig?.syncMode ?? ''}:${
    webdavConfig?.autoSync ?? ''
  }:${webdavConfig?.intervalMinutes ?? ''}`

  const providerRef = useRef(provider)
  const configRef = useRef(webdavConfig)
  const userRef = useRef(user)
  providerRef.current = provider
  configRef.current = webdavConfig
  userRef.current = user

  const dbPendingCount =
    useLiveQuery(async () => {
      if (provider !== 'supabase') return 0
      const db = getDB()
      const tasks = await db.tasks.filter((task) => task.pending_sync === 1).count()
      const projects = await db.projects
        .filter((project) => project.pending_sync === 1)
        .count()
      return tasks + projects
    }, [provider, user?.id]) ?? 0

  const pendingCount =
    provider === 'webdav' ? (webdavDirty ? 1 : 0) : dbPendingCount

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    const reload = () => setWebdavConfig(readWebDavConfig())
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'tempo.webdav') reload()
    }
    window.addEventListener(WEBDAV_CONFIG_EVENT, reload)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(WEBDAV_CONFIG_EVENT, reload)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const syncRef = useRef<(manual?: boolean) => Promise<void>>(async () => {})

  const performSync = useCallback(async (manual = false) => {
    const currentProvider = providerRef.current
    const config = configRef.current
    const currentUser = userRef.current

    if (currentProvider === 'local') {
      if (mounted.current) setStatus('local')
      return
    }
    if (!navigator.onLine) {
      if (mounted.current) setStatus('offline')
      return
    }
    if (inFlight.current) {
      if (manual) queued.current = true
      return
    }

    inFlight.current = true
    if (mounted.current) {
      setStatus('syncing')
      setError(null)
    }
    try {
      if (currentProvider === 'webdav') {
        if (!config) throw new Error('请先配置 WebDAV 同步')
        await syncWebDavSmart(config, manual)
      } else {
        if (!supabase || !currentUser) throw new Error('请先登录 Tempo 账号')
        await runSync(supabase, currentUser.id)
      }
      const syncedAt = await readLastSyncedAt()
      if (mounted.current) {
        setLastSyncedAt(syncedAt)
        setWebdavDirty(readWebDavDirtyRevision() > 0)
        setStatus('synced')
        setError(null)
      }
    } catch (syncError) {
      if (mounted.current) {
        const message = friendlyError(syncError)
        setError(message)
        setStatus(!navigator.onLine ? 'offline' : 'error')
      }
    } finally {
      inFlight.current = false
      if (queued.current) {
        queued.current = false
        window.setTimeout(() => void syncRef.current(true), 250)
      }
    }
  }, [])

  syncRef.current = performSync

  useEffect(() => {
    setError(null)
    if (provider === 'local') {
      setStatus('local')
      setLastSyncedAt(null)
      return
    }
    setStatus(navigator.onLine ? 'synced' : 'offline')
    setWebdavDirty(readWebDavDirtyRevision() > 0)
    void readLastSyncedAt().then((value) => {
      if (mounted.current) setLastSyncedAt(value)
    })
    // Supabase keeps its original near-real-time behavior. WebDAV is driven by
    // the scheduled/manual sync effect below.
    if (provider === 'supabase') void performSync()
  }, [providerKey, provider, performSync])

  useEffect(() => {
    if (provider !== 'webdav' || !webdavConfig?.autoSync) return

    const intervalMs = Math.max(5, webdavConfig.intervalMinutes) * 60_000
    let initialTimer: ReturnType<typeof setTimeout> | null = null
    let interval: ReturnType<typeof setInterval> | null = null

    if (navigator.onLine) {
      void readLastSyncedAt().then((lastSynced) => {
        if (!mounted.current) return
        const last = lastSynced ? new Date(lastSynced).getTime() : 0
        const due = !last || Date.now() - last >= intervalMs
        if (due) {
          initialTimer = setTimeout(() => void syncRef.current(false), 1200)
        }
      })
    }

    interval = setInterval(() => {
      if (navigator.onLine) void syncRef.current(false)
    }, intervalMs)

    return () => {
      if (initialTimer) clearTimeout(initialTimer)
      if (interval) clearInterval(interval)
    }
  }, [
    provider,
    providerKey,
    webdavConfig?.autoSync,
    webdavConfig?.intervalMinutes,
  ])

  useEffect(() => {
    if (provider === 'local') return

    const onOffline = () => setStatus('offline')

    if (provider === 'webdav') {
      // Local edits stay local until the configured interval or a manual sync.
      // Do not sync on every edit, focus change, or 30-second poll.
      const onDataChanged = () => {
        markWebDavDirty()
        setWebdavDirty(true)
      }
      window.addEventListener('tempo:data-changed', onDataChanged)
      window.addEventListener('offline', onOffline)
      return () => {
        window.removeEventListener('tempo:data-changed', onDataChanged)
        window.removeEventListener('offline', onOffline)
      }
    }

    const onDataChanged = () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current)
      debounceTimer.current = setTimeout(() => void syncRef.current(), 900)
    }
    const onOnline = () => void syncRef.current()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void syncRef.current()
    }
    window.addEventListener('tempo:data-changed', onDataChanged)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisible)
    const interval = window.setInterval(() => void syncRef.current(), 30000)

    return () => {
      window.removeEventListener('tempo:data-changed', onDataChanged)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(interval)
      if (debounceTimer.current) clearTimeout(debounceTimer.current)
    }
  }, [provider])

  const syncNow = useCallback(() => performSync(true), [performSync])

  const value = useMemo<SyncContextValue>(
    () => ({
      status,
      lastSyncedAt,
      error,
      pendingCount,
      syncNow,
      cloudEnabled,
      provider,
    }),
    [status, lastSyncedAt, error, pendingCount, syncNow, provider],
  )

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>
}

export function useSync(): SyncContextValue {
  const context = useContext(SyncContext)
  if (!context) throw new Error('useSync must be used inside SyncProvider')
  return context
}
