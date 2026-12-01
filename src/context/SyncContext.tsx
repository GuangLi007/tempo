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
  readWebDavConfig,
  syncWebDav,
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
  const inFlight = useRef(false)
  const queued = useRef(false)
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const retryDelay = useRef(5000)
  const mounted = useRef(true)

  const provider: SyncProvider = webdavConfig
    ? 'webdav'
    : cloudEnabled && user
      ? 'supabase'
      : 'local'
  const providerKey = `${provider}:${user?.id ?? ''}:${webdavConfig?.serverUrl ?? ''}:${
    webdavConfig?.filePath ?? ''
  }:${webdavConfig?.username ?? ''}`

  const providerRef = useRef(provider)
  const configRef = useRef(webdavConfig)
  const userRef = useRef(user)
  providerRef.current = provider
  configRef.current = webdavConfig
  userRef.current = user

  const pendingCount =
    useLiveQuery(async () => {
      const db = getDB()
      if (provider === 'supabase') {
        const tasks = await db.tasks.filter((task) => task.pending_sync === 1).count()
        const projects = await db.projects
          .filter((project) => project.pending_sync === 1)
          .count()
        return tasks + projects
      }
      if (provider === 'webdav' && lastSyncedAt) {
        const since = new Date(lastSyncedAt).getTime()
        if (Number.isNaN(since)) return 0
        const tasks = (await db.tasks.toArray()).filter(
          (task) => new Date(task.updated_at).getTime() > since,
        ).length
        const projects = (await db.projects.toArray()).filter(
          (project) => new Date(project.updated_at).getTime() > since,
        ).length
        return tasks + projects
      }
      return 0
    }, [provider, lastSyncedAt, user?.id]) ?? 0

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

  const scheduleRetry = useCallback(() => {
    if (providerRef.current === 'local') return
    if (retryTimer.current) clearTimeout(retryTimer.current)
    const wait = Math.min(retryDelay.current, 60000)
    retryTimer.current = setTimeout(() => {
      retryDelay.current = Math.min(retryDelay.current * 2, 60000)
      void syncRef.current()
    }, wait)
  }, [])

  const syncRef = useRef<() => Promise<void>>(async () => {})

  const performSync = useCallback(async () => {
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
      queued.current = true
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
        await syncWebDav(config)
      } else {
        if (!supabase || !currentUser) throw new Error('请先登录 Tempo 账号')
        await runSync(supabase, currentUser.id)
      }
      const syncedAt = await readLastSyncedAt()
      if (mounted.current) {
        setLastSyncedAt(syncedAt)
        setStatus('synced')
        setError(null)
      }
      retryDelay.current = 5000
    } catch (syncError) {
      if (mounted.current) {
        const message = friendlyError(syncError)
        setError(message)
        setStatus(!navigator.onLine ? 'offline' : 'error')
      }
      scheduleRetry()
    } finally {
      inFlight.current = false
      if (queued.current) {
        queued.current = false
        window.setTimeout(() => void syncRef.current(), 250)
      }
    }
  }, [scheduleRetry])

  syncRef.current = performSync

  useEffect(() => {
    setError(null)
    if (provider === 'local') {
      setStatus('local')
      setLastSyncedAt(null)
      return
    }
    setStatus(navigator.onLine ? 'syncing' : 'offline')
    void readLastSyncedAt().then((value) => {
      if (mounted.current) setLastSyncedAt(value)
    })
    void performSync()
  }, [providerKey, provider, performSync])

  useEffect(() => {
    if (provider === 'local') return

    const onDataChanged = () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current)
      debounceTimer.current = setTimeout(() => void syncRef.current(), 900)
    }
    const onOnline = () => void syncRef.current()
    const onOffline = () => setStatus('offline')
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
      if (retryTimer.current) clearTimeout(retryTimer.current)
    }
  }, [provider])

  const value = useMemo<SyncContextValue>(
    () => ({
      status,
      lastSyncedAt,
      error,
      pendingCount,
      syncNow: performSync,
      cloudEnabled,
      provider,
    }),
    [status, lastSyncedAt, error, pendingCount, performSync, provider],
  )

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>
}

export function useSync(): SyncContextValue {
  const context = useContext(SyncContext)
  if (!context) throw new Error('useSync must be used inside SyncProvider')
  return context
}
