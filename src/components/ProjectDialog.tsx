import { useEffect, useRef, useState } from 'react'
import { FolderPlus, Trash2, X } from 'lucide-react'
import type { Project } from '../types'
import { createProject, deleteProject, updateProject } from '../data/models'
import { PROJECT_COLORS } from '../lib/constants'
import { usePlanner } from '../context/PlannerContext'

export function ProjectDialog({
  open,
  project,
  onClose,
  onDeleted,
}: {
  open: boolean
  project?: Project | null
  onClose: () => void
  onDeleted?: () => void
}) {
  const { notify } = usePlanner()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState(PROJECT_COLORS[0])
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const editing = Boolean(project)

  useEffect(() => {
    if (!open) return
    setName(project?.name ?? '')
    setDescription(project?.description ?? '')
    setColor(project?.color ?? PROJECT_COLORS[0])
    setConfirmDelete(false)
    setSaving(false)
    const timer = window.setTimeout(() => inputRef.current?.focus(), 80)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    document.body.classList.add('modal-open')
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('keydown', onKeyDown)
      document.body.classList.remove('modal-open')
    }
  }, [open, project, onClose])

  if (!open) return null

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!name.trim() || saving) return
    setSaving(true)
    try {
      if (project) {
        await updateProject(project.id, {
          name: name.trim(),
          description: description.trim(),
          color,
        })
        notify('项目已更新', 'success')
      } else {
        await createProject({
          name: name.trim(),
          description: description.trim(),
          color,
        })
        notify('项目已创建', 'success')
      }
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!project) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    await deleteProject(project.id)
    notify('项目已删除，任务已移至收件箱')
    onClose()
    onDeleted?.()
  }

  return (
    <div className="modal-layer">
      <div className="modal-scrim" onClick={onClose} />
      <form
        className="modal-card project-dialog"
        onSubmit={(event) => void submit(event)}
        role="dialog"
        aria-modal="true"
        aria-label={editing ? '编辑项目' : '新建项目'}
      >
        <div className="dialog-header">
          <div className="dialog-title">
            <span
              className="dialog-icon"
              style={{ color, background: `color-mix(in srgb, ${color} 14%, transparent)` }}
            >
              <FolderPlus size={17} />
            </span>
            <div>
              <h2>{editing ? '编辑项目' : '新建项目'}</h2>
              <p>让相关任务拥有同一个落点。</p>
            </div>
          </div>
          <button type="button" className="icon-button subtle" onClick={onClose} aria-label="关闭">
            <X size={17} />
          </button>
        </div>

        <div className="dialog-body">
          <label className="field">
            <span className="field-label">项目名称</span>
            <input
              ref={inputRef}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="例如：产品发布"
              maxLength={80}
            />
          </label>

          <label className="field">
            <span className="field-label">项目描述</span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="这个项目想达成什么？"
              rows={3}
              maxLength={300}
            />
          </label>

          <div className="field">
            <span className="field-label">项目颜色</span>
            <div className="color-swatches">
              {PROJECT_COLORS.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  className={`color-swatch${color === swatch ? ' active' : ''}`}
                  style={{ background: swatch }}
                  onClick={() => setColor(swatch)}
                  aria-label={`选择颜色 ${swatch}`}
                  aria-pressed={color === swatch}
                >
                  {color === swatch && <span />}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="dialog-footer">
          {editing ? (
            <button
              type="button"
              className={`text-button danger${confirmDelete ? ' confirming' : ''}`}
              onClick={() => void handleDelete()}
            >
              <Trash2 size={14} />
              {confirmDelete ? '再次点击确认删除' : '删除项目'}
            </button>
          ) : (
            <span />
          )}
          <div className="dialog-actions">
            <button type="button" className="button ghost" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="button primary" disabled={!name.trim() || saving}>
              {editing ? '保存更改' : '创建项目'}
            </button>
          </div>
        </div>
        {editing && (
          <p className="dialog-hint">删除项目不会删除任务，关联任务会被移动到收件箱。</p>
        )}
      </form>
    </div>
  )
}
