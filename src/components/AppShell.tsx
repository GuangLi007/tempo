import { useEffect, useRef, useState } from 'react'
import { CalendarDays, LayoutDashboard, Menu, Plus, Sun } from 'lucide-react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { usePlanner } from '../context/PlannerContext'
import { Header } from './Header'
import { Sidebar } from './Sidebar'
import { TaskPanel } from './TaskPanel'
import { QuickAdd } from './QuickAdd'
import { SearchDialog } from './SearchDialog'
import { AiPanel } from './AiPanel'
import { Toast } from './Toast'

const MOBILE_TABS = [
  { path: '/', label: '概览', icon: LayoutDashboard, end: true },
  { path: '/today', label: '今天', icon: Sun },
  { path: '/calendar', label: '日历', icon: CalendarDays },
]

export function AppShell() {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { openQuickAdd, toast } = usePlanner()
  const pageRef = useRef<HTMLElement>(null)

  useEffect(() => {
    setDrawerOpen(false)
  }, [location.pathname])

  useEffect(() => {
    pageRef.current?.scrollTo({ top: 0 })
  }, [location.pathname])

  useEffect(() => {
    if (!drawerOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [drawerOpen])

  const moreActive = !MOBILE_TABS.some((tab) =>
    tab.end ? location.pathname === tab.path : location.pathname.startsWith(tab.path),
  )

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        跳到主要内容
      </a>
      <div
        className={`mobile-drawer-scrim${drawerOpen ? ' visible' : ''}`}
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
      />
      <Sidebar mobileOpen={drawerOpen} onNavigate={() => setDrawerOpen(false)} />

      <div className="app-main">
        <Header onOpenMenu={() => setDrawerOpen(true)} />
        <main className="page-scroll" ref={pageRef} id="main-content">
          <Outlet />
        </main>
      </div>

      <nav className="mobile-tabbar" aria-label="移动端导航">
        {MOBILE_TABS.slice(0, 2).map((tab) => {
          const Icon = tab.icon
          const active = tab.end
            ? location.pathname === tab.path
            : location.pathname.startsWith(tab.path)
          return (
            <button
              key={tab.path}
              type="button"
              className={`mobile-tab${active ? ' active' : ''}`}
              onClick={() => navigate(tab.path)}
            >
              <Icon size={19} />
              <span>{tab.label}</span>
            </button>
          )
        })}
        <button
          type="button"
          className="mobile-tab mobile-tab-add"
          onClick={() => openQuickAdd()}
          aria-label="新建任务"
        >
          <span className="mobile-add-circle">
            <Plus size={20} strokeWidth={2.4} />
          </span>
          <span>新建</span>
        </button>
        <button
          type="button"
          className={`mobile-tab${location.pathname.startsWith('/calendar') ? ' active' : ''}`}
          onClick={() => navigate('/calendar')}
        >
          <CalendarDays size={19} />
          <span>日历</span>
        </button>
        <button
          type="button"
          className={`mobile-tab${moreActive ? ' active' : ''}`}
          onClick={() => setDrawerOpen(true)}
        >
          <Menu size={19} />
          <span>更多</span>
        </button>
      </nav>

      <TaskPanel />
      <QuickAdd />
      <SearchDialog />
      <AiPanel />
      <Toast toast={toast} />
    </div>
  )
}
