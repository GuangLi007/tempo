import { Menu } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { usePlanner } from '../context/PlannerContext'
import { formatLongDate } from '../lib/dates'

const TITLES: Record<string, string> = {
  '/': '概览',
  '/inbox': '未归类',
  '/today': '今天',
  '/upcoming': '即将到来',
  '/calendar': '日历',
  '/projects': '项目',
  '/completed': '已完成',
  '/settings': '设置',
}

export function Header({ onOpenMenu }: { onOpenMenu: () => void }) {
  const location = useLocation()
  const { projects } = usePlanner()
  const projectId = location.pathname.startsWith('/projects/')
    ? location.pathname.split('/')[2]
    : null
  const project = projectId ? projects.find((item) => item.id === projectId) : null
  const title = project?.name ?? TITLES[location.pathname] ?? 'Tempo'

  return (
    <header className={`app-header${location.pathname === '/' ? ' header-home' : ''}`}>
      <div className="header-left">
        <button
          type="button"
          className="icon-button menu-button"
          aria-label="打开导航"
          onClick={onOpenMenu}
        >
          <Menu size={19} />
        </button>
        <div className="header-crumb">
          <span className="header-crumb-root">Tempo</span>
          <span className="header-crumb-divider">/</span>
          <span className="header-crumb-current">{title}</span>
        </div>
        <span className="header-date">{formatLongDate(new Date())}</span>
      </div>
    </header>
  )
}
