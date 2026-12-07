import { Menu, Plus, Search, Sparkles } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { usePlanner } from '../context/PlannerContext'
import { formatLongDate } from '../lib/dates'
import { SyncBadge } from './SyncBadge'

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
  const { openQuickAdd, openSearch, openAi, projects, displayName } = usePlanner()
  const projectId = location.pathname.startsWith('/projects/')
    ? location.pathname.split('/')[2]
    : null
  const project = projectId ? projects.find((item) => item.id === projectId) : null
  const title = project?.name ?? TITLES[location.pathname] ?? 'Tempo'
  const initial = (displayName.trim()[0] || 'T').toUpperCase()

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

      <div className="header-actions">
        <span className="header-sync">
          <SyncBadge />
        </span>
        <button
          type="button"
          className="ai-trigger header-ai"
          onClick={openAi}
          title="AI 计划助手"
        >
          <Sparkles size={14} />
          <span>AI 整理</span>
        </button>
        <button type="button" className="search-trigger header-search" onClick={openSearch}>
          <Search size={14} strokeWidth={2} />
          <span>搜索任务</span>
          <kbd>⌘ K</kbd>
        </button>
        <Link to="/settings" className="avatar header-avatar" aria-label="打开设置">
          {initial}
        </Link>
        <button
          type="button"
          className="button primary header-add-button header-new"
          onClick={() => openQuickAdd()}
        >
          <Plus size={15} strokeWidth={2.4} />
          <span>新建</span>
        </button>
      </div>
    </header>
  )
}
