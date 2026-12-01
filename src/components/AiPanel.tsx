import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  ClipboardCheck,
  Copy,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  WandSparkles,
  X,
} from 'lucide-react'
import { usePlanner } from '../context/PlannerContext'
import {
  buildAiContext,
  buildAiPromptText,
  generateAiPlan,
  isAiConfigured,
  parseAiPlan,
  readAiConfig,
  type AiOperation,
  type AiPlan,
  type AiScope,
} from '../lib/ai'
import { applyAiPlan, validateAiPlan } from '../data/ai'
import type { Task } from '../types'
import { formatTimeRange, toDate } from '../lib/dates'

const SCOPES: Array<{ id: AiScope; label: string; description: string }> = [
  { id: 'today', label: '今天', description: '含逾期任务' },
  { id: 'week', label: '未来 7 天', description: '本周规划' },
  { id: 'all', label: '全部任务', description: '完整上下文' },
]

const SUGGESTIONS = [
  '帮我把今天的任务按优先级和精力重新安排',
  '把未完成的任务排到明天上午，并留出午休时间',
  '整理未来 7 天，避免时间冲突，安排专注块',
]

type Mode = 'api' | 'clipboard'

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return
    } catch {
      // Native WebViews sometimes deny the async Clipboard API.
    }
  }
  await new Promise<void>((resolve, reject) => {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.focus()
    textarea.select()
    try {
      if (document.execCommand('copy')) resolve()
      else reject(new Error('复制失败，请手动选择文本'))
    } catch (error) {
      reject(error)
    } finally {
      textarea.remove()
    }
  })
}

function formatMoment(value: string | null | undefined): string {
  const date = toDate(value)
  if (!date) return '未设置'
  return date.toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function operationIcon(operation: AiOperation) {
  if (operation.type === 'create') return <Plus size={13} />
  if (operation.type === 'update') return <Pencil size={13} />
  if (operation.type === 'complete') return <Check size={13} />
  return <Trash2 size={13} />
}

function operationLabel(operation: AiOperation): string {
  if (operation.type === 'create') return '新建任务'
  if (operation.type === 'update') return '调整任务'
  if (operation.type === 'complete') return '标记完成'
  return '删除任务'
}

function priorityLabel(priority: 'high' | 'medium' | 'low'): string {
  return priority === 'high' ? '高优先级' : priority === 'medium' ? '中优先级' : '低优先级'
}

function PreviewLine({
  operation,
  tasks,
  projectMap,
}: {
  operation: AiOperation
  tasks: Task[]
  projectMap: Map<string, { name: string }>
}) {
  const existing =
    operation.type !== 'create' ? tasks.find((task) => task.id === operation.id) : null
  const title =
    operation.type === 'create'
      ? operation.title
      : existing?.title ?? '未知任务'

  const details: string[] = []
  if (operation.type === 'create') {
    if (operation.start_at || operation.end_at) {
      details.push(
        formatTimeRange(operation.start_at ?? null, operation.end_at ?? null),
      )
    }
    if (operation.due_at) details.push(`截止 ${formatMoment(operation.due_at)}`)
    if (operation.project_id) {
      details.push(projectMap.get(operation.project_id)?.name ?? '项目')
    }
    if (operation.priority) {
      details.push(priorityLabel(operation.priority))
    }
  } else if (operation.type === 'update') {
    if (operation.title && operation.title !== existing?.title) {
      details.push(`标题 → ${operation.title}`)
    }
    if ('start_at' in operation && operation.start_at) {
      details.push(`开始 ${formatMoment(operation.start_at)}`)
    }
    if ('end_at' in operation && operation.end_at) {
      details.push(`结束 ${formatMoment(operation.end_at)}`)
    }
    if ('due_at' in operation) {
      details.push(
        operation.due_at ? `截止 ${formatMoment(operation.due_at)}` : '清除截止时间',
      )
    }
    if (operation.priority) details.push(priorityLabel(operation.priority))
    if (operation.project_id) {
      details.push(projectMap.get(operation.project_id)?.name ?? '更改项目')
    }
    if (details.length === 0) details.push('更新任务信息')
  } else if (operation.type === 'complete') {
    details.push('从待办变为已完成')
  } else {
    details.push('移入回收站')
  }

  return (
    <div className={`ai-plan-item op-${operation.type}`}>
      <span className="ai-plan-op-icon">{operationIcon(operation)}</span>
      <div className="ai-plan-item-body">
        <div className="ai-plan-item-heading">
          <span className="ai-plan-op-label">{operationLabel(operation)}</span>
          <strong>{title}</strong>
        </div>
        {details.length > 0 && <span>{details.join(' · ')}</span>}
      </div>
    </div>
  )
}

export function AiPanel() {
  const {
    aiOpen,
    closeAi,
    tasks,
    projects,
    projectMap,
    notify,
  } = usePlanner()
  const navigate = useNavigate()
  const config = useMemo(() => readAiConfig(), [aiOpen])
  const configured = isAiConfigured(config)
  const [scope, setScope] = useState<AiScope>('today')
  const [instruction, setInstruction] = useState('')
  const [mode, setMode] = useState<Mode>(configured ? 'api' : 'clipboard')
  const [loading, setLoading] = useState(false)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')
  const [plan, setPlan] = useState<AiPlan | null>(null)
  const [pasteText, setPasteText] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!aiOpen) return
    setScope('today')
    setInstruction('')
    setMode(configured ? 'api' : 'clipboard')
    setLoading(false)
    setApplying(false)
    setError('')
    setPlan(null)
    setPasteText('')
    setCopied(false)
    document.body.classList.add('modal-open')
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeAi()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.classList.remove('modal-open')
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [aiOpen, closeAi, configured])

  const context = useMemo(
    () => buildAiContext(tasks, projects, scope),
    [tasks, projects, scope],
  )
  const validation = useMemo(
    () => (plan ? validateAiPlan(plan, tasks, projects) : null),
    [plan, tasks, projects],
  )
  const selectedCount = context.tasks.length

  if (!aiOpen) return null

  const generate = async () => {
    setError('')
    setPlan(null)
    if (!instruction.trim()) {
      setError('描述一下你希望 AI 怎么整理计划')
      return
    }
    if (!configured) {
      setMode('clipboard')
      setError('尚未配置 AI 模型，可以先复制提示词给外部 AI')
      return
    }
    setLoading(true)
    try {
      const nextPlan = await generateAiPlan(config, context, instruction)
      setPlan(nextPlan)
    } catch (generateError) {
      setError(
        generateError instanceof Error ? generateError.message : 'AI 生成失败',
      )
    } finally {
      setLoading(false)
    }
  }

  const copyPrompt = async () => {
    setError('')
    if (!instruction.trim()) {
      setError('先写一句你的整理需求，再复制提示词')
      return
    }
    try {
      await copyText(buildAiPromptText(context, instruction))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch (copyError) {
      setError(copyError instanceof Error ? copyError.message : '复制失败')
    }
  }

  const parsePasted = () => {
    setError('')
    try {
      const nextPlan = parseAiPlan(pasteText)
      setPlan(nextPlan)
    } catch (parseError) {
      setError(
        parseError instanceof Error ? parseError.message : '无法解析 AI 返回',
      )
    }
  }

  const apply = async () => {
    if (!plan || !validation) return
    if (validation.issues.length > 0) {
      setError(validation.issues[0].message)
      return
    }
    setApplying(true)
    try {
      const result = await applyAiPlan(plan, tasks, projects)
      notify(`AI 方案已应用：${result.applied} 项调整`, 'success')
      closeAi()
    } catch (applyError) {
      setError(applyError instanceof Error ? applyError.message : '应用失败')
    } finally {
      setApplying(false)
    }
  }

  const goToSettings = () => {
    closeAi()
    navigate('/settings#settings-ai')
    window.setTimeout(() => {
      document.getElementById('settings-ai')?.scrollIntoView({ behavior: 'smooth' })
    }, 120)
  }

  return (
    <div className="modal-layer ai-layer" role="presentation">
      <div className="modal-scrim" onClick={closeAi} />
      <div className="ai-panel" role="dialog" aria-modal="true" aria-label="AI 计划助手">
        <header className="ai-panel-header">
          <div className="ai-panel-title">
            <span className="ai-panel-mark">
              <Sparkles size={17} />
            </span>
            <div>
              <h2>AI 计划助手</h2>
              <p>把今天和接下来的安排交给 AI 整理，确认后再应用。</p>
            </div>
          </div>
          <button
            type="button"
            className="icon-button subtle"
            onClick={closeAi}
            aria-label="关闭 AI 助手"
          >
            <X size={17} />
          </button>
        </header>

        <div className="ai-panel-body">
          <div className="ai-scope-row">
            <span className="ai-field-label">整理范围</span>
            <div className="ai-scope-switcher">
              {SCOPES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={scope === item.id ? 'active' : ''}
                  onClick={() => {
                    setScope(item.id)
                    setPlan(null)
                    setError('')
                  }}
                >
                  <span>{item.label}</span>
                  <small>{item.description}</small>
                </button>
              ))}
            </div>
            <span className="ai-context-count">{selectedCount} 项任务</span>
          </div>

          <div className="ai-prompt-block">
            <label className="ai-field-label" htmlFor="ai-instruction">
              你想怎么整理？
            </label>
            <textarea
              id="ai-instruction"
              value={instruction}
              onChange={(event) => {
                setInstruction(event.target.value)
                setPlan(null)
                setError('')
              }}
              rows={3}
              placeholder="例如：把今天剩下的任务按优先级排开，给深度工作留出两小时，并把简单的杂事放到下午。"
            />
            <div className="ai-suggestions">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => {
                    setInstruction(suggestion)
                    setPlan(null)
                    setError('')
                  }}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>

          <div className="ai-mode-tabs" role="tablist" aria-label="AI 接入方式">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'api'}
              className={mode === 'api' ? 'active' : ''}
              onClick={() => setMode('api')}
            >
              <WandSparkles size={13} />
              内置 AI
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'clipboard'}
              className={mode === 'clipboard' ? 'active' : ''}
              onClick={() => setMode('clipboard')}
            >
              <Copy size={13} />
              复制给外部 AI
            </button>
            <span className="ai-mode-model">
              {configured ? `${config.model}` : '未配置模型'}
            </span>
          </div>

          {mode === 'api' ? (
            configured ? (
              <div className="ai-mode-actions">
                <span>
                  将只发送当前范围内的任务与项目上下文；不会上传其他设备数据。
                </span>
                <button
                  type="button"
                  className="button primary"
                  onClick={() => void generate()}
                  disabled={loading || !instruction.trim()}
                >
                  {loading ? (
                    <Loader2 size={14} className="spin" />
                  ) : (
                    <Sparkles size={14} />
                  )}
                  {loading ? 'AI 正在整理…' : '生成调整方案'}
                </button>
              </div>
            ) : (
              <div className="ai-setup-note">
                <div>
                  <strong>还没有配置 AI 模型</strong>
                  <p>配置兼容 OpenAI 的接口后可以直接在这里生成。</p>
                </div>
                <button
                  type="button"
                  className="button secondary small"
                  onClick={goToSettings}
                >
                  配置模型
                  <ExternalLink size={12} />
                </button>
              </div>
            )
          ) : (
            <div className="ai-clipboard-flow">
              <div className="ai-clipboard-step">
                <span className="ai-step-number">1</span>
                <div>
                  <strong>复制完整提示词</strong>
                  <p>包含当前计划数据和输出格式，可粘贴到 ChatGPT、Claude 或其他 AI。</p>
                </div>
                <button
                  type="button"
                  className="button secondary small"
                  onClick={() => void copyPrompt()}
                  disabled={!instruction.trim()}
                >
                  {copied ? <ClipboardCheck size={13} /> : <Copy size={13} />}
                  {copied ? '已复制' : '复制'}
                </button>
              </div>
              <div className="ai-clipboard-step vertical">
                <span className="ai-step-number">2</span>
                <div className="ai-clipboard-paste">
                  <strong>把 AI 返回的 JSON 粘回来</strong>
                  <textarea
                    rows={4}
                    value={pasteText}
                    onChange={(event) => {
                      setPasteText(event.target.value)
                      setError('')
                    }}
                    placeholder='粘贴 {"summary":"...","operations":[...]}'
                  />
                  <button
                    type="button"
                    className="button primary small"
                    onClick={parsePasted}
                    disabled={!pasteText.trim()}
                  >
                    解析并预览
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {error && <div className="ai-error">{error}</div>}

          {plan && (
            <section className="ai-plan-preview">
              <div className="ai-plan-summary">
                <div>
                  <span className="ai-field-label">AI 建议</span>
                  <p>{plan.summary}</p>
                </div>
                <span className="ai-plan-count">{plan.operations.length} 项调整</span>
              </div>

              {validation && validation.issues.length > 0 ? (
                <div className="ai-validation">
                  {validation.issues.map((issue) => (
                    <p key={`${issue.index}-${issue.message}`}>{issue.message}</p>
                  ))}
                </div>
              ) : (
                <div className="ai-plan-list">
                  {plan.operations.map((operation, index) => (
                    <PreviewLine
                      key={`${operation.type}-${'id' in operation ? operation.id : operation.title}-${index}`}
                      operation={operation}
                      tasks={tasks}
                      projectMap={projectMap}
                    />
                  ))}
                  {plan.operations.length === 0 && (
                    <div className="ai-plan-empty">
                      AI 认为当前不需要修改任务。
                    </div>
                  )}
                </div>
              )}

              <div className="ai-plan-footer">
                <button
                  type="button"
                  className="text-button muted"
                  onClick={() => setPlan(null)}
                >
                  放弃方案
                </button>
                <button
                  type="button"
                  className="button primary"
                  onClick={() => void apply()}
                  disabled={
                    applying ||
                    plan.operations.length === 0 ||
                    Boolean(validation && validation.issues.length > 0)
                  }
                >
                  {applying ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
                  {applying ? '正在应用…' : '应用修改'}
                </button>
              </div>
            </section>
          )}
        </div>

        <footer className="ai-panel-footer">
          <span>
            <Check size={12} /> 应用前会展示变更预览
          </span>
          <button type="button" className="text-button muted" onClick={goToSettings}>
            <Sparkles size={12} />
            AI 设置
          </button>
        </footer>
      </div>
    </div>
  )
}
