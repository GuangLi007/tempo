# Tempo — 个人任务与时间管理

一个 Local-first 的个人任务与时间管理应用，交付 **Android APK** 与 **Windows 桌面客户端**。界面参考 Linear 的克制与层级，默认使用深色主题，同时提供浅色与跟随系统模式。

支持运行时启用 **坚果云 / WebDAV 跨设备同步**，以及可选的 **AI 计划助手**；无需重新打包即可填入自己的 WebDAV 和 AI 凭证。

## 交接文档

后续开发或切换到其他 AI 时，请先阅读 **[HANDOFF.md](HANDOFF.md)**。该文档记录当前同步协议、已知问题、构建环境、发布流程和测试证据。

## 安装包

构建物位于 `release/`：

| 平台 | 文件 | 说明 |
|---|---|---|
| Android | `release/android/Tempo-Android-1.3.0.apk` | 已签名正式 release APK，可直接侧载安装；本地 Android 验证版本为 1.3.6 |
| Windows | `release/windows/Tempo-Setup-1.3.0.exe` | NSIS 安装包，安装后从开始菜单/桌面启动 |
| Windows | `release/windows/Tempo-Windows-Portable-1.3.0.zip` | 免安装便携版，解压后运行 `Tempo.exe` |

Android 安装：把 APK 传到手机，在文件管理器中点击安装；首次安装需允许「安装未知应用」。

Windows 安装包未做商业代码签名，SmartScreen 可能提示「未知发布者」，选择「更多信息 → 仍要运行」即可。

## 功能

- **任务管理**：创建、编辑、软删除、完成 / 恢复、优先级、项目、独立存储的计划时间与截止时间。
- **时间视图**：手机日历提供列表、时间轴（日 / 3 天 / 周）与总览；多日时间轴可横向浏览，双指缩放密度（24–180px/小时）。桌面提供周 / 月视图，支持拖动改期、调整时长与时间冲突提示。
- **Dashboard**：今日安排、完成率、逾期、本周节奏、即将到来与项目进度。
- **筛选与搜索**：状态、优先级、日期筛选；`⌘ K` 搜索任务、描述或项目。
- **坚果云 / WebDAV 同步**：在 App 内填写 WebDAV 地址、账号和应用密码即可同步；自动推送/拉取、ETag 防覆盖、按任务 LWW 合并、失败重试。
- **Supabase 同步（可选构建）**：邮箱登录、RLS 数据隔离、记录级同步，保留给需要账号体系或服务端能力的场景。
- **AI 计划助手**：读取当前计划范围，用兼容 OpenAI 的模型生成任务改动，先预览再应用；也支持复制提示词给外部 AI，再把 JSON 结果粘贴回来。
- **本地优先**：所有修改立即写入 IndexedDB；离线可用，刷新、重启不丢数据。
- **数据自主**：JSON 导出 / 导入、清除数据、恢复示例数据。
- **响应式**：桌面侧栏、移动端抽屉与底部导航；移动端任务详情和快速新建均为全屏面板。
- **Windows 界面缩放**：设置 → 外观 → Windows 界面大小，提供 90% / 100% / 110% / 120%，立即生效并记住。
- **移动端输入体验**：坚果云密码和 AI API Key 使用可粘贴的普通输入框（仅视觉遮罩），不再触发系统安全键盘；移动端输入框固定在创建面板顶部。
- **同步数据生命周期修复**：清除数据/恢复示例会先把远端所有已知记录标记为删除并上传墓碑；断开同步后清空不会重新播种示例；0 字节同步文件自动恢复，损坏的 JSON 可用“重建远端文件”恢复。
- **智能 WebDAV 同步**：默认每 15 分钟检查一次，可设为仅手动或 5/15/30/60 分钟；编辑后不立即上传；空闲时只发 HEAD 对比 ETag，无变化不下发文件；支持双向合并、仅发送、仅接收三种单文件策略；同步徽标显示待同步数量。

## 界面预览

![概览](screenshots/01-dashboard.png)

![周视图](screenshots/02-calendar-week.png)

![日视图与日议程](screenshots/03-calendar-day.png)

![WebDAV 同步](screenshots/10-settings-sync.png)

![AI 方案预览](screenshots/12-ai-preview.png)

![移动端](screenshots/06-mobile-dashboard.png)

更多截图（任务详情、浅色主题、AI 移动端）位于 [`screenshots/`](screenshots/)。

## 快速开始

```bash
npm install
npm run dev
```

生产构建：

```bash
npm run build
npm run preview
```

### Android / Windows 原生构建

原生包使用独立的 `dist-native`：资源路径为相对路径，路由切换为 `HashRouter`，并禁用 WebView 内的 Service Worker，避免 APK/EXE 更新后读到旧缓存。

```bash
# Android：同步 Web 资源并构建已签名的 release APK
npm run android:apk

# Windows：构建 Web 资源并打包 NSIS 安装程序
npm run desktop:build
```

Android 原生构建需要 **JDK 21**（Capacitor 7 使用 Java 21 编译）与 Android SDK 35；本机工具链已迁移到 `D:\Pack`，SDK 路径在 `android/local.properties`，JDK 路径由 `android/gradle.properties` 固定为 `D:/Pack/Java/jdk-21`。Windows 构建使用 Electron 38 x64。

Android 工程位于 `android/`，Windows/Electron 入口位于 `desktop/`。签名文件位于 `native-signing/tempo-release.jks`，口令在 `android/keystore.properties`；后续升级必须使用同一签名文件，请妥善保管，且不要上传到公开仓库。

Android APK 输出：

```text
android/app/build/outputs/apk/release/app-release.apk
```

Windows 输出：

```text
release/windows/Tempo-Setup-1.3.0.exe
release/windows/win-unpacked/Tempo.exe
```

Windows 端使用 Electron 内建的 `tempo://` 安全协议加载打包后的静态资源，不依赖本地 HTTP 服务；用户数据（IndexedDB）保存在 `%APPDATA%/Tempo` 中。Android 端使用 Capacitor WebView，数据保存在应用私有存储中。

首次打开会载入一组示例数据。可在 **设置 → 数据 → 清除所有数据** 换成自己的工作区。**首次开启 WebDAV 同步前，建议先清除示例数据，避免示例任务被合并到云端。**

## 坚果云 / WebDAV 同步

无需搭建服务器，也不需要在构建时写入凭证。打开 **设置 → 同步 → 坚果云 / WebDAV**：

1. 在坚果云网页版进入 **账户信息 → 安全选项 → 添加应用密码**。
2. 填写：
   - WebDAV 地址：`https://dav.jianguoyun.com/dav/`（默认已填）
   - 账号邮箱
   - **应用密码**（不是坚果云登录密码）
   - 同步文件路径：`tempo-sync.json`（默认写在 WebDAV 根目录）
3. 点击「测试连接」，成功后「保存并启用同步」。
4. 在第二台设备填写同样的地址、账号、应用密码和文件路径。
5. 两端登录的是同一份 WebDAV 文件即可同步。

如果你希望把文件放进子目录（例如 `Tempo/tempo-sync.json`），请先在坚果云中创建该目录；同步客户端不会再用 MKCOL 自动建目录，以避免 Android WebView 的 HTTP 方法限制。设置里有「改用根目录文件」按钮。

同步策略：

- 默认每 15 分钟检查一次，可设为仅手动或 5 / 15 / 30 / 60 分钟。
- 本地编辑不会立即触发上传；同步徽标会显示“待同步”。
- 自动检查只发 `HEAD` 比较 ETag；两端都没变化时不会下载或上传文件。
- 同步方向可选：双向合并、仅发送（本机覆盖云端）、仅接收（云端覆盖本机）。
- 设置页同步卡片提供“立即同步”。

同步原理：

- 定时检查到本地或远端有变化后才执行合并；窗口重新获得焦点或联网恢复不会强制立即同步。
- 同步文件包含任务和项目，包括软删除墓碑。
- 拉取后按每条记录的 `updated_at` 做 LWW（最后修改优先）合并，再上传合并后的快照。
- 上传使用 WebDAV 的 `ETag` / `If-Match` 条件写入；远端被另一台设备改过会收到 412，客户端会重新拉取合并后重试，避免盲目覆盖。
- 同步失败时本地数据保持不变，界面显示同步错误；下次定时同步或手动同步时重试。
- 凭据只保存在本机 localStorage，不会写入同步文件。
- 同步文件是**普通 JSON**（未加密）；请不要在任务描述里保存密码、密钥等敏感信息。
- 冲突粒度是“每条任务/项目”，不是整套文件覆盖。两台设备同时修改不同任务时，改动都会保留。

> 当前同步文件只保存任务与项目，不包含 AI API Key 和 WebDAV 凭据。

## AI 计划助手

新建面板支持设置截止日期和可选时刻，也可进入「AI 帮我安排」。只选日期时，截止时间为设备本地当天结束。AI 可以在预览中设置或修改截止时间；指定次数或范围的重复安排可拆成独立任务。原生提醒和长期重复规则的实现进度见 `TODO.md`。

日历中 DDL 按独立的交付点显示：列表在截止日展示醒目截止标签；月历优先显示截止旗标；日／周时间轴保留执行任务块，并在具体截止时刻显示独立标记。首页今日计划对当天 DDL 置顶强调并显示逾期状态。一个任务可同时包含执行时段和截止时间。

入口：顶部「AI 整理」按钮，或侧栏「AI 计划助手」。

支持两种模式：

### 1. 内置 AI

在 **设置 → AI 助手** 填写兼容 OpenAI 的接口：

- Base URL：例如 `https://api.deepseek.com/v1`，或任意兼容 `/chat/completions` 的服务
- 模型：例如 `deepseek-chat`
- API Key：仅保存在本机

在 AI 助手中选择范围（今天 / 未来 7 天 / 全部任务），输入需求并生成方案。App 会先展示操作预览（新建、改时间、改优先级、完成、删除），确认后才写入。API Key 不会上传到 WebDAV。

Android 和 Electron 分别通过原生 HTTP 桥接请求 AI 服务，不依赖浏览器 CORS。

### 2. 外部 AI / 复制粘贴

不配置 API Key 也可以使用：

1. 在「复制给外部 AI」中写需求，点击复制完整提示词。
2. 粘贴到 ChatGPT、Claude 或其他 AI。
3. 把 AI 返回的 JSON 粘贴回 App，点击「解析并预览」。
4. 确认后应用修改。

AI 需要返回以下结构：

```json
{
  "summary": "一句话说明",
  "operations": [
    {
      "type": "create",
      "title": "新任务",
      "priority": "high",
      "start_at": "2026-12-02T09:00:00+08:00",
      "end_at": "2026-12-02T10:30:00+08:00",
      "due_at": null,
      "project_id": null
    },
    {
      "type": "update",
      "id": "已有任务 ID",
      "start_at": "2026-12-02T14:00:00+08:00"
    },
    { "type": "complete", "id": "已有任务 ID" },
    { "type": "delete", "id": "已有任务 ID" }
  ]
}
```

操作会先进入预览，不会直接修改任务。AI 只能使用上下文中提供的任务和项目 ID；未知 ID 会在预览中显示错误并阻止应用。

## Supabase 同步（可选）

如果需要邮箱认证、RLS 与数据库级同步：

1. 创建 Supabase 项目。
2. 在 SQL Editor 中运行 [`supabase/migrations/001_initial.sql`](supabase/migrations/001_initial.sql)。
3. 开启 Email 登录方式。
4. 复制 `.env.example` 为 `.env`：

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

5. 重新构建 Android / Windows 客户端。

只使用公开的 anon key，不包含 service role key。所有表启用 RLS，用户只能读写 `user_id = auth.uid()` 的行。若配置了 WebDAV，则 WebDAV 作为当前同步通道优先；关闭 WebDAV 后回到 Supabase 或本地模式。

## 数据与冲突规则

任务字段：`id / title / description / status / priority / project_id / start_at / end_at / due_at / completed_at / created_at / updated_at / deleted_at`。

`start_at`、`end_at` 与 `due_at` 是三个独立字段——计划时间和截止时间不会互相覆盖。

- 任务和项目都使用软删除（`deleted_at`），墓碑参与同步，避免另一端“复活”已删除的数据。
- WebDAV 与 Supabase 都按记录 `updated_at` 做 Last-Write-Wins。
- WebDAV 同步失败不进行高频自动重试；按设定间隔或手动同步重试。Supabase 仍保留原有的近实时重试逻辑。
- 所有本地修改优先落盘，同步过程不会清空本地未同步数据。

## 技术栈

- React 19 + TypeScript + Vite
- Dexie / IndexedDB (`dexie-react-hooks` 响应式查询)
- date-fns
- Capacitor 7（Android；WebDAV / AI 通过 CapacitorHttp 原生请求）
- Electron 38 + electron-builder（Windows；IPC 网络桥与自定义安全协议）
- Supabase Auth + Postgres（可选）
- 手写 CSS 设计系统，无 UI 框架

## 项目结构

```text
src/
  components/        应用外壳、AI 助手、WebDAV 配置、任务面板、搜索等
  context/           认证、规划器状态、同步状态
  data/              Dexie 数据库、任务/项目写操作、AI 操作执行
  lib/               日期、WebDAV、AI、跨平台 HTTP 桥、Supabase、导出导入
  calendar/          时间轴、月视图、手机列表、冲突与布局计算
  views/             Dashboard、Today、Inbox、Upcoming、Calendar、Projects、Completed、Settings、Auth
android/             Capacitor Android 工程（签名、图标、Splash）
desktop/             Electron 主进程、preload 与网络 IPC
assets/              Android 图标与 Splash 源文件
supabase/migrations/ 数据库结构与 RLS
public/              PWA 图标
```

## 验收对照

| 验收项 | 实现 |
|---|---|
| 创建、编辑、删除任务 | 快捷添加、任务详情面板、软删除 |
| 切换任务状态 | 详情状态切换、列表一键完成、已完成页恢复 |
| 开始 / 结束 / 截止时间 | 三个独立字段，日历与任务面板双向更新 |
| 日 / 周 / 月视图 | 时间轴日视图、带冲突检测的周视图、月视图快速创建 |
| 离线创建与修改 | IndexedDB 优先写入；原生包离线启动 |
| 联网自动同步 | 坚果云 WebDAV 可在设置中直接配置；也可构建 Supabase 版本 |
| 两台设备共享数据 | WebDAV 同步文件按任务合并；Supabase 使用同账号 + RLS |
| 同步失败不丢数据 | 本地保留 + 状态提示 + 下次定时/手动重试 + ETag 防覆盖 |
| 手机与电脑可用 | Android APK + Windows 安装包/便携版，响应式布局 |
| 刷新后数据仍在 | Dexie 持久化；原生 WebView 存储持久化 |
| AI 整理计划 | 内置 AI 生成预览后应用；外部 AI JSON 导入 |
| AI 不误写数据 | 所有操作必须经过预览确认；未知 ID 阻止应用 |

## 设计说明

- 概览用「当前安排」标记正在其计划时段内的未完成任务。左侧打开详情，右侧点击完成。逾期优先按截止时间判断，无截止时间时按计划结束时间判断。

- 深色为默认主题，主色为低饱和薰衣草紫；浅色主题使用暖灰背景。
- 字号、圆角、边框与间距集中在 `src/styles/global.css` 的 CSS 变量中。
- 日历的高度计算基于 15 分钟吸附与 56px/小时；任务拖动、跨日移动、时长调整与冲突高亮都有完整状态反馈。
- 手机日历有「列表 / 时间轴 / 总览」三种模式。时间轴提供单日、3 天和周范围以及双指缩放。多日视图横向浏览时日期与任务列一起移动，左侧保留小时刻度。Android 1.3.2 已实测周末可达，双指缩放和边缘翻页的回归进度见 `TODO.md`。手机概览显示无标点小号问候语，并用无文字的彩色环表示今日状态。
- 触摸拖动需要先长按 300ms，提前移动超过 10px 会让位给页面滚动；鼠标拖动 4px 即触发。
- 当前不包含多人协作、甘特图、任务依赖、番茄钟和第三方日历双向同步。

## 可用脚本

```bash
npm run dev          # 开发模式
npm run build        # 类型检查 + Web 生产构建
npm run build:native # 类型检查 + 原生资源构建
npm run android:apk  # 构建签名 Android APK
npm run desktop:build# 构建 Windows 安装包
npm run preview      # 预览 Web 构建
```
