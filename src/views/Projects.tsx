import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, ChevronRight, FolderPlus, Inbox, Layers, Plus } from 'lucide-react'
import { usePlanner } from '../context/PlannerContext'
import { PageHeader } from '../components/PageHeader'
import { ProjectDialog } from '../components/ProjectDialog'

export function Projects() {
  const { projects, tasks, openQuickAdd } = usePlanner()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const createOpen = searchParams.get('new') === '1'
  const [editing, setEditing] = useState<string | null>(null)

  const projectStats = useMemo(
    () =>
      projects.map((project) => {
        const projectTasks = tasks.filter((task) => task.project_id === project.id)
        const done = projectTasks.filter((task) => task.status === 'done').length
        return {
          project,
          total: projectTasks.length,
          done,
          open: projectTasks.length - done,
          percent: projectTasks.length
            ? Math.round((done / projectTasks.length) * 100)
            : 0,
        }
      }),
    [projects, tasks],
  )

  const totalOpen = projectStats.reduce((sum, stat) => sum + stat.open, 0)
  const activeProjects = projects.length
  const inboxTasks = tasks.filter((task) => !task.project_id)
  const inboxOpen = inboxTasks.filter((task) => task.status !== 'done').length
  const editingProject = editing ? projects.find((project) => project.id === editing) : null

  const closeCreate = () => {
    const next = new URLSearchParams(searchParams)
    next.delete('new')
    setSearchParams(next, { replace: true })
  }

  return (
    <div className="page list-page projects-page">
      <PageHeader
        eyebrow={`${activeProjects} 个项目 · ${totalOpen} 项待完成`}
        title="项目"
        description="把相关的任务放在一起，让每一个方向都有清晰的落点。"
        actions={
          projects.length > 0 ? (
            <button
              type="button"
              className="button primary small"
              onClick={() => setSearchParams({ new: '1' })}
            >
              <Plus size={14} />
              新建项目
            </button>
          ) : undefined
        }
      />

      <Link to="/inbox" className="projects-inbox-row">
        <span className="projects-inbox-icon">
          <Inbox size={16} strokeWidth={2} />
        </span>
        <span className="projects-inbox-copy">
          <strong>未归类</strong>
          <small>
            {inboxOpen > 0
              ? `${inboxOpen} 项任务还没有归入项目`
              : '没有未归类的任务'}
          </small>
        </span>
        <span className="projects-inbox-count">{inboxTasks.length}</span>
        <ChevronRight size={15} className="projects-inbox-chevron" />
      </Link>

      {projects.length === 0 ? (
        <div className="projects-empty">
          <div className="projects-empty-icon">
            <Layers size={24} />
          </div>
          <h2>从第一个项目开始</h2>
          <p>将工作、学习与生活中的任务分开，找到属于你的节奏。</p>
          <button
            type="button"
            className="button primary"
            onClick={() => setSearchParams({ new: '1' })}
          >
            <FolderPlus size={15} />
            创建项目
          </button>
        </div>
      ) : (
        <div className="project-grid">
          {projectStats.map(({ project, total, done, open, percent }) => (
            <article
              key={project.id}
              className="project-card"
              role="button"
              tabIndex={0}
              onClick={() => navigate(`/projects/${project.id}`)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') navigate(`/projects/${project.id}`)
              }}
              style={
                {
                  '--project-color': project.color,
                } as React.CSSProperties
              }
            >
              <div className="project-card-glow" />
              <div className="project-card-top">
                <span
                  className="project-card-icon"
                  style={{ background: `color-mix(in srgb, ${project.color} 16%, transparent)` }}
                >
                  <span className="project-card-dot" style={{ background: project.color }} />
                </span>
                <div className="project-card-actions">
                  <button
                    type="button"
                    className="icon-button subtle project-edit-button"
                    aria-label={`编辑 ${project.name}`}
                    onClick={(event) => {
                      event.stopPropagation()
                      setEditing(project.id)
                    }}
                  >
                    <span className="project-edit-dots">•••</span>
                  </button>
                  <ArrowUpRight size={16} className="project-open-icon" />
                </div>
              </div>
              <h2>{project.name}</h2>
              <p className="project-card-description">
                {project.description || '还没有项目描述'}
              </p>
              <div className="project-card-progress">
                <div className="project-card-progress-top">
                  <span>{open} 项待完成</span>
                  <span>{percent}%</span>
                </div>
                <div className="project-card-track">
                  <span
                    style={{
                      width: `${percent}%`,
                      background: project.color,
                    }}
                  />
                </div>
              </div>
              <div className="project-card-footer">
                <span>
                  {done} / {total} 已完成
                </span>
                <button
                  type="button"
                  className="project-add-task"
                  onClick={(event) => {
                    event.stopPropagation()
                    openQuickAdd({ projectId: project.id })
                  }}
                >
                  <Plus size={12} />
                  任务
                </button>
              </div>
            </article>
          ))}

          <button
            type="button"
            className="project-card project-card-new"
            onClick={() => setSearchParams({ new: '1' })}
          >
            <span className="new-project-icon">
              <Plus size={18} />
            </span>
            <span>新建项目</span>
            <small>为新的方向留一个位置</small>
          </button>
        </div>
      )}

      <ProjectDialog open={createOpen} onClose={closeCreate} />
      <ProjectDialog
        open={Boolean(editingProject)}
        project={editingProject}
        onClose={() => setEditing(null)}
      />
    </div>
  )
}
