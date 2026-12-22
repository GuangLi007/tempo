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
import { useSearchParams } from 'react-router-dom'
import type { Project, Task } from '../types'
import { getDB, notifyDataChanged } from '../data/db'
import { seedIfEmpty } from '../data/seed'
import { createTask } from '../data/models'
import { isAndroidShell, isElectronShell } from '../lib/platform'
import { syncNotifications } from '../lib/notifications'

export type Theme = 'dark' | 'light' | 'system'

interface QuickAddDefaults {
  date?: string
  projectId?: string | null
}

interface PlannerContextValue {
  tasks: Task[]
  projects: Project[]
  projectMap: Map<string, Project>
  loaded: boolean
  openTaskId: string | null
  openTask: (id: string) => void
  closeTask: () => void
  createAndOpenTask: () => Promise<void>
  quickAddOpen: boolean
  quickAddDefaults: QuickAddDefaults
  openQuickAdd: (defaults?: QuickAddDefaults) => void
  closeQuickAdd: () => void
  searchOpen: boolean
  openSearch: () => void
  closeSearch: () => void
  aiOpen: boolean
  openAi: () => void
  closeAi: () => void
  notify: (message: string, tone?: 'default' | 'success' | 'error') => void
  toast: { message: string; tone: 'default' | 'success' | 'error'; id: number } | null
  theme: Theme
  setTheme: (theme: Theme) => void
  displayName: string
  setDisplayName: (name: string) => void
  uiScale: number
  setUiScale: (scale: number) => void
}

const PlannerContext = createContext<PlannerContextValue | null>(null)

function applyTheme(theme: Theme): void {
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches
  const resolved = theme === 'system' ? (prefersDark ? 'dark' : 'light') : theme
  document.documentElement.dataset.theme = resolved
  const meta = document.querySelector('meta[name="theme-color"]')
  meta?.setAttribute('content', resolved === 'dark' ? '#0d0e11' : '#f6f5f2')
}

function readStoredTheme(): Theme {
  const stored = localStorage.getItem('tempo.theme')
  return stored === 'light' || stored === 'system' || stored === 'dark' ? stored : 'dark'
}

function readUiScale(): number {
  const stored = Number(localStorage.getItem('tempo.uiScale'))
  if (Number.isFinite(stored) && stored >= 0.85 && stored <= 1.4) return stored
  return isElectronShell ? 1.1 : 1
}

export function PlannerProvider({ children }: { children: ReactNode }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const openTaskId = searchParams.get('task')
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [quickAddDefaults, setQuickAddDefaults] = useState<QuickAddDefaults>({})
  const [searchOpen, setSearchOpen] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [toast, setToast] = useState<PlannerContextValue['toast']>(null)
  const [theme, setThemeState] = useState<Theme>(readStoredTheme)
  const [displayName, setDisplayNameState] = useState(
    () => localStorage.getItem('tempo.displayName') ?? '',
  )
  const [uiScale, setUiScaleState] = useState<number>(readUiScale)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const seeded = useRef(false)

  const allTasks = useLiveQuery(async () => {
    const rows = await getDB().tasks.toArray()
    return rows
      .filter((task) => !task.deleted_at)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
  }, [])

  const allProjects = useLiveQuery(async () => {
    const rows = await getDB().projects.toArray()
    return rows
      .filter((project) => !project.deleted_at)
      .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at))
  }, [])

  useEffect(() => {
    if (seeded.current) return
    seeded.current = true
    seedIfEmpty()
      .then(() => notifyDataChanged())
      .catch((error) => console.error('Failed to seed local data', error))
  }, [])

  // Mirror the unfinished tasks into the native notification layer. Skipping
  // the first `undefined` render avoids wiping the stored snapshot before
  // Dexie has finished loading.
  useEffect(() => {
    if (!isAndroidShell || !allTasks) return
    const sync = () => {
      void syncNotifications(allTasks)
    }
    const timer = window.setTimeout(sync, 800)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') sync()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [allTasks])

  useEffect(() => {
    applyTheme(theme)
    localStorage.setItem('tempo.theme', theme)
    if (theme !== 'system') return
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyTheme('system')
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [theme])

  const setTheme = useCallback((next: Theme) => setThemeState(next), [])

  const setDisplayName = useCallback((name: string) => {
    const next = name.trim().slice(0, 32)
    setDisplayNameState(next)
    localStorage.setItem('tempo.displayName', next)
  }, [])

  const setUiScale = useCallback((scale: number) => {
    const next = Math.min(1.4, Math.max(0.85, scale))
    setUiScaleState(next)
    localStorage.setItem('tempo.uiScale', String(next))
  }, [])

  useEffect(() => {
    if (!isElectronShell || !window.tempoDesktop?.setZoomFactor) return
    void window.tempoDesktop.setZoomFactor(uiScale).catch(() => {
      // Zoom is a preference; never block the app if the shell cannot apply it.
    })
  }, [uiScale])

  const notify = useCallback(
    (message: string, tone: 'default' | 'success' | 'error' = 'default') => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
      setToast({ message, tone, id: Date.now() })
      toastTimer.current = setTimeout(() => setToast(null), 3200)
    },
    [],
  )

  const openTask = useCallback(
    (id: string) => {
      const next = new URLSearchParams(searchParams)
      next.set('task', id)
      setSearchParams(next)
    },
    [searchParams, setSearchParams],
  )

  const closeTask = useCallback(() => {
    const next = new URLSearchParams(searchParams)
    next.delete('task')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  const createAndOpenTask = useCallback(async () => {
    const task = await createTask({ title: '未命名任务' })
    openTask(task.id)
  }, [openTask])

  const openQuickAdd = useCallback((defaults: QuickAddDefaults = {}) => {
    setQuickAddDefaults(defaults)
    setQuickAddOpen(true)
  }, [])
  const closeQuickAdd = useCallback(() => setQuickAddOpen(false), [])
  const openSearch = useCallback(() => setSearchOpen(true), [])
  const closeSearch = useCallback(() => setSearchOpen(false), [])
  const openAi = useCallback(() => {
    setQuickAddOpen(false)
    setSearchOpen(false)
    setAiOpen(true)
  }, [])
  const closeAi = useCallback(() => setAiOpen(false), [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
        return
      }
      if (typing) return
      if (event.key.toLowerCase() === 'n' && !event.metaKey && !event.ctrlKey) {
        event.preventDefault()
        setQuickAddDefaults({})
        setQuickAddOpen(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const projectMap = useMemo(
    () => new Map((allProjects ?? []).map((project) => [project.id, project])),
    [allProjects],
  )

  const value = useMemo<PlannerContextValue>(
    () => ({
      tasks: allTasks ?? [],
      projects: allProjects ?? [],
      projectMap,
      loaded: allTasks !== undefined && allProjects !== undefined,
      openTaskId,
      openTask,
      closeTask,
      createAndOpenTask,
      quickAddOpen,
      quickAddDefaults,
      openQuickAdd,
      closeQuickAdd,
      searchOpen,
      openSearch,
      closeSearch,
      aiOpen,
      openAi,
      closeAi,
      notify,
      toast,
      theme,
      setTheme,
      displayName,
      setDisplayName,
      uiScale,
      setUiScale,
    }),
    [
      allTasks,
      allProjects,
      projectMap,
      openTaskId,
      openTask,
      closeTask,
      createAndOpenTask,
      quickAddOpen,
      quickAddDefaults,
      openQuickAdd,
      closeQuickAdd,
      searchOpen,
      openSearch,
      closeSearch,
      aiOpen,
      openAi,
      closeAi,
      notify,
      toast,
      theme,
      setTheme,
      displayName,
      setDisplayName,
      uiScale,
      setUiScale,
    ],
  )

  return <PlannerContext.Provider value={value}>{children}</PlannerContext.Provider>
}

export function usePlanner(): PlannerContextValue {
  const context = useContext(PlannerContext)
  if (!context) throw new Error('usePlanner must be used inside PlannerProvider')
  return context
}
