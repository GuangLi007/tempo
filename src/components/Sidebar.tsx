import type { LucideIcon } from 'lucide-react'
import {
  CalendarClock,
  CalendarDays,
  ChevronRight,
  CircleCheck,
  Folder,
  Inbox,
  LayoutDashboard,
  Plus,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { usePlanner } from '../context/PlannerContext'
import { useSync } from '../context/SyncContext'
import { formatUpdatedAt, isTaskOnDay } from '../lib/dates'
import { BrandWordmark } from './Logo'
import { SyncBadge } from './SyncBadge'

const NAV: Array<{
  label: string
  path: string
  icon: LucideIcon
  countKey?: 'today' | 'completed'
  end?: boolean
}> = [
  { label: '概览', path: '/', icon: LayoutDashboard, end: true },
  { label: '今天', path: '/today', icon: Sun, countKey: 'today' },
  { label: '即将到来', path: '/upcoming', icon: CalendarClock },
  { label: '日历', path: '/calendar', icon: CalendarDays },
  { label: '项目', path: '/projects', icon: Folder },
  { label: '已完成', path: '/completed', icon: CircleCheck, countKey: 'completed' },
]

export function Sidebar({
  mobileOpen,
  onNavigate,
}: {
  mobileOpen: boolean
  onNavigate: () => void
}) {
  const { tasks, projects, openQuickAdd, openAi } = usePlanner()
  const { provider, lastSyncedAt, status } = useSync()
  const navigate = useNavigate()
  const now = new Date()

  const counts = {
    inbox: tasks.filter((task) => !task.project_id && task.status !== 'done').length,
    today: tasks.filter((task) => isTaskOnDay(task, now) && task.status !== 'done').length,
    completed: tasks.filter((task) => task.status === 'done').length,
  }

  return (
    <aside className={`sidebar${mobileOpen ? ' mobile-open' : ''}`}>
      <div className="sidebar-top">
        <Link to="/" className="brand-link" onClick={onNavigate} aria-label="Tempo 首页">
          <BrandWordmark />
        </Link>
        <button
          type="button"
          className="new-task-button"
          onClick={() => {
            onNavigate()
            openQuickAdd()
          }}
        >
          <span className="new-task-icon">
            <Plus size={15} strokeWidth={2.4} />
          </span>
          <span>新建任务</span>
          <kbd>N</kbd>
        </button>
      </div>

      <nav className="sidebar-nav" aria-label="主导航">
        {NAV.map((item) => {
          const Icon = item.icon
          const count = item.countKey ? counts[item.countKey] : 0
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.end}
              onClick={onNavigate}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <Icon size={16} strokeWidth={1.9} />
              <span className="nav-label">{item.label}</span>
              {count > 0 && <span className="nav-count">{count}</span>}
            </NavLink>
          )
        })}
      </nav>

      <section className="sidebar-projects">
        <div className="sidebar-section-header">
          <span>项目列表</span>
          <button
            type="button"
            className="icon-button subtle"
            aria-label="新建项目"
            title="新建项目"
            onClick={() => {
              onNavigate()
              navigate('/projects?new=1')
            }}
          >
            <Plus size={14} />
          </button>
        </div>
        <div className="project-nav-list">
          <NavLink
            to="/inbox"
            onClick={onNavigate}
            className={({ isActive }) =>
              `project-nav-item project-nav-inbox${isActive ? ' active' : ''}`
            }
          >
            <span className="project-nav-icon">
              <Inbox size={14} strokeWidth={2} />
            </span>
            <span className="project-nav-name">未归类</span>
            {counts.inbox > 0 && <span className="project-nav-count">{counts.inbox}</span>}
          </NavLink>
          {projects.length > 0 && <div className="project-nav-divider" aria-hidden="true" />}
          {projects.map((project) => {
            const openCount = tasks.filter(
              (task) => task.project_id === project.id && task.status !== 'done',
            ).length
            return (
              <NavLink
                key={project.id}
                to={`/projects/${project.id}`}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `project-nav-item${isActive ? ' active' : ''}`
                }
              >
                <span
                  className="project-dot"
                  style={{ background: project.color }}
                  aria-hidden="true"
                />
                <span className="project-nav-name">{project.name}</span>
                {openCount > 0 && <span className="project-nav-count">{openCount}</span>}
              </NavLink>
            )
          })}
          {projects.length === 0 && (
            <Link to="/projects?new=1" className="project-empty-link" onClick={onNavigate}>
              创建第一个项目
            </Link>
          )}
        </div>
      </section>

      <div className="sidebar-bottom">
        <button
          type="button"
          className="sidebar-ai-card"
          onClick={() => {
            onNavigate()
            openAi()
          }}
        >
          <span className="sidebar-ai-icon">
            <Sparkles size={14} />
          </span>
          <span>
            <strong>AI 计划助手</strong>
            <small>整理今天与接下来的安排</small>
          </span>
          <span className="sidebar-ai-beta">AI</span>
        </button>
        <Link to="/settings" className="sidebar-sync-card" onClick={onNavigate}>
          <div className="sidebar-sync-info">
            <SyncBadge compact />
            <span className="sidebar-sync-detail">
              {provider === 'local'
                ? '数据保存在此设备'
                : status === 'synced'
                  ? `${provider === 'webdav' ? '坚果云' : '云端'} · ${formatUpdatedAt(lastSyncedAt)}`
                  : status === 'syncing'
                    ? '正在同步本地修改'
                    : status === 'error'
                      ? '修改已保存在本地'
                      : '修改会在联网后同步'}
            </span>
          </div>
          <ChevronRight size={14} className="sidebar-sync-chevron" />
        </Link>
        <NavLink
          to="/settings"
          onClick={onNavigate}
          className={({ isActive }) => `nav-item${isActive ? ' active' : ''} settings-link`}
        >
          <Settings size={16} strokeWidth={1.9} />
          <span className="nav-label">设置</span>
        </NavLink>
      </div>
    </aside>
  )
}
