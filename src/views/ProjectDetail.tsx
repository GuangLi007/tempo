import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Pencil,
  Plus,
} from 'lucide-react'
import { usePlanner } from '../context/PlannerContext'
import type { Filters } from '../types'
import { applyFilters, countByStatus } from '../lib/taskFilters'
import { FilterBar, type DateFilter } from '../components/FilterBar'
import { TaskRow } from '../components/TaskRow'
import { EmptyState } from '../components/EmptyState'
import { ProjectDialog } from '../components/ProjectDialog'

export function ProjectDetail() {
  const { projectId } = useParams()
  const navigate = useNavigate()
  const { projects, tasks, projectMap, openTask, openQuickAdd } = usePlanner()
  const [filters, setFilters] = useState<Filters>({ status: 'all', priority: 'all' })
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const [editing, setEditing] = useState(false)
  const project = projects.find((item) => item.id === projectId)

  const projectTasks = useMemo(
    () =>
      tasks
        .filter((task) => task.project_id === projectId)
        .slice()
        .sort((a, b) => {
          const rank = { in_progress: 0, todo: 1, done: 2 }
          if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status]
          return (a.start_at ?? a.due_at ?? '9999').localeCompare(
            b.start_at ?? b.due_at ?? '9999',
          )
        }),
    [tasks, projectId],
  )

  if (!project) {
    return (
      <div className="page">
        <div className="page-not-found">
          <h1>项目不存在</h1>
          <p>它可能已被删除，或者链接已经失效。</p>
          <Link to="/projects" className="button secondary">
            返回项目
          </Link>
        </div>
      </div>
    )
  }

  const doneCount = projectTasks.filter((task) => task.status === 'done').length
  const openCount = projectTasks.length - doneCount
  const percent = projectTasks.length
    ? Math.round((doneCount / projectTasks.length) * 100)
    : 0

  const counts = countByStatus(
    applyFilters(
      projectTasks,
      { ...filters, status: 'all' },
      dateFilter,
    ),
  )
  const filtered = applyFilters(projectTasks, filters, dateFilter)

  return (
    <div className="page list-page">
      <Link to="/projects" className="back-link">
        <ArrowLeft size={14} />
        所有项目
      </Link>

      <header
        className="project-detail-hero"
        style={{ '--project-color': project.color } as React.CSSProperties}
      >
        <div className="project-detail-top">
          <div
            className="project-detail-mark"
            style={{
              background: `color-mix(in srgb, ${project.color} 16%, transparent)`,
            }}
          >
            <span style={{ background: project.color }} />
          </div>
          <div className="project-detail-heading">
            <div className="eyebrow">项目</div>
            <div className="project-title-row">
              <h1>{project.name}</h1>
              <button
                type="button"
                className="icon-button subtle"
                onClick={() => setEditing(true)}
                aria-label="编辑项目"
              >
                <Pencil size={14} />
              </button>
            </div>
            <p>{project.description || '还没有项目描述。'}</p>
          </div>
          <button
            type="button"
            className="button primary small"
            onClick={() => openQuickAdd({ projectId: project.id })}
          >
            <Plus size={14} />
            添加任务
          </button>
        </div>

        <div className="project-detail-stats">
          <div className="project-stat">
            <span className="project-stat-icon open">
              <Circle size={13} />
            </span>
            <div>
              <strong>{openCount}</strong>
              <span>待完成</span>
            </div>
          </div>
          <div className="project-stat">
            <span className="project-stat-icon done">
              <CheckCircle2 size={13} />
            </span>
            <div>
              <strong>{doneCount}</strong>
              <span>已完成</span>
            </div>
          </div>
          <div className="project-detail-progress">
            <div className="project-detail-progress-top">
              <span>项目进度</span>
              <strong>{percent}%</strong>
            </div>
            <div className="project-detail-track">
              <span
                style={{
                  width: `${percent}%`,
                  background: project.color,
                }}
              />
            </div>
          </div>
        </div>
      </header>

      <FilterBar
        filters={filters}
        onFiltersChange={setFilters}
        dateFilter={dateFilter}
        onDateFilterChange={setDateFilter}
        counts={counts}
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Circle size={21} />}
          title={projectTasks.length ? '没有符合条件的任务' : '这个项目还没有任务'}
          description={
            projectTasks.length
              ? '调整筛选条件，或者添加一项新的任务。'
              : '从一件具体的小事开始，让项目真正动起来。'
          }
          action={
            <button
              type="button"
              className="button secondary small"
              onClick={() => openQuickAdd({ projectId: project.id })}
            >
              <Plus size={14} />
              添加任务
            </button>
          }
        />
      ) : (
        <div className="task-list bordered-list">
          {filtered.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              project={projectMap.get(project.id)}
              showProject={false}
              showDate
              onClick={() => openTask(task.id)}
            />
          ))}
        </div>
      )}

      <button
        type="button"
        className="add-task-inline"
        onClick={() => openQuickAdd({ projectId: project.id })}
      >
        <Plus size={15} />
        添加任务到此项目
        <kbd>N</kbd>
      </button>

      <ProjectDialog
        open={editing}
        project={project}
        onClose={() => setEditing(false)}
        onDeleted={() => navigate('/projects')}
      />
    </div>
  )
}
