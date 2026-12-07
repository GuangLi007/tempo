# Tempo UI 大修交接（进行中）

最后更新：2026-12-07  
项目路径：`D:\My_Project\Tempo`  
分支：`main`  
当前状态：**P0 已完成，P1–P5 进行中；所有改动未提交**  
类型检查：`npx tsc -b --pretty false` 已通过（2026-12-07）  
开发服务：`http://localhost:5173`（`npm run dev` 后台运行中）

> 这份文档只交接 UI 大修。项目架构、WebDAV 协议、构建发布方式仍以根目录 `HANDOFF.md` 为准。
>
> 先读本文的「当前问题」和「半成品」两节，再动代码。

---

## 1. 用户最新反馈（原话摘要）

用户明确否定了“只换 token、字号”的视觉刷新，要求真正的大修。最新原话中的要点：

1. **今日计划要完整显示**，不需要再点“还有 N 项”；可以整页滚动，或面板内部滑动。
2. **风格要极简主义**；“晚上好”“概览”“完成百分比”可以按场景取舍。
3. **右上角太臃肿**，手机上尤其难收；AI、搜索、设置、新建可以全部舍弃。
4. **未分类任务不应叫“收件箱”**，应叫“未归类”；并且收件箱和今天、即将到来放在一起逻辑不通，**至少要放到“项目”里单独列一项**。
5. **手机点右侧“更多”，菜单却从左侧滑出，很反人类**。
6. **手机概览页的“接下来”和“项目”没有占满屏幕宽度**。
7. **手机、平板、电脑可以采用不同风格**。
8. 用户会用 USB 连接 Android 手机，需要能实际安装验证。

---

## 2. 当前问题清单

### 已解决（P0）

| 问题 | 处理 |
|---|---|
| 今日计划被截断 | `Dashboard.tsx` 移除 `slice(0, 6)` 与“还有 N 项”，渲染当天全部任务 |
| “未归类”和主导航混在一起 | 主导航移除“收件箱”；`/inbox` 移到侧栏「项目列表」分组，命名“未归类” |
| 手机“更多”从左侧弹出 | `<=1024px` 侧栏改为 `right: 0; translateX(102%)`，从右侧滑出 |
| 手机概览右栏不占满 | `<=800px` 概览改单列，`dashboard-side-col` 纵向全宽 |
| 手机顶栏操作过多 | `<=800px` 隐藏整个 `.header-actions`；平板只保留同步/搜索/新建 |
| 手机统计条 4 格拥挤 | `<=800px` 改为 3 张独立卡片，隐藏“完成率” |
| 手机日历一屏塞 7 列 | 手机无 `view` 参数时默认日视图；日视图取消 690px 最小宽度 |
| 日历事件标题被截断 | `.time-event` 改为纵向：标题在上、时间在下 |

### 仍待处理（按优先级）

| 优先级 | 问题 | 位置 / 说明 |
|---|---|---|
| P1 | **真实数据未验证** | 当前截图都是空数据（0 任务）。需要用户提供同步数据或自己造几条任务，验证长标题、多任务、逾期、完成态 |
| P1 | **Android 实机未安装** | 用户会用 USB 连接手机；需要 `npm run build:native` 后 `adb install` 验证 WebView 安全区、返回键、字体渲染 |
| P1 | 手机端“今日进度”卡仍占一整块 | `Today.tsx`；可压缩成一行“3/8 完成 + 细进度条” |
| P2 | 设置页“本地模式”标签在窄屏被压成竖排 | 已加 `white-space: nowrap`；`sync-header-badges` 在手机换行 |
| P2 | 手机顶栏小标题与页面大标题重复 | 顶栏显示“今天”，页面又是 36px“今天。”；可接受，也可在手机隐藏顶栏 crumb |
| P2 | 设置页 WebDAV/AI 正文仍偏小 | `global.css` 设置区仍有 9.5–11px；需要统一到 ≥11.5px |
| P2 | AI 弹窗仍有 8–11px | `.ai-panel-title`、`.ai-field-label`、`.ai-plan-*` 等 |
| P2 | 完成率重复 | 桌面同时有进度环、统计条、今日进度卡三处百分比 |
| P3 | 周/月视图手机仍横向滚动 690px | 已默认日视图；用户切到周/月时仍是横向滚动，可接受但需实机确认 |
| P3 | 日历事件可读性未用真实事件验证 | 容器查询阈值：高度 `<47px` 或宽度 `<88px` 隐藏时间；高度 `>=88px` 标题最多 3 行 |
| P4 | 浅色主题未逐页验证 | 新增 `--grid-line`、`--surface-tint`、`--track` 等 token 已覆盖，但日历网格、导航 active、进度条仍需检查 |
| P4 | 焦点态与对比度未审计 | 需要键盘 `:focus-visible` 与 WCAG 对比度抽查 |
| P5 | QuickAdd / TaskPanel 手机布局未验证 | 底部弹层、全屏新建、任务面板滚动与关闭 |

---

## 3. 已确定的设计方向

- **保留紫色 + 黑色**：主色仍是 `#8b8cf0`，不改成 Linear 的酸橙色。
- **近黑画布 + 精确表面阶差**：画布 `#08090c` → 卡片 `#0f1116` → 浮层 `#14161d`。
- **紫色是信号，不是装饰**：只用于当前选中、主行动、进度；其余靠明度和字重。
- **极简**：一屏一个主行动；去掉重复信息；不堆装饰性渐变。
- **分端**：
  - 手机 `<= 800px`：单列、底部 5 项导航、右侧抽屉、隐藏顶栏操作、概览 3 张统计卡。
  - 平板 `801–1024px`：无侧栏、无底部导航，顶栏保留同步/搜索/新建，概览双列，统计条 4 列，AI/头像隐藏。
  - 桌面 `> 1024px`：完整侧栏 + 顶栏操作。
- **字号下限**：手机正文 ≥12px，标签 ≥10px，桌面正文 13px；不再使用 8.5px 作为正文。
- **触控**：手机可点区域目标 ≥44px（底部 tab 52px，任务行 60px）。

---

## 4. 本轮已经改了什么（未提交）

`git status` 当前有 11 个修改文件 + 1 个新文档 + 1 个临时预览文件：

```text
M HANDOFF.md
M src/components/Header.tsx
M src/components/ProjectDialog.tsx
M src/components/Sidebar.tsx
M src/components/TaskPanel.tsx
M src/lib/constants.ts
M src/styles/global.css
M src/views/Calendar.tsx
M src/views/Dashboard.tsx
M src/views/Inbox.tsx
M src/views/Projects.tsx
M src/calendar/TimeGrid.tsx
?? HANDOFF-UI.md
?? public/__device-preview.html   ← 临时文件，提交前删除
```

### 4.1 信息架构

- `Sidebar.tsx`
  - 主导航：概览 / 今天 / 即将到来 / 日历 / 项目 / 已完成（6 项）。
  - 「项目列表」分组内新增“未归类”（`/inbox`），带 Inbox 图标与未完成数量。
  - “未归类”与真实项目之间加分隔线。
- `Header.tsx`
  - `/inbox` 标题改为“未归类”。
  - 顶栏操作加类名便于分端隐藏：`header-sync`、`header-ai`、`header-search`、`header-avatar`、`header-new`。
  - 首页追加 `header-home` 类。
- `Inbox.tsx`：标题/eyebrow/空状态文案改为“未归类”。
- `Projects.tsx`：顶部新增“未归类”行，显示数量，点击进入 `/inbox`。
- `ProjectDialog.tsx`、`TaskPanel.tsx`、`lib/constants.ts`：剩余“收件箱”文案统一改为“未归类”。

### 4.2 功能

- `Dashboard.tsx`：今日计划显示当天全部任务，删除“还有 N 项安排”。
- `Calendar.tsx`：无 `view` 参数时，`<=800px` 默认 `day`，桌面默认 `week`；日视图不显示“左右滑动”提示。
- `TimeGrid.tsx`：单日视图加 `timegrid-single` 类，用于取消移动端 690px 最小宽度。

### 4.3 样式

`src/styles/global.css` 末尾新增「UI overhaul — mobile & tablet overrides」覆盖块：

- `<=1024px`
  - 侧栏从右侧滑出，宽度 `min(86vw, 300px)`，左侧描边 + 左向阴影。
  - 隐藏 `.header-ai`、`.header-avatar`。
  - 统计条 4 列（平板）。
- `<=800px`
  - 顶栏 56px，隐藏 `.header-actions`；首页隐藏重复“概览”面包屑。
  - 页面 padding `22px 16px 104px`（给底部 tab 留空间）。
  - 概览：隐藏进度环/“添加任务”；`dashboard-side-col` 单列全宽。
  - 统计条 3 张独立卡片，隐藏第 3 格“完成率”。
  - 今日计划面板隐藏“查看全部”；空状态压缩到 200px。
  - 任务行 60px，标题 13.5px，元信息 11.5px。
  - 底部 tab 高度 `62px + safe-area`，字号 10px。
  - 日历日视图取消 690px 最小宽度；周/月仍可横向滑动。
- `<=480px`
  - 统计卡隐藏图标，数值 16px，问候语 28px。
- 项目空状态手机压缩到 260px。

此外本轮更早还做过一次全局 token/字体/间距/卡片/按钮/导航/日历/设置样式刷新（约 900 行 diff），同样未提交。

---

## 5. 半成品与已知风险（重要）

> 这一节是给下一位接手者的“地雷图”。

1. **所有截图都是空数据。**
   - 概览、今天、项目、日历的验证都基于 0 任务。
   - 长标题、任务行高、日历事件、逾期红色、完成态透明度都还没有真实数据验证。

2. **Android 实机还没跑。**
   - 底部 tab 的 `env(safe-area-inset-bottom)`、WebView 字体、状态栏、返回键都未验证。
   - 抽屉打开时按 Android 返回键目前不会关闭（只支持 Esc / 点遮罩 / 点导航项）。

3. **平板（801–1024px）没有底部导航。**
   - 只能点左上角菜单开右侧抽屉。这是当前有意为之，但需要实机确认可发现性。

4. **手机顶栏与页面大标题重复。**
   - 顶栏显示“今天”，页面又是大号“今天。”。没有删，是因为滚动后顶栏仍能指示位置。

5. **周/月视图在手机上仍横向滚动。**
   - 已默认日视图；用户主动切到周/月后仍是 690px 最小宽度、横向滚动。
   - 如果要做 3 天视图，需要改 `Calendar.tsx` 的 `days` 计算与 `view` 类型。

6. **设置页与 AI 弹窗字号未收口。**
   - 设置页 WebDAV/AI 说明仍偏小；AI 弹窗仍有 8–11px。

7. **浅色主题未逐页验证。**
   - 新增 token 已覆盖大部分，但日历事件颜色、图表、AI 面板仍需检查。

8. **不要破坏的交互状态：**
   - `.calendar-dragging`
   - `body.modal-open`
   - `.sidebar.mobile-open`
   - `TaskPanel` 的滚动与关闭
   - QuickAdd 的移动端全屏布局
   - 图表/进度环的 `--progress` 变量

---

## 6. 下一步执行顺序

### P1：真实数据 + 实机

1. 让用户提供一组同步数据，或在本地造 8–12 条任务，覆盖：
   - 长标题、无时间、跨天、逾期、已完成
   - 同一天 6 条以上（验证概览不再截断）
   - 日历同一天 3 个重叠事件（验证冲突与窄列）
2. `npm run build:native`，USB `adb install`，在真机上检查：
   - 底部 tab 安全区、字号、点击热区
   - 右侧抽屉方向、遮罩、返回键
   - 概览首屏与滚动到底部的“接下来/项目”全宽
3. 今天页：把“今日进度”压缩成一行，减少与概览重复。

### P2：设置与 AI 字号

- 设置页正文统一 ≥11.5px，输入框 38–40px。
- AI 弹窗标题 16px，正文 11–13px，按钮 34px。
- 设置页左栏增加滚动选中态（IntersectionObserver 或锚点高亮）。

### P3：日历

- 用真实事件验证容器查询：窄列隐藏时间、标题最多 3 行。
- 事件背景 18–22%，左侧 3px 色条，圆角 7。
- 冲突事件琥珀色左边条 + 图标。
- 视需要增加“3 天视图”作为手机与日/周之间的折中。

### P4：项目与浅色主题

- 项目卡片描述 2 行，操作按钮 hover 才出现；手机常驻。
- 浅色主题逐页截图：日历网格、任务 hover、导航 active、进度条。

### P5：无障碍与收尾

- `:focus-visible` 不被裁切；对比度抽查。
- 删除 `public/__device-preview.html`。
- 按批次提交，见第 11 节。

---

## 7. 验收标准

### 手机（390 × 844）

- 顶栏只剩菜单按钮；首页不显示重复的“概览”。
- 点底部“更多”或左上菜单，抽屉从**右侧**滑出；点遮罩/导航项可关闭。
- 概览“接下来”和“项目”上下排列且宽度 100%，无横向溢出。
- 今日计划全部可见，页面可滚动，没有被“还有 N 项”截断。
- 统计条是 3 张独立卡片，不显示“完成率”。
- 任务标题 ≥13px，元信息 ≥11px，触控 ≥44px。
- 日历默认日视图，不出现 690px 横向滚动。
- 底部 tab 不遮挡内容。

### 平板（820 × 1180）

- 无左侧常驻侧栏；顶栏保留同步 + 搜索 + 新建。
- 概览双列可读；“接下来/项目”不挤压。
- 统计条 4 列一行。
- 设置、项目、日历无布局溢出。

### 桌面（1440 × 900）

- 保持完整侧栏 + 顶栏；信息密度不下降。
- 概览、今天、日历、项目、设置五页截图无回归。
- `npm run build` 通过。

---

## 8. 约束（不可违反）

1. 只交付 **Android 与 Windows**；Web/PWA 构建存在但不要作为交付目标。
2. 不要提交签名私钥、口令文件、`.env`、API Key 或 GitHub Token。
3. 不要改 WebDAV 同步协议与调度逻辑（单 JSON、墓碑 + LWW + ETag + 脏标记）。
4. 主题保持紫色 + 黑色；主紫 `#8b8cf0`。
5. 不改数据库 schema，不破坏现有数据。
6. 不破坏拖拽、弹窗、任务面板等交互状态。

---

## 9. 运行与验证

```powershell
cd D:\My_Project\Tempo
npm run dev        # http://localhost:5173
npm run build      # tsc -b && vite build
npm run build:native
```

截图验证：

- 浏览器工具截图要求 tab 可见；先 `tabs.focus`，再 `screenshot`。
- 移动端宽度没有内置设备模拟，用临时预览页 `public/__device-preview.html`：
  - `?w=390&h=844` 手机首屏
  - `?w=390&h=1700` 手机长页
  - `?w=390&h=844&drawer=1` 手机抽屉打开
  - `?w=390&h=1400&path=/today` 今天页
  - `?w=820&h=1180` 平板
- headless Chrome 示例：

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" `
  --headless=new --disable-gpu --hide-scrollbars `
  --user-data-dir="$env:TEMP\opencode\chrome-tempo" `
  --force-device-scale-factor=2 --window-size=390,844 `
  --virtual-time-budget=9000 `
  --screenshot="$env:TEMP\opencode\tempo-mobile.png" `
  "http://localhost:5173/__device-preview.html?w=390&h=844"
```

- 截图验证完后删除 `public/__device-preview.html`。

---

## 10. 相关文件

| 文件 | 作用 |
|---|---|
| `src/styles/global.css` | 全部设计 token 与页面样式；末尾是移动端/平板覆盖块 |
| `src/components/AppShell.tsx` | 壳层、底部 tab、抽屉开关 |
| `src/components/Sidebar.tsx` | 主导航、项目列表、未归类入口、AI/同步卡 |
| `src/components/Header.tsx` | 顶栏、面包屑、操作按钮 |
| `src/views/Dashboard.tsx` | 概览、今日计划、接下来、项目、统计条 |
| `src/views/Today.tsx` | 今天页、分组、进度卡 |
| `src/views/Projects.tsx` | 项目卡片、未归类行 |
| `src/views/Inbox.tsx` | 未归类页 |
| `src/views/Calendar.tsx` | 日历视图切换、手机默认日视图 |
| `src/calendar/TimeGrid.tsx` | 时间网格事件渲染、单日视图类 |
| `src/calendar/MonthView.tsx` | 月视图 |
| `src/views/Settings.tsx` | 设置页与 WebDAV/AI 配置 |
| `HANDOFF.md` | 项目架构、构建、发布、同步协议 |

---

## 11. 建议提交策略

当前改动不要一次性提交。建议：

1. `refactor(ui): move inbox to uncategorized under projects`
2. `fix(ui): show all today tasks on dashboard`
3. `style(ui): refresh design tokens and core surfaces`
4. `feat(ui): responsive mobile shell`（右侧抽屉、顶栏、底部导航、统计卡）
5. `feat(ui): default calendar to day view on mobile`
6. `style(ui): settings and AI typography`（待做）

每批完成后跑 `npm run build`，截图对比后再继续。
