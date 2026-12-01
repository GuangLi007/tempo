import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, CheckCircle2, Circle, Search } from 'lucide-react'
import { usePlanner } from '../context/PlannerContext'
import { dueLabel, formatTimeRange, isTaskOnDay } from '../lib/dates'
import { ProjectPill } from './ProjectPill'

export function SearchDialog() {
  const { searchOpen, closeSearch, tasks, projects, projectMap, openTask } = usePlanner()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!searchOpen) return
    setQuery('')
    setActiveIndex(0)
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60)
    document.body.classList.add('modal-open')
    return () => {
      window.clearTimeout(timer)
      document.body.classList.remove('modal-open')
    }
  }, [searchOpen])

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    const sorted = tasks.slice().sort((a, b) => {
      if (a.status === 'done' && b.status !== 'done') return 1
      if (a.status !== 'done' && b.status === 'done') return -1
      return b.updated_at.localeCompare(a.updated_at)
    })
    if (!normalized) {
      const openTasks = sorted.filter((task) => task.status !== 'done')
      const todayTasks = openTasks.filter((task) => isTaskOnDay(task, new Date()))
      const seen = new Set<string>()
      return todayTasks
        .concat(openTasks)
        .filter((task) => {
          if (seen.has(task.id)) return false
          seen.add(task.id)
          return true
        })
        .slice(0, 5)
    }
    return sorted
      .filter((task) => {
        const project = task.project_id ? projectMap.get(task.project_id) : null
        return (
          task.title.toLowerCase().includes(normalized) ||
          task.description.toLowerCase().includes(normalized) ||
          project?.name.toLowerCase().includes(normalized)
        )
      })
      .slice(0, 9)
  }, [query, tasks, projectMap])

  useEffect(() => {
    setActiveIndex(0)
  }, [query])

  if (!searchOpen) return null

  const choose = (id: string) => {
    closeSearch()
    openTask(id)
  }

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      closeSearch()
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => Math.min(index + 1, Math.max(results.length - 1, 0)))
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) => Math.max(index - 1, 0))
    }
    if (event.key === 'Enter' && results[activeIndex]) {
      event.preventDefault()
      choose(results[activeIndex].id)
    }
  }

  return (
    <div className="modal-layer search-layer" role="presentation">
      <div className="modal-scrim" onClick={closeSearch} />
      <div
        className="search-dialog modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="搜索任务"
        onKeyDown={handleKeyDown}
      >
        <div className="search-input-row">
          <Search size={18} className="search-leading" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索任务、描述或项目…"
            aria-label="搜索"
          />
          <kbd>ESC</kbd>
        </div>

        <div className="search-results">
          <div className="search-section-label">
            {query ? '搜索结果' : '最近与今天'}
            {query && <span>{results.length} 个结果</span>}
          </div>
          {results.length === 0 ? (
            <div className="search-empty">
              <div className="search-empty-icon">
                <Search size={17} />
              </div>
              <p>没有找到与「{query}」相关的任务</p>
              <span>换一个关键词，或检查一下项目名称</span>
            </div>
          ) : (
            results.map((task, index) => {
              const project = task.project_id ? projectMap.get(task.project_id) : null
              const isActive = index === activeIndex
              return (
                <button
                  key={task.id}
                  type="button"
                  className={`search-result${isActive ? ' active' : ''}`}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => choose(task.id)}
                >
                  <span className="search-result-status">
                    {task.status === 'done' ? (
                      <CheckCircle2 size={16} />
                    ) : (
                      <Circle size={16} />
                    )}
                  </span>
                  <span className="search-result-body">
                    <span className="search-result-title">{task.title}</span>
                    <span className="search-result-meta">
                      {project && <ProjectPill project={project} />}
                      {task.start_at && <span>{formatTimeRange(task.start_at, task.end_at)}</span>}
                      {task.due_at && <span>截止 {dueLabel(task.due_at)}</span>}
                    </span>
                  </span>
                  <ArrowUpRight size={14} className="search-result-arrow" />
                </button>
              )
            })
          )}
        </div>

        <div className="search-footer">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> 浏览
          </span>
          <span>
            <kbd>↵</kbd> 打开任务
          </span>
          <span className="search-footer-projects">{projects.length} 个项目</span>
        </div>
      </div>
    </div>
  )
}
