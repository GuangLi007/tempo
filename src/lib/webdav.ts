import type { Priority, Project, Task, TaskStatus } from '../types'
import { getDB, getMeta, getSession, setMeta } from '../data/db'
import { platformHttpRequest } from './http'

const CONFIG_KEY = 'tempo.webdav'
const DEVICE_KEY = 'webdav_device_id'
const LAST_SYNC_KEY = 'last_synced_at'
const SNAPSHOT_FORMAT = 'tempo-sync'
const SNAPSHOT_VERSION = 1

export const WEBDAV_CONFIG_EVENT = 'tempo:webdav-config'
export const DEFAULT_WEBDAV_SERVER = 'https://dav.jianguoyun.com/dav/'
export const DEFAULT_WEBDAV_PATH = 'Tempo/tempo-sync.json'

export interface WebDavConfig {
  serverUrl: string
  username: string
  password: string
  filePath: string
}

export interface WebDavTestResult {
  ok: boolean
  message: string
}

export interface WebDavSyncResult {
  syncedAt: string
  pulled: number
  pushed: number
}

interface WebDavSnapshot {
  format: typeof SNAPSHOT_FORMAT
  version: number
  saved_at: string
  device_id: string
  tasks: Task[]
  projects: Project[]
}

interface RemoteFile {
  snapshot: WebDavSnapshot
  etag: string | null
  lastModified: string | null
}

export class WebDavError extends Error {
  status: number | null

  constructor(message: string, status: number | null = null) {
    super(message)
    this.name = 'WebDavError'
    this.status = status
  }
}

function nowIso(): string {
  return new Date().toISOString()
}

function normalizeServerUrl(value: string): string {
  return value.trim().replace(/\/+$/, '') + '/'
}

function normalizeFilePath(value: string): string {
  return value
    .trim()
    .replace(/^\/+/, '')
    .replace(/\/{2,}/g, '/')
}

export function normalizeWebDavConfig(input: WebDavConfig): WebDavConfig {
  let serverUrl = input.serverUrl.trim()
  if (!/^https?:\/\//i.test(serverUrl)) {
    serverUrl = `https://${serverUrl}`
  }
  let parsed: URL
  try {
    parsed = new URL(serverUrl)
  } catch {
    throw new Error('请输入有效的 WebDAV 地址')
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('WebDAV 地址必须使用 HTTP 或 HTTPS')
  }
  return {
    serverUrl: normalizeServerUrl(parsed.toString()),
    username: input.username.trim(),
    password: input.password,
    filePath: normalizeFilePath(input.filePath || DEFAULT_WEBDAV_PATH) || DEFAULT_WEBDAV_PATH,
  }
}

export function validateWebDavConfig(config: WebDavConfig): void {
  if (!config.serverUrl) throw new Error('请输入 WebDAV 地址')
  if (!config.username) throw new Error('请输入坚果云账号邮箱')
  if (!config.password) throw new Error('请输入应用密码，不是坚果云登录密码')
  if (!config.filePath) throw new Error('请输入同步文件路径')
}

export function readWebDavConfig(): WebDavConfig | null {
  try {
    const raw = localStorage.getItem(CONFIG_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<WebDavConfig>
    if (!parsed.serverUrl || !parsed.username || !parsed.password) return null
    return normalizeWebDavConfig({
      serverUrl: parsed.serverUrl,
      username: parsed.username,
      password: parsed.password,
      filePath: parsed.filePath || DEFAULT_WEBDAV_PATH,
    })
  } catch {
    return null
  }
}

export function saveWebDavConfig(input: WebDavConfig): WebDavConfig {
  const config = normalizeWebDavConfig(input)
  validateWebDavConfig(config)
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config))
  window.dispatchEvent(new CustomEvent(WEBDAV_CONFIG_EVENT))
  return config
}

export function clearWebDavConfig(): void {
  localStorage.removeItem(CONFIG_KEY)
  window.dispatchEvent(new CustomEvent(WEBDAV_CONFIG_EVENT))
}

function basicAuthHeader(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return `Basic ${btoa(binary)}`
}

function baseUrl(config: WebDavConfig): string {
  return config.serverUrl.endsWith('/') ? config.serverUrl : `${config.serverUrl}/`
}

function joinRemotePath(config: WebDavConfig, path: string): string {
  const encoded = path
    .replace(/^\/+/, '')
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/')
  return new URL(encoded, baseUrl(config)).toString()
}

function fileUrl(config: WebDavConfig): string {
  return joinRemotePath(config, config.filePath)
}

function errorForStatus(status: number, action: string): string {
  if (status === 401) return '坚果云账号或应用密码不正确'
  if (status === 403) return '没有权限访问这个 WebDAV 目录'
  if (status === 404) return `${action}失败：远程文件或目录不存在`
  if (status === 409) return '远端目录不存在，无法写入文件'
  if (status === 423) return '远端文件被锁定，请稍后重试'
  if (status === 507) return '坚果云空间不足，无法上传同步文件'
  if (status === 412) return '远端文件已被其他设备更新'
  return `${action}失败（HTTP ${status}）`
}

async function davRequest(
  config: WebDavConfig,
  url: string,
  method: string,
  headers: Record<string, string> = {},
  body?: string,
): Promise<{ status: number; headers: Record<string, string>; text: string }> {
  let response
  try {
    response = await platformHttpRequest({
      url,
      method,
      headers: {
        Authorization: basicAuthHeader(config.username, config.password),
        ...headers,
      },
      body,
      timeoutMs: 45000,
    })
  } catch (error) {
    throw new WebDavError(
      error instanceof Error ? error.message : '无法连接 WebDAV 服务',
    )
  }

  if (response.status === 401) {
    throw new WebDavError(errorForStatus(401, '连接'), 401)
  }
  return response
}

async function ensureDirectory(config: WebDavConfig): Promise<void> {
  const segments = config.filePath.split('/').filter(Boolean)
  if (segments.length <= 1) return

  for (let index = 1; index < segments.length; index += 1) {
    const directory = segments.slice(0, index).join('/')
    const url = joinRemotePath(config, directory)
    const response = await davRequest(config, url, 'MKCOL')
    if (![200, 201, 204, 405].includes(response.status)) {
      throw new WebDavError(errorForStatus(response.status, '创建远端目录'))
    }
  }
}

function parseSnapshot(text: string): WebDavSnapshot {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new WebDavError('远端同步文件不是有效 JSON，已停止同步以保护数据')
  }
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    (parsed as { format?: unknown }).format !== SNAPSHOT_FORMAT ||
    !Array.isArray((parsed as { tasks?: unknown }).tasks) ||
    !Array.isArray((parsed as { projects?: unknown }).projects)
  ) {
    throw new WebDavError('远端文件不是 Tempo 同步文件，已停止同步')
  }
  const snapshot = parsed as WebDavSnapshot
  if (snapshot.version !== SNAPSHOT_VERSION) {
    throw new WebDavError(`同步文件版本不兼容：${String(snapshot.version)}`)
  }
  if (snapshot.tasks.length > 5000 || snapshot.projects.length > 500) {
    throw new WebDavError('同步文件记录数量异常，已停止同步')
  }
  return snapshot
}

async function downloadRemote(config: WebDavConfig): Promise<RemoteFile | null> {
  const response = await davRequest(config, fileUrl(config), 'GET')
  if (response.status === 404) return null
  if (response.status < 200 || response.status >= 300) {
    throw new WebDavError(errorForStatus(response.status, '下载远端数据'))
  }
  return {
    snapshot: parseSnapshot(response.text),
    etag: response.headers.etag ?? response.headers['etag'] ?? null,
    lastModified:
      response.headers['last-modified'] ?? response.headers['lastModified'] ?? null,
  }
}

async function uploadSnapshot(
  config: WebDavConfig,
  snapshot: WebDavSnapshot,
  remote: RemoteFile | null,
): Promise<void> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
  }
  if (remote?.etag) {
    headers['If-Match'] = remote.etag
  } else if (remote?.lastModified) {
    headers['If-Unmodified-Since'] = remote.lastModified
  } else if (!remote) {
    headers['If-None-Match'] = '*'
  }

  const response = await davRequest(
    config,
    fileUrl(config),
    'PUT',
    headers,
    JSON.stringify(snapshot),
  )
  if (response.status === 412 || response.status === 409) {
    throw new WebDavError('远端文件已被其他设备更新', response.status)
  }
  if (response.status < 200 || response.status >= 300) {
    throw new WebDavError(errorForStatus(response.status, '上传本地数据'))
  }
}

function validIso(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function normalizeTask(value: unknown, userId: string): Task | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Partial<Task>
  if (typeof row.id !== 'string' || typeof row.title !== 'string') return null
  const status: TaskStatus =
    row.status === 'done' || row.status === 'in_progress' ? row.status : 'todo'
  const priority: Priority =
    row.priority === 'high' || row.priority === 'low' ? row.priority : 'medium'
  const createdAt = validIso(row.created_at) ?? new Date().toISOString()
  const updatedAt = validIso(row.updated_at) ?? createdAt
  return {
    id: row.id,
    user_id: userId,
    title: row.title.slice(0, 500) || '未命名任务',
    description: typeof row.description === 'string' ? row.description : '',
    status,
    priority,
    project_id: typeof row.project_id === 'string' ? row.project_id : null,
    start_at: validIso(row.start_at),
    end_at: validIso(row.end_at),
    due_at: validIso(row.due_at),
    completed_at: validIso(row.completed_at),
    created_at: createdAt,
    updated_at: updatedAt,
    deleted_at: validIso(row.deleted_at),
    pending_sync: 0,
  }
}

function normalizeProject(value: unknown, userId: string): Project | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Partial<Project>
  if (typeof row.id !== 'string' || typeof row.name !== 'string') return null
  const createdAt = validIso(row.created_at) ?? new Date().toISOString()
  const updatedAt = validIso(row.updated_at) ?? createdAt
  return {
    id: row.id,
    user_id: userId,
    name: row.name.slice(0, 120) || '未命名项目',
    description: typeof row.description === 'string' ? row.description : '',
    color: typeof row.color === 'string' ? row.color : '#8b8cf0',
    sort_order: typeof row.sort_order === 'number' ? row.sort_order : 0,
    created_at: createdAt,
    updated_at: updatedAt,
    deleted_at: validIso(row.deleted_at),
    pending_sync: 0,
  }
}

function updatedTime(record: { updated_at: string }): number {
  const value = new Date(record.updated_at).getTime()
  return Number.isNaN(value) ? 0 : value
}

function mergeById<T extends { id: string; updated_at: string }>(
  local: T[],
  remote: T[],
): { merged: T[]; pulled: number } {
  const map = new Map(local.map((record) => [record.id, record]))
  let pulled = 0
  for (const remoteRecord of remote) {
    const localRecord = map.get(remoteRecord.id)
    if (!localRecord || updatedTime(remoteRecord) > updatedTime(localRecord)) {
      map.set(remoteRecord.id, remoteRecord)
      if (localRecord) pulled += 1
    }
  }
  return { merged: Array.from(map.values()), pulled }
}

async function getDeviceId(): Promise<string> {
  const current = await getMeta(DEVICE_KEY)
  if (current) return current
  const id = crypto.randomUUID()
  await setMeta(DEVICE_KEY, id)
  return id
}

export async function testWebDavConnection(
  rawConfig: WebDavConfig,
): Promise<WebDavTestResult> {
  const config = normalizeWebDavConfig(rawConfig)
  validateWebDavConfig(config)
  await ensureDirectory(config)
  const directory = config.filePath.split('/').slice(0, -1).join('/')
  const testUrl = directory
    ? joinRemotePath(config, directory)
    : baseUrl(config)
  const response = await davRequest(config, testUrl, 'PROPFIND', { Depth: '0' })
  if (response.status === 401) {
    return { ok: false, message: errorForStatus(401, '连接') }
  }
  if (response.status >= 200 && response.status < 300) {
    return { ok: true, message: '连接成功，WebDAV 目录可读写' }
  }
  if (response.status === 404) {
    return { ok: true, message: '连接成功，将创建同步目录' }
  }
  return {
    ok: false,
    message: errorForStatus(response.status, '连接测试'),
  }
}

/**
 * Merge local and remote snapshots by record updated_at, then upload the merged
 * snapshot using ETag/If-Modified checks so two devices cannot silently
 * overwrite one another between a read and a write.
 */
export async function syncWebDav(
  rawConfig: WebDavConfig,
): Promise<WebDavSyncResult> {
  const config = normalizeWebDavConfig(rawConfig)
  validateWebDavConfig(config)
  await ensureDirectory(config)

  const db = getDB()
  const userId = getSession().userId
  const deviceId = await getDeviceId()

  let lastError: unknown = null
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const remote = await downloadRemote(config)
    const localTasks = (await db.tasks.toArray()) as Task[]
    const localProjects = (await db.projects.toArray()) as Project[]

    const remoteTaskRows = remote
      ? remote.snapshot.tasks.map((task) => normalizeTask(task, userId))
      : []
    const remoteProjectRows = remote
      ? remote.snapshot.projects.map((project) => normalizeProject(project, userId))
      : []
    if (
      remoteTaskRows.some((task) => task === null) ||
      remoteProjectRows.some((project) => project === null)
    ) {
      throw new WebDavError(
        '远端同步文件包含损坏记录，已停止同步以保护本地数据',
      )
    }
    const remoteTasks = remoteTaskRows.filter((task): task is Task => task !== null)
    const remoteProjects = remoteProjectRows.filter(
      (project): project is Project => project !== null,
    )

    const taskMerge = mergeById(localTasks, remoteTasks)
    const projectMerge = mergeById(localProjects, remoteProjects)

    await db.transaction('rw', db.tasks, db.projects, async () => {
      await db.tasks.bulkPut(taskMerge.merged)
      await db.projects.bulkPut(projectMerge.merged)
    })

    const snapshot: WebDavSnapshot = {
      format: SNAPSHOT_FORMAT,
      version: SNAPSHOT_VERSION,
      saved_at: nowIso(),
      device_id: deviceId,
      tasks: taskMerge.merged,
      projects: projectMerge.merged,
    }

    try {
      await uploadSnapshot(config, snapshot, remote)
      const syncedAt = nowIso()
      await setMeta(LAST_SYNC_KEY, syncedAt)
      return {
        syncedAt,
        pulled: taskMerge.pulled + projectMerge.pulled,
        pushed: remote ? 0 : taskMerge.merged.length + projectMerge.merged.length,
      }
    } catch (error) {
      lastError = error
      if (error instanceof WebDavError && error.status === 412) {
        continue
      }
      throw error
    }
  }

  throw (
    lastError ??
    new WebDavError('远端文件正在被其他设备更新，请稍后重试')
  )
}

export async function readWebDavLastSyncedAt(): Promise<string | null> {
  return getMeta(LAST_SYNC_KEY)
}
