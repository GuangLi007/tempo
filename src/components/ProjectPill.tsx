import type { Project } from '../types'

export function ProjectPill({
  project,
  dotOnly = false,
}: {
  project: Project | null | undefined
  dotOnly?: boolean
}) {
  if (!project) {
    return <span className="project-pill project-none">无项目</span>
  }
  if (dotOnly) {
    return (
      <span
        className="project-dot"
        style={{ background: project.color }}
        title={project.name}
      />
    )
  }
  return (
    <span
      className="project-pill"
      style={{
        color: project.color,
        background: `color-mix(in srgb, ${project.color} 11%, transparent)`,
      }}
    >
      <span className="project-dot" style={{ background: project.color }} />
      {project.name}
    </span>
  )
}
