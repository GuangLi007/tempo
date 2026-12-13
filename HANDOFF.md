# Tempo 交接文档

最后更新：2026-12-08
项目路径：`D:\My_Project\Tempo`（已从 C 盘迁移）  
当前已安装开发验证版本：**1.3.6**（Android versionCode 11）；正式 Release 为 **1.3.0**
v1.3.0 tag 提交：`593c7fe`（交接文档本身的提交可能晚于该 tag，以 `git log` 为准）  
仓库：https://github.com/GuangLi007/tempo （public）  
最新 Release：https://github.com/GuangLi007/tempo/releases/tag/v1.3.0

> 这是给下一位开发 AI/工程师的交接文档。先读本文，再读 `README.md`、`src/lib/webdav.ts`、`src/context/SyncContext.tsx` 和 `src/lib/ai.ts`。
>
> **UI 大修进行中，工作区有未提交源码修改。** 当前手机实机反馈、已改内容、未构建 CSS 和下一步，见 `HANDOFF-UI.md` 与 `TODO.md`。继续改界面前先读这两份文档。
>
> 最重要的三条约束：
> 1. **只交付 Android 与 Windows**。Web/PWA 构建仍存在，但用户明确不需要 Web 版，不要把 Web 当交付目标。
> 2. **不要提交签名私钥、口令文件、`.env`、API Key 或 GitHub Token**。相关文件已被 `.gitignore` 排除。
> 3. **WebDAV 同步是单 JSON 文件协议**，不是 Obsidian 的多文件 Vault。改同步前先理解“墓碑 + LWW + ETag + 脏标记”的完整链路。

---

## 1. 产品与用户偏好

新建面板默认为 AI 规划，并提供待办任务、截止事项模式。待办支持直接设置执行时段；截止事项支持截止日期、可选时刻和可选执行时段。AI 按上下文时区解释日期型截止，并保留计划时间与截止时间的独立性。1.3.6 已安装到手机 PJV110；默认 AI 模式及手动模式布局已实机查看。原生通知、持久化单项循环和各日历模式的截止标记见 `TODO.md`。

DDL 展示工作区更新：列表截止日标红并与同日执行时间合并；月历优先展示截止旗标；时间轴添加可点开的截止线，日期型截止放在全天栏；首页将今日截止任务排在前面并展示截止时刻／逾期状态。尚未生成新版 APK，需后续实机确认密集日程下时间轴标签的可读性。

Tempo 是一个本地优先的个人任务/时间管理应用，线性风格深色 UI，中文界面。用户的核心使用场景是：

- 手机（Android APK）和电脑（Windows Electron）两端使用。
- 以本机 IndexedDB 为第一数据源，离线也能完整使用。
- 通过坚果云 WebDAV 在两台设备间同步一个 JSON 文件。
- 可选 AI 计划助手：内置 OpenAI 兼容接口，或复制提示词给外部 AI，再粘贴 JSON。
- 用户不希望高频同步；1.3.0 已将其改为“定时/手动 + 智能检查”。
- 用户不喜欢“示例数据被云端复活/重复”；相关生命周期问题已修复，不要再改回简单 clear。
- 用户机器上曾出现 `C:\Users\ASUS\Nutstore\1\Tempo\tempo-sync.json` 为 0 字节（外部编辑/Nutstore 写入中断）。1.3.0 会把 0 字节远端当作空文件自动重建；非空损坏则用“重建远端文件”。

当前功能边界：

- 不含多人协作、任务依赖、甘特图、番茄钟、第三方日历双向同步。
- 单文件 WebDAV 同步，不支持 Obsidian 式路径过滤、大文件跳过、逐文件操作预览/日志。
- Windows 包未做商业代码签名。
- 没有 iOS 构建。
- Supabase 代码路径保留，但 1.3.0 没有重新做端到端 Supabase 验证。

---

## 2. 仓库、版本与发布物

### 2.1 仓库

- GitHub 账号：`GuangLi007`
- 仓库：https://github.com/GuangLi007/tempo
- 默认分支：`main`
- Tag：`v1.1.0`、`v1.3.0`
- `v1.3.0` 对应提交：`593c7fe`（Tempo 1.3.0: smart WebDAV sync, mobile UX and sync recovery）

### 2.2 当前 Release

发布页：https://github.com/GuangLi007/tempo/releases/tag/v1.3.0

| 文件 | 大小 | SHA-256 |
|---|---:|---|
| `Tempo-Android-1.3.0.apk` | 3,976,359 | `f0391f8d284d1805ae9311447ef884f5dba983af7f476d8078b6ddc94a382cf0` |
| `Tempo-Setup-1.3.0.exe` | 102,445,115 | `3d63f1e39585f40a3816e16dd2d67ec0d3be5c4124ef62edd32ed673e91151ee` |
| `Tempo-Windows-Portable-1.3.0.zip` | 133,145,738 | `442f93a2ddc1fc9c4d291a3c824eed899777a979c7fdfad13f11b1ad412262cd` |

Release 附件另有 `README.txt`、`SHA256SUMS.txt`。

### 2.3 本地交付目录

```text
D:\My_Project\Tempo\release\
  android\Tempo-Android-1.3.0.apk
  windows\Tempo-Setup-1.3.0.exe
  windows\Tempo-Windows-Portable-1.3.0.zip
  README.txt
  SHA256SUMS.txt
```

`release/` 被 `.gitignore` 忽略，因此这些二进制不会进源码仓库；它们作为 GitHub Release 附件发布。

### 2.4 构建产物路径

- Android 原始输出：`android/app/build/outputs/apk/release/app-release.apk`
- Windows 安装器：`release/windows/Tempo-Setup-${version}.exe`
- Windows 解包目录：`release/windows/win-unpacked/`
- 便携 ZIP：由 `win-unpacked` 手动压缩生成；`electron-builder` 的 `portable` 单文件目标在本机很慢/容易卡住，不建议等待。

---

## 3. 技术架构

### 3.1 技术栈

- React 19 + TypeScript + Vite 7
- Dexie / IndexedDB，`dexie-react-hooks` 的 `useLiveQuery`
- date-fns
- react-router-dom v7（原生包使用 `HashRouter`）
- Capacitor 7 Android
- Electron 38 + electron-builder 26 Windows
- Supabase Auth/Postgres（可选）
- 手写 CSS 设计系统，无 UI 框架

### 3.2 三套运行外壳

| 外壳 | Web 资源 | 路由 | 网络 | 数据 |
|---|---|---|---|---|
| Web 开发/预览 | `dist/` | BrowserRouter | 浏览器 fetch/CORS | IndexedDB |
| Android | `dist-native/` | HashRouter | CapacitorHttp | IndexedDB（WebView） |
| Windows | `dist-native/` | HashRouter | Electron IPC `fetch` | IndexedDB（`%APPDATA%\Tempo`） |

`VITE_NATIVE=1` 时：

- Vite 输出到 `dist-native/`
- 资源使用相对路径
- 路由切换为 `HashRouter`
- PWA Service Worker 被注销并清理缓存，避免 APK/EXE 升级后读到旧缓存

`src/lib/platform.ts` 判断：

```ts
isNativeShell = buildTarget || capacitorNative || fileProtocol
isElectronShell = file:// || UA 包含 Electron
isAndroidShell = isNativeShell && !isElectronShell
```

### 3.3 原生 HTTP 桥

`src/lib/http.ts` 的 `platformHttpRequest()` 按顺序选择：

1. `window.tempoDesktop.httpRequest`（Electron preload → IPC → Node `fetch`）
2. Android `CapacitorHttp.request`
3. 浏览器 `fetch`，带 `cache: 'no-store'`

Electron 主进程 `desktop/main.cjs` 允许的方法（历史集合）：

```text
GET PUT POST PROPFIND MKCOL DELETE HEAD
```

Android 的底层是 `HttpURLConnection`，只允许标准方法。**WebDAV 同步现在只用 GET/PUT/HEAD/DELETE，不再使用 MKCOL/PROPFIND**，这是 1.2.1 修复 Android `Expected one of [OPTIONS, GET, ...] but was MKCOL` 的关键。

### 3.4 数据流

- 所有任务/项目写入先落 Dexie。
- `notifyDataChanged()` 触发 `tempo:data-changed` 自定义事件。
- WebDAV 模式下该事件只标记“本地脏”，不立即同步。
- UI 通过 `useLiveQuery` 自动响应数据库变化。
- 同步器直接读写 Dexie，不主动派发 `tempo:data-changed`，避免把“拉取”误判成“本地编辑”。

---

## 4. 数据层

### 4.1 数据库名称与 Session

`src/data/db.ts`：

- 本地/WebDAV：数据库名 **`tempo_local`**，session `local`，`cloud=false`
- Supabase：由 `configureDataSession` 生成 `tempo_<safeName>`，`cloud=true`

**关键：WebDAV 并不设置 cloud session**。因此：

- `seedIfEmpty()` 在 WebDAV 模式下仍可播种示例数据。
- `clearAllData()` 在 WebDAV 模式下走“本地清空”分支；但设置页会先调用 `wipeWebDavData()` 写远端墓碑，再清本地。
- `pending_sync` 字段主要用于 Supabase，不是 WebDAV 的判断依据。

### 4.2 数据模型

`src/types.ts`：

```ts
Task {
  id, user_id, title, description,
  status: 'todo'|'in_progress'|'done',
  priority: 'high'|'medium'|'low',
  project_id, start_at, end_at, due_at, completed_at,
  created_at, updated_at, deleted_at,
  pending_sync?: 0|1
}

Project {
  id, user_id, name, description, color, sort_order,
  created_at, updated_at, deleted_at, pending_sync?
}
```

- `start_at`、`end_at`、`due_at` 是三个独立字段。
- 删除是软删除（`deleted_at`），墓碑参与同步。
- 冲突粒度是每条记录，按 `updated_at` LWW。
- WebDAV 快照里的时间一般是 ISO 字符串（通常带 UTC `Z`）；AI 输入允许带 `+08:00` 偏移，写入前标准化。

### 4.3 示例数据与清空

`src/data/seed.ts`：

- `seedIfEmpty()`：若 `seed_initialized` 存在或任务数 > 0，则跳过；cloud session 直接跳过。
- `resetDemoData()`：清空 tasks/projects，删除 `seed_initialized`，再播种，最后 `notifyDataChanged()`。
- `clearAllData()`：
  - cloud session：把现有行设为墓碑（`pending_sync=1`），让删除传播。
  - 本地/WebDAV session：直接 `clear()`。
  - 两者最后都写 `seed_initialized`，防止重开时自动播种。

设置页的“清除数据/恢复示例”在 `provider === 'webdav'` 时会先调用 `wipeWebDavData(config)`，然后才清本地/播种。不要绕过这个顺序，否则旧远端数据会通过 LWW 合并回来。

### 4.4 Inbox 语义

`src/views/Inbox.tsx` 过滤条件只有：

```ts
tasks.filter((task) => !task.project_id)
```

所以：

- “收件箱” = 未归入任何项目，不是“没有日期”。
- 有 `start_at` 的任务仍会出现在 Inbox；也会出现在日历/近期。
- AI 新建任务如果 `project_id: null`，就会进收件箱。这是用户曾问过的问题，不要误判为 bug。

### 4.5 导入/导出

`src/lib/dataTransfer.ts` 处理 JSON 导入/导出。导入前应确认字段格式；导出不含 WebDAV 凭据和 AI Key。

---

## 5. WebDAV 同步（最重要）

实现文件：`src/lib/webdav.ts`  
状态调度：`src/context/SyncContext.tsx`  
配置 UI：`src/components/WebDavSettings.tsx`  
设置页清除/恢复：`src/views/Settings.tsx`

### 5.1 配置存储

localStorage key：`tempo.webdav`

```ts
interface WebDavConfig {
  serverUrl: string
  username: string
  password: string       // 坚果云应用密码，不是登录密码
  filePath: string
  syncMode: 'bidirectional' | 'upload' | 'download'
  autoSync: boolean
  intervalMinutes: 5 | 15 | 30 | 60
}
```

默认值：

- `serverUrl`: `https://dav.jianguoyun.com/dav/`
- `filePath`: `tempo-sync.json`（根目录）
- `syncMode`: `bidirectional`
- `autoSync`: `true`
- `intervalMinutes`: `15`

旧配置没有新字段时，`readWebDavConfig()` 会补默认值。保存配置会派发 `tempo:webdav-config` 事件，并调用 `markWebDavDirty()`。

### 5.2 远端快照格式

文件是普通 JSON，未加密：

```json
{
  "format": "tempo-sync",
  "version": 1,
  "saved_at": "2026-12-07T08:00:00.000Z",
  "device_id": "uuid",
  "tasks": [ /* Task[]，含墓碑 */ ],
  "projects": [ /* Project[]，含墓碑 */ ]
}
```

限制：

- 最多 5000 个任务、500 个项目；解析超限会拒绝同步。
- 非 JSON / 格式不匹配 / 版本不匹配会停止同步并保护本地。
- 0 字节或纯空白：视为空快照，保留其 ETag，下一次条件 PUT 会用本地数据重建。
- 非空损坏：抛出错误，设置里“重建远端文件”可以用本机数据覆盖修复。

### 5.3 使用的 HTTP 方法

现在只使用：

- `HEAD`：自动空闲检查
- `GET`：读取/合并
- `PUT`：上传
- `DELETE`：测试连接的临时探针文件清理

**不再使用 MKCOL / PROPFIND**。  
根目录文件默认可直接写入；如果配置了子目录（例如 `Tempo/tempo-sync.json`），必须先在坚果云里创建该目录，否则 PUT 会 409。

`testWebDavConnection()` 现在的流程：

1. `GET` 目标文件；404 视为尚未创建，401 直接报账号/密码错误。
2. 在目标旁边 PUT 一个临时文件 `<file>.probe-<uuid>`，`If-None-Match: *`。
3. 成功后 DELETE 探针。
4. 返回“账号可读写”或“将创建同步文件”。

这样避免 Android 不支持 MKCOL 的问题，同时能检测目录不存在/无写权限。

### 5.4 HEAD / ETag 智能检查

localStorage/IndexedDB meta：

- `last_synced_at`：上次成功同步
- `webdav_last_remote_tag`：JSON `{ key, tag }`，`key` 包含 server URL + filePath + username，`tag` 优先用 ETag，没有则用 Last-Modified
- `tempo.webdav.dirty_revision`：本地修改代数（localStorage）
- `webdav_device_id`：同步文件里的设备 ID

自动运行 `syncWebDavSmart(config, manual=false)`：

- 双向：
  1. 若本地 dirty 或从未同步，需要处理。
  2. 否则发一次 `HEAD`。
  3. 远端 tag 与本地记录一致且不 dirty → 直接跳过，不 GET/PUT。
  4. 否则执行 `syncWebDav()`。
- 仅发送：没有本地 dirty 时跳过；有 dirty 时用本机覆盖远端，不做合并。
- 仅接收：HEAD 检测远端 tag；无变化跳过；有变化时用远端替换本机。
- 手动 `manual=true`：永远执行，不做空闲跳过。

`syncWebDav()` 的双向逻辑：

- 捕获开始时的 dirty revision。
- GET 远端（如果 404 则视为空）。
- 规范化、过滤非法记录。
- 按 `id` 合并本地和远端，`updated_at` 较新者胜出；墓碑同样参与。
- 写回 Dexie。
- 如果“远端不存在 / 本地 dirty / 远端 tag 变化”，上传合并快照；否则跳过 PUT。
- 上传用 `If-Match`/ETag；若 412，则重试最多 3 次（重新 GET、合并、PUT）。
- 成功后写 `last_synced_at`、远端 tag；如果 dirty revision 没在同步期间再增长，则清空 dirty。

### 5.5 快速/手动/自动频率

1.3.0 的行为（不要退回 1.2.0 之前的每编辑 900ms）：

- **本地编辑**：只 `markWebDavDirty()`，不立即发请求；SyncBadge 显示“待同步”。
- **WebDAV 自动同步**：默认 15 分钟；可选 5/15/30/60 或仅手动。
  - 若上次同步已超过间隔，启动后约 1.2 秒触发一次。
  - 之后每个 interval 触发一次 `syncWebDavSmart(false)`。
- **不监听** WebDAV 的编辑事件/窗口焦点/`online`/visibility 立即同步。
- **不轮询 30 秒**。
- **失败不自动 5–60 秒重试**；下一次定时或手动同步重试。
- 设置同步卡片有“立即同步”，调用 `syncNow()` → `performSync(true)`。
- Supabase 分支仍保留原有的 900ms 防抖、30 秒轮询、online/focus 行为；这是两套不同策略，不要误改。

SyncContext 的状态：

- `status: synced | syncing | offline | error | local`
- `pendingCount`：WebDAV 是二值（有/无本地修改），不是精确条数；Supabase 是真实待同步行数。
- `lastSyncedAt`
- `error`

### 5.6 清除 / 恢复示例 / 修复

- `wipeWebDavData(config)`：
  - GET 远端（若为空/0 字节也处理）。
  - 收集本地和远端所有已知 task/project ID。
  - 全部改成墓碑，写远端快照。
  - 这样其他设备下次同步会收到删除，而不是把示例拉回来。
- 设置页“清除所有数据”：
  1. WebDAV 模式下先 `wipeWebDavData`；
  2. 再 `clearAllData()`；
  3. 本地清空，设置 `seed_initialized`。
- 设置页“恢复示例”：
  1. WebDAV 模式下先 wipe；
  2. 再 `resetDemoData()` 清空并播种一组；
  3. 只保留一组示例，不再与旧远端重复。
- “重建远端文件”：
  - `overwriteWebDavRemote` 不解析远端 body，只取 ETag；
  - 用本机当前 tasks/projects 生成完整快照并覆盖；
  - 用于非空损坏 JSON、手动编辑错误。
- 0 字节远端：
  - `downloadRemote` 返回空快照 + ETag；
  - 双向同步会用本地数据填充；
  - 不会永远报“不是有效 JSON”。

### 5.7 安全与数据注意

- WebDAV 文件是**明文 JSON**，不含凭据，但任务/项目内容全部可见。
- WebDAV 密码和 AI API Key 都存在本机 `localStorage`，未做系统钥匙串/加密。
- `tempo.webdav` 配置不会写入同步文件。
- 首次启用前应清除示例，否则示例会作为普通任务同步。
- 不要把同步文件手动清空/改成非 JSON；如果已经损坏，用 App 的“重建远端文件”。
- 用户当前（至少在 1.3.0 之前）使用过的旧路径是 `Tempo/tempo-sync.json`。如果目录已存在，保留该路径可延续旧数据；1.3.0 新默认是根目录 `tempo-sync.json`。两者不是同一个远端文件，切换会让旧数据“消失”，不要随意改路径。
- 移动端坚果云超时/网络失败只显示错误，不丢本地修改。

### 5.8 已知同步边界

- 单 JSON 无法保留“云端独有但本地没有”的同时只发送；因此只有三种方向，不实现 Obsidian 的 5 种文件级策略。
- 没有逐操作预览、同步日志、路径过滤、大文件跳过；这些是 Obsidian 文件同步场景，不适用于单 JSON 任务库。
- 两个设备同时从零开始同步且都有不同数据时，按记录 LWW 合并；不是整文件覆盖。
- `last_synced_at` 是全局的，不是按配置分文件；切换路径/账号后 pending 判断可能不精确。远端 tag 已按配置区分。
- 清理远端后，`clearAllData()` 的本地清空会再次标记 dirty；下一次同步会补一次空快照，属正常但 badge 可能短暂显示待同步。
- WebDAV 自动同步启动时可能有“配置保存后的手动同步”和“到期检查”两次调用；`inFlight` 会合并，但不要简单去掉保护。

---

## 6. Supabase（可选，保留）

- 入口：`.env` 中的 `VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`。
- 迁移：`supabase/migrations/001_initial.sql`。
- 表 + RLS；用户只能访问 `user_id = auth.uid()`。
- 同步实现：`src/lib/sync.ts`；任务/项目有 `pending_sync`，近实时 900ms/30s/窗口焦点触发。
- Provider 优先级：**WebDAV（若配置） > Supabase（若构建并登录） > local**。
- 1.3.0 只验证了 WebDAV；Supabase 代码没删、没大改，但未做完整端到端回归。若继续维护，先补 Supabase 测试。

---

## 7. AI 计划助手

实现：`src/lib/ai.ts`、`src/data/ai.ts`、`src/components/AiPanel.tsx`、`src/components/AiSettings.tsx`

### 7.1 配置

localStorage key：`tempo.ai`

```ts
{
  baseUrl: 'https://api.deepseek.com/v1',
  model: 'deepseek-chat',
  apiKey: ''
}
```

- `chatEndpoint()`：若 Base URL 已以 `/chat/completions` 结尾则直接用，否则追加。
- 走 `platformHttpRequest`：Electron IPC / Android CapacitorHttp / Web fetch。
- 支持 `response_format: {type:'json_object'}`；如果服务返回 400 且提到 response_format，会自动改用普通请求再试。
- 超时 90 秒。
- 只保存本机，不写入 WebDAV。

### 7.2 两种模式

**内置 API：**

- 生成 JSON plan；先预览，用户确认后 `applyAiPlan`。
- 操作类型：create / update / complete / delete。
- 未知任务 ID、非法时间、缺标题会阻止 apply。
- `project_name` 可解析到已有项目；找不到则为 null，任务进 Inbox。

**外部 AI（复制/粘贴）：**

- 不配置 Key 也可用。
- 复制 `AI_SYSTEM_PROMPT + 当前上下文 + 用户需求`。
- 粘贴返回 JSON；`parseAiPlan` 支持直接对象、Markdown 代码围栏、数组。
- 同样先预览后应用。

### 7.3 上下文范围

- `today`：未完成任务中，`start_at ?? due_at` 不晚于今天 23:59:59。
- `week`：未完成任务中，`start_at ?? due_at` 不晚于今天 +7 天。
- `all`：全部未完成任务。
- 最多发送 300 个任务；项目全部发送。
- **已知限制**：`today`/`week` 会排除没有 `start_at` 且没有 `due_at` 的任务（Inbox 未安排任务）；需要处理这些任务时用 `all`。
- 已完成任务不在 AI 上下文里（`status !== 'done'`）。
- 描述截断 180 字，标题等有长度限制。

### 7.4 Plan 格式

```json
{
  "summary": "一句话说明",
  "operations": [
    {
      "type": "create",
      "title": "光电子技术 期末考试",
      "description": "考试地点：品学楼A105",
      "priority": "medium",
      "project_id": null,
      "start_at": "2026-11-13T10:30:00+08:00",
      "end_at": "2026-11-13T12:30:00+08:00",
      "due_at": null
    },
    { "type": "update", "id": "已有 ID", "start_at": "...", "due_at": null },
    { "type": "complete", "id": "已有 ID" },
    { "type": "delete", "id": "已有 ID" }
  ]
}
```

限制：`operations` 最多 100 条；`parseAiPlan` 会剥离代码围栏；`validateAiPlan` 校验 ID；`applyAiPlan` 逐条调用 `models.ts`，因此会正常更新 `updated_at`/同步脏标记。

### 7.5 Inbox 与 AI 创建

AI 返回 `project_id: null` 时，新建任务会进入 Inbox（未归项目），不是放进“今天”就自动离开 Inbox。若用户问为什么在收件箱，答案就是 `project_id` 为空；指定项目即可移出。

---

## 8. Android 详细说明

### 8.1 构建环境

工具链已于 2026-12-07 迁移到 `D:\Pack`：

- JDK 21：`D:\Pack\Java\jdk-21`（Android 构建使用）
- JDK 17：`D:\Pack\Java\jdk-17.0.15`（保留）
- Android SDK：`D:\Pack\Android\Sdk`（`android/local.properties` 已改为该路径）
- Gradle user home：`D:\Pack\Gradle`
- npm cache：`D:\Pack\npm-cache`（用户 `.npmrc` 已设置）
- npm 全局前缀：`D:\Pack\npm-global`
- pip cache：`D:\Pack\pip-cache`
- Python 3.13：`D:\Pack\Python\Python313`（PATH、HKCU PythonCore 注册表、`py` 启动器已指向 D）
- Electron 缓存：`D:\Pack\electron\Cache`、`D:\Pack\electron-builder\Cache`
- Android 用户目录/AVD：`D:\Pack\Android\.android`（`ANDROID_USER_HOME` / `ANDROID_AVD_HOME`）
- compileSdk/targetSdk：35
- minSdk：23

`android/gradle.properties` 已设置 `org.gradle.java.home=D:/Pack/Java/jdk-21`，因此不需要依赖系统 `java` 的默认版本。

Gradle wrapper 仍指向华为镜像 8.11.1；本机已验证 **Gradle 8.9 缓存可离线构建**：

```powershell
$env:JAVA_HOME='D:\Pack\Java\jdk-21'
$env:ANDROID_HOME='D:\Pack\Android\Sdk'
$env:ANDROID_SDK_ROOT=$env:ANDROID_HOME
$env:GRADLE_USER_HOME='D:\Pack\Gradle'

npm run build:native
npx cap sync android

# 本机已验证可用的离线命令
& "D:\Pack\Gradle\wrapper\dists\gradle-8.9-bin\90cnw93cvbtalezasaz0blq0a\gradle-8.9\bin\gradle.bat" `
  :app:assembleRelease --no-daemon --console=plain --offline --max-workers=1
```

`npm run android:apk` 会走 `gradlew.bat`（8.11.1）。用 8.11.1 + `--offline` 目前会提示 AGP 缓存不可用；可联网运行一次，或继续使用已经验证的 Gradle 8.9 命令。

> 2026-12-07 已通过 UAC 管理员脚本完成：
> - 删除旧 `C:\Program Files\Java\jdk-21`（D 盘 JDK 已先验证）；
> - 从 Machine PATH 移除 `C:\Program Files\Common Files\Oracle\Java\javapath`；
> - 删除 Oracle javapath 目录。
>
> 注意：当前已经运行的 DSH/终端/IDE 进程仍继承旧环境，需要重启终端、IDE 或 DSH 才能看到新的 D 盘 PATH；脚本中显式设置 `JAVA_HOME` 不依赖重启。

### 8.2 签名

- keystore：`native-signing/tempo-release.jks`（已 gitignore）
- 口令：`android/keystore.properties`（已 gitignore）
- `android/app/build.gradle` 读取这些文件；没有它们会构建未签名/失败。
- **后续升级必须使用同一个 keystore**，否则无法覆盖安装，数据会丢。
- 当前 `versionCode 5`，`versionName "1.3.0"`, applicationId `com.tempo.planner`。
- 签名验证：

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\build-tools\35.0.0\apksigner.bat" verify release\android\Tempo-Android-1.3.0.apk
```

### 8.3 WebView / 网络

- Android 正常请求走 `CapacitorHttp`；WebDAV 只用标准方法。
- 不要恢复 MKCOL/PROPFIND 自动建目录，否则 Android 会再次报方法不支持。
- 子目录必须先创建；默认根目录文件最稳。
- `AndroidManifest.xml` 只有 INTERNET 权限；cleartext 禁止（`usesCleartextTraffic=false`），所以 WebDAV 必须是 https（本机 mock http 仅用于测试）。
- 数据在应用私有 IndexedDB；卸载会清除。

### 8.4 移动端 UI 修复

- 新建任务 QuickAdd 在 ≤800px 时全屏，输入框在顶部，顶部有“创建”按钮；避免键盘遮挡。
- 坚果云密码和 AI API Key 使用 `type="text"` + CSS `-webkit-text-security: disc`，目的是绕过 Android 安全键盘、允许粘贴；不是 `type=password`。
- Windows 界面缩放不作用于 Android；Android 没有字号设置。
- 手机隐藏 `.app-header`（顶栏）与各页大标题；新建任务只保留底部中间按钮，桌面只保留侧栏左上角入口。
- 手机日历三种模式：列表（`AgendaList`）/ 时间轴（单日 `TimeGrid`）/ 总览（`MonthView`）；桌面为周 / 月。
- 时间轴手势：双指缩放小时高度（36–96px，默认 56）；单日时间轴左右滑动切换日期；长按 300ms 后才进入拖动，提前移动 >10px 取消拖动并把手势还给滚动。
- `TimeGrid` 用单一滚动容器 `.timegrid-scroll` 同时负责横向与纵向滚动，表头与「全天」行在其中 sticky。

---

## 9. Windows / Electron 详细说明

### 9.1 主进程

`desktop/main.cjs`：

- `tempo://` 自定义安全协议，加载 `dist-native`。
- 不用 `file://`：ES module/CORS 会失败。
- `BrowserWindow`: 1440×900，min 1040×680，`sandbox: true`，`contextIsolation: true`，`nodeIntegration: false`。
- `preload.cjs` 暴露：
  - `tempoDesktop.httpRequest(options)`
  - `tempoDesktop.setZoomFactor(factor)`
- `ipcMain.handle('tempo:http-request')` 用 Node `fetch`，支持方法集合含 GET/PUT/POST/PROPFIND/MKCOL/DELETE/HEAD；超时最大 120s；仅 http/https。
- `ipcMain.handle('tempo:set-zoom-factor')`，clamp 0.85–1.4，默认 1.1。
- 没有单实例锁；没有自动更新。
- 用户数据：`%APPDATA%\Tempo`（IndexedDB）。

### 9.2 界面缩放

- 设置 → 外观 → Windows 界面大小：90/100/110/120%。
- `PlannerContext` 读取 `tempo.uiScale`，通过 preload IPC 调 Electron `webContents.setZoomFactor`。
- 默认 1.1；主进程创建窗口也先设 1.1，避免闪小。
- Android/Web 不显示这个控件。

### 9.3 构建

```powershell
$env:ELECTRON_BUILDER_BINARIES_MIRROR='https://npmmirror.com/mirrors/electron-builder-binaries/'
$env:CSC_IDENTITY_AUTO_DISCOVERY='false'
npm run build:native
npx electron-builder --win nsis --x64 --config electron-builder.yml
```

不要直接等 `npm run desktop:build` 的 `portable` 单文件目标：本机曾出现长时间压缩/目录 rename EPERM。发布用的做法是只构建 NSIS，再用 `win-unpacked` 手动打 ZIP。

```powershell
$seven="$env:LOCALAPPDATA\electron-builder\Cache\7zip@1.0.0\7zip-win-x64-1nrf7\bin\7za.exe"
Push-Location release\windows\win-unpacked
& $seven a -tzip -mx=5 ..\Tempo-Windows-Portable-1.3.0.zip *
Pop-Location
```

- Windows 安装包未签名，SmartScreen 警告正常。
- 之前的安装失败提示 `Uninstall Tempo.exe` 被占用，解决：关闭 Tempo/electron，重启，或使用便携 ZIP。
- **本自动化环境无法真正启动 Electron GUI**（`app.whenReady()` 不触发/窗口不交互）。只能通过 asar 内容、打包产物、浏览器渲染器测试来验证；不要声称已在 Windows 桌面实际点过。
- `Tempo-Setup-1.3.0.exe` / portable ZIP 已构建并发布；以后改动后必须重新检查 asar 包含最新 `dist-native`。

---

## 10. 版本升级与发布流程

### 10.1 改版本号

至少更新：

- `package.json` `version`
- `package-lock.json` 顶层 version（运行 `npm install --package-lock-only --ignore-scripts`）
- `android/app/build.gradle` `versionCode`（递增）和 `versionName`
- `src/views/Settings.tsx` 页脚 `V1.x.x`
- `README.md` / `release/README.txt` 中版本号
- 如发布：`release/` 文件名、SHA256SUMS、GitHub Release

### 10.2 构建并收集

```powershell
npm run build:native
npx cap sync android
# Android assembleRelease（见 8.1）
# Windows electron-builder --win nsis --x64（见 9.3）
Copy-Item android\app\build\outputs\apk\release\app-release.apk release\android\Tempo-Android-<v>.apk
# Windows Setup 已经输出；创建 portable ZIP
```

生成校验：

```powershell
Get-FileHash -Algorithm SHA256 release\android\Tempo-Android-<v>.apk
Get-FileHash -Algorithm SHA256 release\windows\Tempo-Setup-<v>.exe
Get-FileHash -Algorithm SHA256 release\windows\Tempo-Windows-Portable-<v>.zip
```

### 10.3 GitHub

仓库当前 public，账号 `GuangLi007`。发布时需要更新：

- `main` 源码
- tag（如 `v1.3.0`）
- Release 附件（APK/EXE/ZIP/README/SHA）

历史方式：GitHub REST API 创建 release 后，用 `curl --data-binary @file` 上传到 `uploads.github.com`。注意：

- 不要把 PAT 写入仓库/脚本/日志。
- 上一轮对话中的两个 PAT 已暴露，**应视为已泄露并撤销/轮换**；下一个会话不要复用旧 token。
- Release 附件不是源码；`release/` 在 `.gitignore` 中。

---

## 11. 已验证内容（截至 1.3.0）

### 11.1 WebDAV / 同步

用本地 mock WebDAV（GET/PUT/HEAD/DELETE，ETag/412/0 字节/损坏 JSON）验证：

- 两台独立客户端 A/B 通过同一 JSON 双向同步任务。
- 无 MKCOL/PROPFIND 请求。
- 清除数据后远端收到墓碑；重开页面不复活示例。
- 恢复示例只生成一组唯一任务（17 个），不与旧远端重复。
- 断开同步后清空、重开不重新播种。
- 0 字节远端自动恢复为有效 JSON。
- 非空损坏远端： “重建远端文件” 覆盖修复。
- 自动模式 idle：5 分钟后只有 1 个 HEAD。
- 自动模式有本地修改：HEAD + GET + PUT。
- 手动模式 idle：8 秒内 0 请求。
- 上传方向：本机覆盖云端，云端独有任务不保留。
- 设置持久化：同步方向/自动间隔保存后 reload 仍生效。

### 11.2 AI / UI

- mock OpenAI 兼容接口生成预览、应用 update/complete。
- 外部 AI JSON 粘贴、解析、预览、应用。
- 复制的外部提示词包含系统提示和当前上下文。
- 移动端新建任务全屏、输入框在顶部；密码字段是 text + 遮罩，可粘贴。
- Windows UI 缩放 mock preload 后点击 120% 能调用 `setZoomFactor` 并持久化。

### 11.3 工具链迁移验证

- JDK 21 / Android SDK / Gradle 缓存已迁移到 `D:\Pack`。
- 使用 D 盘工具链执行 `:app:assembleRelease` 成功（Gradle 8.9，离线缓存）。
- Python 3.13 已迁移；`python`、`py -3.13`、`pip.exe`、`hf.exe` 均验证从 D 盘执行；Python 控制台脚本已用 distlib 重建。
- npm 全局前缀已改为 `D:\Pack\npm-global`，npm cache 已改为 `D:\Pack\npm-cache`。
- `ANDROID_USER_HOME` / `ANDROID_AVD_HOME` 已指向 D 盘。
- 通过 UAC 管理员脚本删除了旧 JDK、移除了 Oracle javapath 的 Machine PATH，并删除该 shim。

### 11.4 产物

- APK 版本：`com.tempo.planner`，versionCode 5，versionName 1.3.0，v1+v2 签名有效。
- Windows asar 包含最新 dist-native、Electron IPC（http/zoom）。
- GitHub v1.3.0 Release 5 个附件全部 `uploaded`，大小与 SHA 已核对。

### 11.5 未验证/不能声称

- **没有**真实坚果云账号的端到端测试；只用 mock WebDAV。
- **没有**真实 AI 服务/真实 API Key 测试；只用 mock。
- **没有**真实 Android 手机测试；只构建/签名/静态检查。
- **没有**在本自动化环境真正启动 Windows GUI；只打包/asar/浏览器渲染测试。
- **没有** Supabase 端到端回归。
- Windows NSIS 未做商业签名。

---

## 12. 已知问题、风险与 TODO

### 高优先级

1. **凭据安全**：WebDAV 密码和 AI Key 在 `localStorage` 明文；如果产品化，使用 Android Keystore/Windows DPAPI/系统钥匙串或至少加密。同步文件本身也未加密。
2. **没有同步操作预览/日志**：Obsidian 式“同步前审阅删除”“查看进度/停止”没有实现。当前只有方向警告和“清除/恢复”确认。单 JSON 场景可后续加“差异预览 + 待上传/待下载数量”。
3. **Supabase 回归缺失**：保留代码路径，但没有在 1.3.0 重新测试；改动 SyncContext 时注意不要破坏 Supabase。
4. **Windows 未签名**：SmartScreen；可考虑代码签名证书。
5. **无自动更新**：Windows/Android 都要手动分发。
6. **Token 泄露**：之前对话中提供的 GitHub PAT 已暴露；必须撤销/轮换。

### 中优先级

7. **WebDAV 单文件模型的限制**：没有 Obsidian 的 5 种文件级策略、路径过滤、大文件跳过、逐文件合并。不要为了“对齐 Obsidian”强行实现无意义的文件级 UI。
8. **`last_synced_at` 全局**：切换 WebDAV 路径/账号时 pending 状态可能不准；`webdav_last_remote_tag` 已按配置区分。可改成按配置分 key。
9. **HEAD 兼容性**：部分 WebDAV 服务不支持 HEAD/不返回 ETag，会自动退化为完整同步；仍然受间隔限制。
10. **清理后的 badge**：清除/恢复后 `notifyDataChanged` 会重新标 dirty，可能短暂显示“待同步”；下一次同步清除。
11. **AI today/week 排除未安排任务**：见 7.3；可改为包含无日期任务，或 UI 明确提示“全部任务”。
12. **Android 无字号设置**：Windows 有全窗缩放；Android 只有系统字体/WebView 缩放。用户之前只要求 Win。
13. **演示数据会被同步**：首次开启同步前需要清空；UI 已有提示。可改为“样本数据不参与同步”的标记。
14. **真实设备首次安装**：未知来源权限、Android 15 页面、智能键盘行为仍需真机确认。
15. **Windows 安装器的 Uninstaller 锁**：如果用户旧实例未关闭，仍可能重现；便携版是兜底。

### 低优先级/设计

16. `ALLOWED_HTTP_METHODS` 仍列出 MKCOL/PROPFIND，虽然同步不用；保留是无害的，但可清理。
17. AI 操作是顺序逐条 apply；大量操作可能多次触发 `notifyDataChanged`，但 WebDAV 只 mark dirty，不会风暴。
18. `README.md` 里“PWA”仍是开发构建，不是交付目标。
19. 示例数据的标题/任务内容按当前日期生成；不同日期首次运行内容会变化，这是预期的。
20. WebDAV 路径如果含子目录，必须手动存在；不要恢复 MKCOL。
21. Windows 单文件 portable 目标构建可能卡住；发布用 NSIS + 自建 ZIP。
22. 若用户粘贴同步文件内容到聊天，可能暴露任务数据；提醒注意隐私。
23. Python 控制台脚本已重建；如果某个第三方包仍写死旧 C 路径，用 `python -m pip install --force-reinstall <包>` 重建，避免直接手改 `.exe`。
24. 工具链路径变更后，已经运行的 DSH/终端/IDE 不会自动继承新环境；需要重启。项目构建命令在文档中显式设置 `JAVA_HOME`/`ANDROID_HOME`/`GRADLE_USER_HOME`。
25. Java 管理员清理已完成：旧 JDK、Oracle javapath 和其空父目录均已移除；系统 `py.exe` 启动器仍保留，以便 `py` 命令按 HKCU 注册表找到 D 盘 Python。

---

## 13. 下一任 AI 的建议顺序

1. 先读本文和 `README.md`，确认目标是 Android/Windows。
2. 跑 `npm install`、`npm run build` 检查现状。
3. 如需改同步：先读 `src/lib/webdav.ts` 的 config/dirty/tag/wipe/overwrite 和 `SyncContext` 的调度，再改；不要恢复“编辑即同步”。
4. 如需改 UI：先看 `src/styles/global.css` 的变量和移动端 media query。
5. 改版本后按第 10 节重建并核对产物。
6. 发布前：
   - `git diff --cached` 检查没有 `.jks`/`keystore.properties`/`.env`/token；
   - APK 签名验证；
   - Windows asar 检查；
   - SHA256；
   - 更新 GitHub Release。
7. 不要复用已泄露的 GitHub PAT；让用户提供新 token，并只用于一次发布。
8. 如果用户继续提“Obsidian 同步”，先解释单 JSON 的限制；可实现同步日志/差异预览，但不要声称支持文件级同步策略。

---

## 14. 快速命令清单

```powershell
# 开发
npm install
npm run dev

# 类型检查 + Web
npm run build

# 原生资源
npm run build:native

# Android（工具链已迁移到 D:\Pack）
$env:JAVA_HOME='D:\Pack\Java\jdk-21'
$env:ANDROID_HOME='D:\Pack\Android\Sdk'
$env:ANDROID_SDK_ROOT=$env:ANDROID_HOME
$env:GRADLE_USER_HOME='D:\Pack\Gradle'
npx cap sync android
# 用缓存 Gradle 8.9 离线构建（已在 D 盘验证）
& "D:\Pack\Gradle\wrapper\dists\gradle-8.9-bin\90cnw93cvbtalezasaz0blq0a\gradle-8.9\bin\gradle.bat" `
  :app:assembleRelease --no-daemon --console=plain --offline --max-workers=1

# Windows
npx electron-builder --win nsis --x64 --config electron-builder.yml

# Android 验证
& "D:\Pack\Android\Sdk\build-tools\35.0.0\apksigner.bat" verify release\android\Tempo-Android-1.3.0.apk
& "D:\Pack\Android\Sdk\build-tools\35.0.0\aapt.exe" dump badging release\android\Tempo-Android-1.3.0.apk
```

### 关键文件

| 路径 | 用途 |
|---|---|
| `src/lib/webdav.ts` | WebDAV 配置、快照、HEAD/ETag、合并、wipe、修复 |
| `src/context/SyncContext.tsx` | 自动/手动调度、dirty、状态、Supabase 分支 |
| `src/components/WebDavSettings.tsx` | WebDAV 表单、方向、间隔、测试/修复/断开 |
| `src/views/Settings.tsx` | 清除/恢复、AI/外观/账户、同步卡片 |
| `src/lib/ai.ts` | AI 配置、prompt、parse、HTTP |
| `src/data/ai.ts` | AI 操作验证/应用 |
| `src/data/db.ts` / `seed.ts` / `models.ts` | Dexie / 示例 / CRUD / 软删除 |
| `src/lib/http.ts` / `platform.ts` | 三端 HTTP 桥 |
| `desktop/main.cjs` / `preload.cjs` | Electron 协议、IPC、缩放 |
| `android/app/build.gradle` | Android 版本与签名 |
| `release/` | 本地二进制（gitignore） |
| `native-signing/`、`android/keystore.properties` | 签名秘密（gitignore，严禁提交） |

---

## 15. 给用户的已知使用说明（不要重复问）

- 坚果云必须使用**应用密码**，不是登录密码。
- 默认文件路径 `tempo-sync.json`；旧数据可能在 `Tempo/tempo-sync.json`，目录必须存在。
- 自动同步默认 15 分钟；需要马上同步点设置页“立即同步”。
- 编辑后看到“待同步”是正常的，不会立刻上传。
- 删除示例/清空数据要使用设置页的清除/恢复，不要手动编辑 JSON。
- 0 字节同步文件会自动恢复；非空损坏点“重建远端文件”。
- Windows 安装器被占用时用便携 ZIP。
- Inbox 是“未归项目”，不是“没有日期”。
- AI 今天的上下文不含未安排任务；要处理全部请选“全部任务”。
