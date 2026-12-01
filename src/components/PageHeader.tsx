import type { ReactNode } from 'react'

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <header className="page-header">
      <div className="page-heading">
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <div className="page-title-line">
          <h1>{title}</h1>
          {actions}
        </div>
        {description && <p className="page-description">{description}</p>}
      </div>
    </header>
  )
}
