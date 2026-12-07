import type { Priority, Project, Task, TaskStatus } from '../types'
import { getDB, getMeta, getSession, setMeta } from '../data/db'
import { platformHttpRequest } from './http'

const CONFIG_KEY = 'tempo.webdav'
const DEVICE_KEY = 'webdav_device_id'
const LAST_SYNC_KEY = 'last_synced_at'
const LAST_REMOTE_TAG_KEY = 'webdav_last_remote_tag'
const DIRTY_KEY = 'tempo.webdav.dirty_revision'
const SNAPSHOT_FORMAT = 'tempo-sync'
const SNAPSHOT_VERSION = 1

export const WEBDAV_CONFIG_EVENT = 'tempo:webdav-config'
export const DEFAULT_WEBDAV_SERVER = 'https://dav.jianguoyun.com/dav/'
export const DEFAULT_WEBDAV_PATH = 'tempo-sync.json'
export const DEFAULT_SYNC_INTERVAL = 15

export type WebDavSyncMode = 'bidirectional' | 'upload' | 'download'

export const SYNC_MODE_OPTIONS: Array<{
  value: WebDavSyncMode
  label: string
  description: string
}> = [
  {
    value: 'bidirectional',
    label: '双向合并',
    description: '拉取云端变化，合并本机修改后上传；日常多设备使用。',
  },
  {
    value: 'upload',
    label: '仅发送',
    description: '只用本机数据覆盖云端，不拉取云端独有任务。',
  },
  {
    value: 'download',
    label: '仅接收',
    description: '只用云端数据替换本机，不推送本机独有任务。',
  },
]

export const SYNC_INTERVAL_OPTIONS = [5, 15, 30, 60]

export interface WebDavConfig {
  serverUrl: string
  username: string
  password: string
  filePath: string
  syncMode: WebDavSyncMode
  autoSync: boolean
  intervalMinutes: number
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

type RemoteMeta = Omit<RemoteFile, 'snapshot'>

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
  const syncMode: WebDavSyncMode =
    input.syncMode === 'upload' || input.syncMode === 'download'
      ? input.syncMode
      : 'bidirectional'
  const interval = Number(input.intervalMinutes)
  const intervalMinutes = SYNC_INTERVAL_OPTIONS.includes(interval)
    ? interval
    : DEFAULT_SYNC_INTERVAL

  return {
    serverUrl: normalizeServerUrl(parsed.toString()),
    username: input.username.trim(),
    password: input.password,
    filePath: normalizeFilePath(input.filePath || DEFAULT_WEBDAV_PATH) || DEFAULT_WEBDAV_PATH,
    syncMode,
    autoSync: input.autoSync !== false,
    intervalMinutes,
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
      syncMode: parsed.syncMode ?? 'bidirectional',
      autoSync: parsed.autoSync ?? true,
      intervalMinutes: parsed.intervalMinutes ?? DEFAULT_SYNC_INTERVAL,
    })
  } catch {
    return null
  }
}

export function saveWebDavConfig(input: WebDavConfig): WebDavConfig {
  const config = normalizeWebDavConfig(input)
  validateWebDavConfig(config)
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config))
  markWebDavDirty()
  window.dispatchEvent(new CustomEvent(WEBDAV_CONFIG_EVENT))
  return config
}

export function markWebDavDirty(): void {
  const current = readWebDavDirtyRevision()
  localStorage.setItem(DIRTY_KEY, String(current + 1))
}

export function readWebDavDirtyRevision(): number {
  const value = Number(localStorage.getItem(DIRTY_KEY) ?? 0)
  return Number.isFinite(value) ? value : 0
}

function clearWebDavDirtyIfUnchanged(revision: number): void {
  if (revision <= 0) return
  if (readWebDavDirtyRevision() === revision) {
    localStorage.removeItem(DIRTY_KEY)
  }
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

function remoteTag(meta: {
  etag: string | null
  lastModified: string | null
}): string | null {
  return meta.etag ?? meta.lastModified
}

function tagConfigKey(config: WebDavConfig): string {
  return `${config.serverUrl}|${config.filePath}|${config.username}`
}

async function readRemoteTag(config: WebDavConfig): Promise<string | null> {
  const raw = await getMeta(LAST_REMOTE_TAG_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as { key?: string; tag?: string }
    return parsed.key === tagConfigKey(config) && parsed.tag ? parsed.tag : null
  } catch {
    return null
  }
}

async function saveRemoteTag(config: WebDavConfig, tag: string | null): Promise<void> {
  if (!tag) return
  await setMeta(
    LAST_REMOTE_TAG_KEY,
    JSON.stringify({ key: tagConfigKey(config), tag }),
  )
}

interface RemoteHead {
  exists: boolean
  tag: string | null
  supported: boolean
}

async function headRemote(config: WebDavConfig): Promise<RemoteHead> {
  const response = await davRequest(config, fileUrl(config), 'HEAD')
  if (response.status === 404) {
    return { exists: false, tag: null, supported: true }
  }
  if (response.status === 405 || response.status === 501) {
    return { exists: true, tag: null, supported: false }
  }
  if (response.status < 200 || response.status >= 300) {
    throw new WebDavError(errorForStatus(response.status, '检查远端变化'))
  }
  const etag = response.headers.etag ?? response.headers['etag'] ?? null
  const lastModified =
    response.headers['last-modified'] ?? response.headers['lastModified'] ?? null
  return {
    exists: true,
    tag: remoteTag({ etag, lastModified }),
    supported: true,
  }
}

function errorForStatus(status: number, action: string): string {
  if (status === 401) return '坚果云账号或应用密码不正确'
  if (status === 403) return '没有权限访问这个 WebDAV 目录'
  if (status === 404) return `${action}失败：远程文件或目录不存在`
  if (status === 409) {
    return '远端目录不存在。请先在坚果云创建该目录，或将同步文件路径改为根目录文件名（例如 tempo-sync.json）'
  }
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

function parseSnapshot(text: string): WebDavSnapshot {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new WebDavError(
      '远端同步文件不是有效 JSON，已停止同步以保护数据。可在设置 → 同步中使用“用本机数据重建远端”修复。',
    )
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
  const text = response.text.replace(/^\uFEFF/, '')
  const etag = response.headers.etag ?? response.headers['etag'] ?? null
  const lastModified =
    response.headers['last-modified'] ?? response.headers['lastModified'] ?? null
  // A zero-byte / whitespace-only file is usually an interrupted Nutstore or
  // manual write. There is no data to preserve, so treat it as an empty
  // snapshot while keeping its ETag. That lets the next conditional PUT
  // replace it with local data instead of failing with 412.
  if (!text.trim()) {
    return {
      snapshot: {
        format: SNAPSHOT_FORMAT,
        version: SNAPSHOT_VERSION,
        saved_at: nowIso(),
        device_id: 'empty',
        tasks: [],
        projects: [],
      },
      etag,
      lastModified,
    }
  }
  return {
    snapshot: parseSnapshot(text),
    etag,
    lastModified,
  }
}

async function uploadSnapshot(
  config: WebDavConfig,
  snapshot: WebDavSnapshot,
  remote: RemoteMeta | null,
): Promise<string | null> {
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
  const etag = response.headers.etag ?? response.headers['etag'] ?? null
  const lastModified =
    response.headers['last-modified'] ?? response.headers['lastModified'] ?? null
  return remoteTag({ etag, lastModified })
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

  // Use only standard methods (GET/PUT/DELETE) so this also works inside
  // Android's CapacitorHttp transport, which rejects WebDAV's MKCOL/PROPFIND.
  const target = fileUrl(config)
  const readResponse = await davRequest(config, target, 'GET')
  if (readResponse.status === 401) {
    return { ok: false, message: errorForStatus(401, '连接') }
  }
  if (readResponse.status !== 404 && (readResponse.status < 200 || readResponse.status >= 300)) {
    return { ok: false, message: errorForStatus(readResponse.status, '连接测试') }
  }

  const probeUrl = `${target}.probe-${crypto.randomUUID()}`
  const writeResponse = await davRequest(
    config,
    probeUrl,
    'PUT',
    { 'Content-Type': 'application/json', 'If-None-Match': '*' },
    '{"probe":"tempo"}',
  )
  if (writeResponse.status < 200 || writeResponse.status >= 300) {
    return {
      ok: false,
      message: errorForStatus(writeResponse.status, '写入测试'),
    }
  }
  await davRequest(config, probeUrl, 'DELETE')
  return {
    ok: true,
    message: readResponse.status === 404
      ? '连接成功，账号可读写，将创建同步文件'
      : '连接成功，账号可读写',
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

  const db = getDB()
  const userId = getSession().userId
  const deviceId = await getDeviceId()
  const dirtyRevision = readWebDavDirtyRevision()
  const lastSyncedAt = await getMeta(LAST_SYNC_KEY)
  const localChanged = dirtyRevision > 0 || !lastSyncedAt

  let lastError: unknown = null
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const previousTag = await readRemoteTag(config)
    const remote = await downloadRemote(config)
    const currentTag = remote ? remoteTag(remote) : null
    const remoteChanged =
      !previousTag || !currentTag || previousTag !== currentTag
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
      let tag = currentTag
      let pushed = 0
      // A local edit, a changed remote file, or a first sync requires a write.
      // An idle interval run only pulls/merges and leaves the remote untouched.
      if (!remote || localChanged || remoteChanged) {
        tag = (await uploadSnapshot(config, snapshot, remote)) ?? tag
        pushed = taskMerge.merged.length + projectMerge.merged.length
      }
      const syncedAt = nowIso()
      await setMeta(LAST_SYNC_KEY, syncedAt)
      await saveRemoteTag(config, tag)
      clearWebDavDirtyIfUnchanged(dirtyRevision)
      return {
        syncedAt,
        pulled: taskMerge.pulled + projectMerge.pulled,
        pushed,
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

export async function downloadWebDavReplace(
  rawConfig: WebDavConfig,
): Promise<WebDavSyncResult> {
  const config = normalizeWebDavConfig(rawConfig)
  validateWebDavConfig(config)
  const db = getDB()
  const userId = getSession().userId
  const dirtyRevision = readWebDavDirtyRevision()
  const remote = await downloadRemote(config)
  if (!remote) {
    throw new WebDavError('远端同步文件不存在，无法仅接收')
  }

  const tasks = remote.snapshot.tasks
    .map((task) => normalizeTask(task, userId))
    .filter((task): task is Task => task !== null)
  const projects = remote.snapshot.projects
    .map((project) => normalizeProject(project, userId))
    .filter((project): project is Project => project !== null)

  await db.transaction('rw', db.tasks, db.projects, async () => {
    await db.tasks.clear()
    await db.projects.clear()
    await db.tasks.bulkPut(tasks)
    await db.projects.bulkPut(projects)
  })

  const syncedAt = nowIso()
  await setMeta(LAST_SYNC_KEY, syncedAt)
  await saveRemoteTag(config, remoteTag(remote))
  clearWebDavDirtyIfUnchanged(dirtyRevision)
  return {
    syncedAt,
    pulled: tasks.length + projects.length,
    pushed: 0,
  }
}

/**
 * Run the selected sync policy with a cheap remote HEAD check for automatic
 * runs. Manual runs always execute and are never skipped by the idle check.
 */
export async function syncWebDavSmart(
  rawConfig: WebDavConfig,
  manual = false,
): Promise<WebDavSyncResult | null> {
  const config = normalizeWebDavConfig(rawConfig)
  validateWebDavConfig(config)
  const lastSyncedAt = await getMeta(LAST_SYNC_KEY)
  const localChanged =
    readWebDavDirtyRevision() > 0 || !lastSyncedAt

  if (config.syncMode === 'upload') {
    if (!manual && !localChanged) return null
    await overwriteWebDavRemote(config)
    return {
      syncedAt: (await getMeta(LAST_SYNC_KEY)) ?? nowIso(),
      pulled: 0,
      pushed: 1,
    }
  }

  if (config.syncMode === 'download') {
    if (manual) return downloadWebDavReplace(config)
    const head = await headRemote(config)
    if (!head.supported) return downloadWebDavReplace(config)
    if (!head.exists) throw new WebDavError('远端同步文件不存在，无法仅接收')
    const previousTag = await readRemoteTag(config)
    const remoteChanged = !previousTag || !head.tag || previousTag !== head.tag
    if (!remoteChanged) return null
    return downloadWebDavReplace(config)
  }

  if (manual) return syncWebDav(config)

  const head = await headRemote(config)
  if (!head.supported || !head.exists) return syncWebDav(config)
  const previousTag = await readRemoteTag(config)
  const remoteChanged = !previousTag || !head.tag || previousTag !== head.tag
  if (!remoteChanged && !localChanged) return null
  return syncWebDav(config)
}

/**
 * Mark every task/project known locally or remotely as deleted and upload the
 * tombstones. This is used by "clear all data" and "restore samples" so the
 * next pull cannot resurrect examples or create a duplicate set.
 */
export async function wipeWebDavData(rawConfig: WebDavConfig): Promise<void> {
  const config = normalizeWebDavConfig(rawConfig)
  validateWebDavConfig(config)
  const db = getDB()
  const userId = getSession().userId
  const deviceId = await getDeviceId()
  const dirtyRevision = readWebDavDirtyRevision()
  let lastError: unknown = null

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const remote = await downloadRemote(config)
    const localTasks = (await db.tasks.toArray()) as Task[]
    const localProjects = (await db.projects.toArray()) as Project[]

    const remoteTasks = remote
      ? remote.snapshot.tasks
          .map((task) => normalizeTask(task, userId))
          .filter((task): task is Task => task !== null)
      : []
    const remoteProjects = remote
      ? remote.snapshot.projects
          .map((project) => normalizeProject(project, userId))
          .filter((project): project is Project => project !== null)
      : []

    const now = nowIso()
    const tasksById = new Map<string, Task>()
    for (const task of remoteTasks) tasksById.set(task.id, task)
    for (const task of localTasks) tasksById.set(task.id, task)
    for (const task of tasksById.values()) {
      task.deleted_at = now
      task.updated_at = now
      task.pending_sync = 0
    }

    const projectsById = new Map<string, Project>()
    for (const project of remoteProjects) projectsById.set(project.id, project)
    for (const project of localProjects) projectsById.set(project.id, project)
    for (const project of projectsById.values()) {
      project.deleted_at = now
      project.updated_at = now
      project.pending_sync = 0
    }

    const snapshot: WebDavSnapshot = {
      format: SNAPSHOT_FORMAT,
      version: SNAPSHOT_VERSION,
      saved_at: now,
      device_id: deviceId,
      tasks: Array.from(tasksById.values()),
      projects: Array.from(projectsById.values()),
    }

    try {
      const tag =
        (await uploadSnapshot(config, snapshot, remote)) ??
        (remote ? remoteTag(remote) : null)
      await setMeta(LAST_SYNC_KEY, now)
      await saveRemoteTag(config, tag)
      clearWebDavDirtyIfUnchanged(dirtyRevision)
      return
    } catch (error) {
      lastError = error
      if (error instanceof WebDavError && error.status === 412) continue
      throw error
    }
  }

  throw lastError ?? new WebDavError('远端文件正在被其他设备更新，请稍后重试')
}

/**
 * Rebuild the remote file from local data without parsing the current remote
 * body. Used to recover a manually edited/corrupted JSON file.
 */
export async function overwriteWebDavRemote(rawConfig: WebDavConfig): Promise<void> {
  const config = normalizeWebDavConfig(rawConfig)
  validateWebDavConfig(config)
  const db = getDB()
  const userId = getSession().userId
  const deviceId = await getDeviceId()
  const dirtyRevision = readWebDavDirtyRevision()
  let lastError: unknown = null

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await davRequest(config, fileUrl(config), 'GET')
    if (response.status !== 404 && (response.status < 200 || response.status >= 300)) {
      throw new WebDavError(errorForStatus(response.status, '读取远端文件'))
    }
    const remote: RemoteMeta | null = response.status === 404
      ? null
      : {
          etag: response.headers.etag ?? response.headers['etag'] ?? null,
          lastModified:
            response.headers['last-modified'] ??
            response.headers['lastModified'] ??
            null,
        }

    const localTasks = (await db.tasks.toArray()) as Task[]
    const localProjects = (await db.projects.toArray()) as Project[]
    const snapshot: WebDavSnapshot = {
      format: SNAPSHOT_FORMAT,
      version: SNAPSHOT_VERSION,
      saved_at: nowIso(),
      device_id: deviceId,
      tasks: localTasks.map((task) => normalizeTask(task, userId)).filter(
        (task): task is Task => task !== null,
      ),
      projects: localProjects
        .map((project) => normalizeProject(project, userId))
        .filter((project): project is Project => project !== null),
    }

    try {
      const tag =
        (await uploadSnapshot(config, snapshot, remote)) ??
        (remote ? remoteTag(remote) : null)
      await setMeta(LAST_SYNC_KEY, nowIso())
      await saveRemoteTag(config, tag)
      clearWebDavDirtyIfUnchanged(dirtyRevision)
      return
    } catch (error) {
      lastError = error
      if (error instanceof WebDavError && error.status === 412) continue
      throw error
    }
  }

  throw lastError ?? new WebDavError('远端文件正在被其他设备更新，请稍后重试')
}

export async function readWebDavLastSyncedAt(): Promise<string | null> {
  return getMeta(LAST_SYNC_KEY)
}
