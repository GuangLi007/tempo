import type { Priority, Project, Task } from '../types'
import { platformHttpRequest } from './http'

const AI_CONFIG_KEY = 'tempo.ai'

export type AiScope = 'today' | 'week' | 'all'

export interface AiConfig {
  baseUrl: string
  model: string
  apiKey: string
}

export interface AiTaskPatch {
  title?: string
  description?: string
  priority?: Priority
  project_id?: string | null
  project_name?: string
  start_at?: string | null
  end_at?: string | null
  due_at?: string | null
}

export type AiOperation =
  | ({ type: 'create'; title: string } & Omit<AiTaskPatch, 'title'>)
  | ({ type: 'update'; id: string } & AiTaskPatch)
  | { type: 'complete'; id: string }
  | { type: 'delete'; id: string }

export interface AiPlan {
  summary: string
  operations: AiOperation[]
}

export const DEFAULT_AI_CONFIG: AiConfig = {
  baseUrl: 'https://api.deepseek.com/v1',
  model: 'deepseek-chat',
  apiKey: '',
}

export function readAiConfig(): AiConfig {
  try {
    const raw = localStorage.getItem(AI_CONFIG_KEY)
    if (!raw) return { ...DEFAULT_AI_CONFIG }
    const parsed = JSON.parse(raw) as Partial<AiConfig>
    return {
      baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : DEFAULT_AI_CONFIG.baseUrl,
      model: typeof parsed.model === 'string' ? parsed.model : DEFAULT_AI_CONFIG.model,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
    }
  } catch {
    return { ...DEFAULT_AI_CONFIG }
  }
}

export function saveAiConfig(config: AiConfig): AiConfig {
  const next = {
    baseUrl: config.baseUrl.trim().replace(/\/+$/, ''),
    model: config.model.trim(),
    apiKey: config.apiKey.trim(),
  }
  if (!/^https?:\/\//i.test(next.baseUrl)) {
    throw new Error('AI 接口地址需要以 http:// 或 https:// 开头')
  }
  if (!next.model) throw new Error('请填写模型名称')
  localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(next))
  return next
}

export function isAiConfigured(config = readAiConfig()): boolean {
  return Boolean(config.apiKey && config.model && config.baseUrl)
}

export function chatEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '')
  if (/\/chat\/completions$/i.test(trimmed)) return trimmed
  return `${trimmed}/chat/completions`
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

interface ChatResult {
  content: string
}

function errorForAiStatus(status: number, detail: string): string {
  if (status === 401 || status === 403) return 'API Key 无效或没有访问权限'
  if (status === 404) return 'AI 接口不存在，请检查 Base URL'
  if (status === 429) return 'AI 请求过于频繁，请稍后重试'
  if (status >= 500) return 'AI 服务暂时不可用，请稍后重试'
  const trimmed = detail.trim().slice(0, 220)
  return trimmed ? `AI 请求失败：${trimmed}` : `AI 请求失败（HTTP ${status}）`
}

export async function postAiChat(
  config: AiConfig,
  messages: ChatMessage[],
  options: { json?: boolean; maxTokens?: number } = {},
): Promise<ChatResult> {
  if (!config.apiKey) throw new Error('请先配置 AI API Key')
  if (!config.model) throw new Error('请先配置 AI 模型')
  if (!config.baseUrl) throw new Error('请先配置 AI 接口地址')

  const makeBody = (json: boolean) =>
    JSON.stringify({
      model: config.model,
      messages,
      temperature: 0.2,
      max_tokens: options.maxTokens ?? 2400,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    })

  const makeRequest = async (json: boolean) =>
    platformHttpRequest({
      url: chatEndpoint(config.baseUrl),
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: makeBody(json),
      timeoutMs: 90000,
    })

  let response = await makeRequest(Boolean(options.json))
  if (
    response.status === 400 &&
    options.json &&
    /response_format|json_object/i.test(response.text)
  ) {
    response = await makeRequest(false)
  }
  if (response.status < 200 || response.status >= 300) {
    throw new Error(errorForAiStatus(response.status, response.text))
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(response.text)
  } catch {
    throw new Error('AI 接口返回了无法解析的响应')
  }
  const data = parsed as {
    choices?: Array<{ message?: { content?: unknown } }>
    error?: { message?: string }
  }
  if (data.error?.message) throw new Error(`AI 服务错误：${data.error.message}`)
  const rawContent = data.choices?.[0]?.message?.content
  let content = ''
  if (typeof rawContent === 'string') {
    content = rawContent
  } else if (Array.isArray(rawContent)) {
    content = rawContent
      .map((part) =>
        part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string'
          ? (part as { text: string }).text
          : '',
      )
      .join('')
  }
  if (!content.trim()) throw new Error('AI 没有返回内容')
  return { content }
}

function stripCodeFence(value: string): string {
  const trimmed = value.trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced) return fenced[1].trim()
  const first = trimmed.indexOf('{')
  const last = trimmed.lastIndexOf('}')
  if (first !== -1 && last > first) return trimmed.slice(first, last + 1)
  return trimmed
}

function asDate(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null
  if (typeof value !== 'string') throw new Error('时间字段必须是 ISO 时间字符串')
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`无效的时间：${value}`)
  }
  return parsed.toISOString()
}

function sanitizePatch(
  source: Record<string, unknown>,
  allowTitle: boolean,
): AiTaskPatch {
  const patch: AiTaskPatch = {}
  if (allowTitle || source.title !== undefined) {
    if (typeof source.title !== 'string' || !source.title.trim()) {
      throw new Error('操作缺少任务标题')
    }
    patch.title = source.title.trim().slice(0, 180)
  }
  if (typeof source.description === 'string') {
    patch.description = source.description.slice(0, 5000)
  }
  if (source.priority === 'high' || source.priority === 'medium' || source.priority === 'low') {
    patch.priority = source.priority
  }
  if (source.project_id === null || typeof source.project_id === 'string') {
    patch.project_id = source.project_id
  }
  if (typeof source.project_name === 'string') {
    patch.project_name = source.project_name.slice(0, 120)
  }
  if ('start_at' in source) patch.start_at = asDate(source.start_at)
  if ('end_at' in source) patch.end_at = asDate(source.end_at)
  if ('due_at' in source) patch.due_at = asDate(source.due_at)
  return patch
}

export function parseAiPlan(raw: string): AiPlan {
  const text = stripCodeFence(raw)
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('AI 返回的不是有效 JSON，请让 AI 重新按格式输出')
  }

  let summary = ''
  let operationsRaw: unknown
  if (Array.isArray(parsed)) {
    operationsRaw = parsed
  } else if (parsed && typeof parsed === 'object') {
    const object = parsed as Record<string, unknown>
    summary = typeof object.summary === 'string' ? object.summary.trim() : ''
    operationsRaw = object.operations
  }
  if (!Array.isArray(operationsRaw)) {
    throw new Error('AI 返回缺少 operations 数组')
  }
  if (operationsRaw.length === 0) {
    return { summary: summary || 'AI 没有建议任何调整。', operations: [] }
  }
  if (operationsRaw.length > 100) {
    throw new Error('AI 返回的操作过多，请缩小范围后重试')
  }

  const operations: AiOperation[] = []
  for (const [index, rawOperation] of operationsRaw.entries()) {
    if (!rawOperation || typeof rawOperation !== 'object') {
      throw new Error(`第 ${index + 1} 个操作格式不正确`)
    }
    const op = rawOperation as Record<string, unknown>
    const type = String(op.type ?? op.op ?? '')
    try {
      if (type === 'create') {
        const patch = sanitizePatch(op, true)
        operations.push({
          type: 'create',
          title: patch.title as string,
          ...patch,
        })
      } else if (type === 'update') {
        if (typeof op.id !== 'string' || !op.id) throw new Error('缺少任务 ID')
        const patch = sanitizePatch(op, false)
        operations.push({ type: 'update', id: op.id, ...patch })
      } else if (type === 'complete' || type === 'delete') {
        if (typeof op.id !== 'string' || !op.id) throw new Error('缺少任务 ID')
        operations.push({ type, id: op.id })
      } else {
        throw new Error(`不支持的操作类型 ${type || '(空)'}`)
      }
    } catch (error) {
      throw new Error(
        `第 ${index + 1} 个操作无效：${error instanceof Error ? error.message : '格式错误'}`,
      )
    }
  }

  return {
    summary: summary || `AI 建议调整 ${operations.length} 项任务。`,
    operations,
  }
}

export function tasksForScope(
  tasks: Task[],
  scope: AiScope,
  now = new Date(),
): Task[] {
  const active = tasks.filter((task) => task.status !== 'done')
  if (scope === 'all') return active
  const end = new Date(now)
  if (scope === 'today') {
    end.setHours(23, 59, 59, 999)
  } else {
    end.setDate(end.getDate() + 7)
  }
  return active.filter((task) => {
    const start = task.start_at ? new Date(task.start_at) : null
    const due = task.due_at ? new Date(task.due_at) : null
    const relevant = start ?? due
    if (!relevant) return scope === 'week' ? false : false
    return relevant <= end
  })
}

function compactTask(task: Task) {
  return {
    id: task.id,
    title: task.title,
    description: task.description.slice(0, 180) || undefined,
    status: task.status,
    priority: task.priority,
    project_id: task.project_id,
    start_at: task.start_at,
    end_at: task.end_at,
    due_at: task.due_at,
  }
}

function compactProject(project: Project) {
  return { id: project.id, name: project.name }
}

export interface AiPromptContext {
  now: string
  timezone: string
  scope: AiScope
  tasks: Array<ReturnType<typeof compactTask>>
  projects: Array<ReturnType<typeof compactProject>>
}

export function buildAiContext(
  tasks: Task[],
  projects: Project[],
  scope: AiScope,
  now = new Date(),
): AiPromptContext {
  return {
    now: now.toISOString(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'local',
    scope,
    tasks: tasksForScope(tasks, scope, now).slice(0, 300).map(compactTask),
    projects: projects.map(compactProject),
  }
}

export const AI_SYSTEM_PROMPT = `你是 Tempo 的任务与时间规划助手。你只能根据用户提供的任务和项目数据做规划，不要编造任务 ID 或项目 ID。

只输出一个 JSON 对象，不要输出 Markdown、解释性前后缀或代码围栏：
{
  "summary": "一句话说明这次调整",
  "operations": [
    {"type":"create","title":"任务标题","description":"可选","priority":"high|medium|low","project_id":"已有项目 ID 或 null","start_at":"ISO 时间或 null","end_at":"ISO 时间或 null","due_at":"ISO 时间或 null"},
    {"type":"update","id":"已有任务 ID","title":"可选","priority":"可选","project_id":"可选","start_at":"ISO 时间或 null","end_at":"ISO 时间或 null","due_at":"ISO 时间或 null"},
    {"type":"complete","id":"已有任务 ID"},
    {"type":"delete","id":"已有任务 ID"}
  ]
}

规则：
1. 修改已有任务必须使用上下文中提供的任务 id；不要凭空生成 id。
2. create 只能创建新任务；update 只修改提供的字段。
3. 时间使用带时区偏移的 ISO 8601 格式，并保证 end_at 不早于 start_at。start_at/end_at 是执行计划，due_at 是实际截止时间。用户只给截止日期时，按上下文时区设为该日 23:59:59.999；用户指定时刻则保留。单纯拖延或提前执行计划时，省略 due_at，除非用户同时要求修改截止时间。
4. 不要一次重建整个计划；优先做必要、可执行的调整。
5. 如果用户只是询问、不需要修改，返回空 operations 数组。
6. 输出必须是可被 JSON.parse 直接解析的 JSON。
7. 用户明确给出重复安排的日期范围或次数时，可以为每次安排输出独立的 create；检查上下文中已有的同名同时间任务，避免重复创建。用户未指定结束范围且要求无限重复时，请在 summary 中说明需要指定范围，不要擅自声称已建立长期循环。`

export function buildAiMessages(
  context: AiPromptContext,
  instruction: string,
): ChatMessage[] {
  return [
    { role: 'system', content: AI_SYSTEM_PROMPT },
    {
      role: 'user',
      content: `当前计划数据：\n${JSON.stringify(context, null, 2)}\n\n我的需求：\n${instruction.trim()}`,
    },
  ]
}

export function buildAiPromptText(
  context: AiPromptContext,
  instruction: string,
): string {
  return `${AI_SYSTEM_PROMPT}\n\n---\n\n当前计划数据：\n${JSON.stringify(
    context,
    null,
    2,
  )}\n\n我的需求：\n${instruction.trim()}`
}

export async function generateAiPlan(
  config: AiConfig,
  context: AiPromptContext,
  instruction: string,
): Promise<AiPlan> {
  if (!instruction.trim()) throw new Error('请告诉 AI 你想怎么整理计划')
  const result = await postAiChat(config, buildAiMessages(context, instruction), {
    json: true,
  })
  return parseAiPlan(result.content)
}

export async function testAiConnection(config: AiConfig): Promise<string> {
  if (!isAiConfigured(config)) throw new Error('请填写 API Key、模型和接口地址')
  const result = await postAiChat(
    config,
    [
      {
        role: 'system',
        content: '你是一个测试连接的服务。只回复 OK 两个字母。',
      },
      { role: 'user', content: '请回复 OK' },
    ],
    { maxTokens: 8 },
  )
  return result.content.trim().slice(0, 60) || '连接成功'
}
