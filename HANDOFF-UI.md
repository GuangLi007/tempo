# Tempo UI 大修交接

最后更新：2026-12-08  
项目路径：`D:\My_Project\Tempo`  
分支：`main`  
当前状态：**手机 PJV110 已安装 Tempo 1.3.6（versionCode 11）；工作区有未提交修改。** 1.3.2 已通过 ADB 正文横滑验证。1.3.4 的周柱状图按实际完成率填充，零完成时显示空底槽。1.3.6 新建页默认 AI 规划，并提供待办任务／截止事项切换；待办可填写开始和结束时间，截止事项有截止日期、可选时刻和执行时段。手机已查看新建默认页与截止模式；截止日期控件需点开系统日期选择器完成交互复验。双指与边缘翻页仍待实机复验。

DDL 显示层目前有本地未构建修改：`AgendaList` 截止标签、`TimeGrid` 截止标线／全天旗标、`MonthView` 截止优先项、Dashboard 今日截止提示。此批需构建后再实机审视觉；用户明确要求不由助手提交或推送 GitHub。
类型检查：`npm run android:apk` 已通过，包含原生资源类型检查。
开发服务：`http://localhost:5173`（`npm run dev`）

> 本文只交接 UI。项目架构、WebDAV 协议、构建发布仍以根目录 `HANDOFF.md` 为准。
> 先读第 3 节「当前行为」和第 6 节「已知问题」，再动代码。

---

## 1. 用户目标（一句话）

参考滴答清单 / OPPO 原生日历，把界面简化到只剩必要信息，并重做手机日历交互。只交付 Android 与 Windows，Web 不作为交付目标。

硬约束：

1. 主题保持紫色 + 黑色，主紫 `#8b8cf0`。
2. 不提交签名私钥、口令文件、`.env`、API Key、GitHub Token。
3. 不改 WebDAV 同步协议与调度逻辑。
4. 扁平化：去掉立体感、内阴影、渐变、发光；保留 hairline 边框和必要浮层阴影。
5. 电脑端右上角工具全部移除（AI / 搜索 / 头像 / 新建）。
6. 手机端顶栏与页面大标题全部隐藏。
7. 新建入口：电脑端只保留侧栏左上角，手机端只保留底部中间按钮。

---

## 2. 本轮完成内容

### 2.1 日历（重点）

| 项 | 说明 |
|---|---|
| 视图模式 | 手机 `list / timeline / overview`，桌面与平板 `week / month`；`?view=day` 兼容映射为 `timeline` |
| 手机列表 | 新增 `src/calendar/AgendaList.tsx`，按天分组，显示时间、项目、完成勾选，点日期进时间轴 |
| 手机时间轴 | 可选单日 / 3 天 / 周；目标为表头与网格同容器同步横滚，普通横滑只移动网格，从左右边缘起滑超过 120px 才翻相邻日期段。**当前实机仍不正常，不能视为已完成** |
| 双指缩放 | 纵向手指间距控制小时高度（24–180px，默认 56），横向手指间距控制列宽；缩放以中点为锚，小时密度写入 `localStorage`（`tempo:calendar:hour-height`）跨刷新保留 |
| 长按拖动 | 触摸需长按 300ms 才进入拖动；提前移动 >10px 判定为滚动并取消；双指出现立即取消待触发拖动 |
| 鼠标拖动 | 4px 即触发，保持桌面手感 |
| 统一滚动 | `TimeGrid` 改为单一滚动容器 `.timegrid-scroll`，表头与「全天」行在其中 `sticky`，横向与纵向同时可滚 |
| 全天任务 | 跨整天的任务（00:00 → 次日 00:00）归类为全天，显示在「全天」行，不再渲染成 24 小时色块 |
| 时间文案 | `formatTimeRange` 对跨整天任务返回「全天」，不再出现 `00:00 – 00:00` |
| 总览月历 | 点击日期进入时间轴（手机）/ 周视图（桌面），移除了点击新建的加号；手机月格改为圆点 + 日期 + 角落溢出数 |
| 事件宽度 | 布局后允许事件向右侧空闲车道扩展（`span`），长任务不会被只是短暂重叠的短会议挤到最窄 |
| 导航 | 去掉了 `< 今天 >` 整块；桌面标题两侧保留极小箭头；手机标题块整体隐藏，靠滑动与底部 tab 回今天 |
| 视图按钮 | 去掉「日」按钮（与今天重复） |

### 2.2 外壳与入口

- `Header.tsx`：右上角 AI / 搜索 / 头像 / 新建全部移除，只留面包屑与日期。
- `Dashboard / Today / Inbox / Upcoming / ProjectDetail`：移除「添加任务」按钮、空状态按钮、行内添加行。
- `Projects`：移除卡片上的「任务」按钮。
- `AppShell`：底部中间「新建」与 5 个 tab 保留，抽屉在手机隐藏侧栏新建。
- 删除 `src/calendar/DayAgenda.tsx`（已被 `AgendaList` 取代）。

### 2.3 样式

- `src/styles/global.css` 末尾追加覆盖块（扁平化 + 手机 UI + 日历），优先用末尾覆盖收敛，没有重写 7000 多行旧样式。
- 概览移动端保留小号、无标点的问候语（如「你好 KangLe」）；移除「今天还有／下一项」副文案；今日完成率用无文字单环表示，紫色表示完成、灰色表示未完成，逾期段计划用透明/无色表达。**目前分段语义仍需核对**。
- 手机总览标题始终显示年份与月份并略微内缩；跨年时在 1 月 1 日格标出年份；日历占满手机可用高度，最多显示 5 条极小字号任务标题。
- 清掉按钮/卡片的内阴影与渐变，去掉按钮按下的位移动画，隐藏 `project-card-glow`。
- `<=800px`：隐藏 `.app-header`、`.dashboard-hero`、`.today-header`、`.page-header`、`.calendar-title-block`、`.calendar-footer`；`--header-height: 0`。
- 手机时间轴高度 `calc(100dvh - 118px - env(safe-area-inset-bottom))`，正好停在底部 tab 之上；`sticky` 全天行 `top: 55px`（桌面 62px）。
- 手机项目卡片去掉桌面用的 `min-height: 204px` 与 `margin-top: auto`，卡片从约 230px 压到约 205px，进度条不再被推到卡片底部留出大块空白。
- 冲突角标移到事件右下角，避免窄车道遮住标题（容器查询仍会在过窄/过矮时自动隐藏时间文案）。

---

## 3. 关键实现位置

Android 1.3.3（versionCode 8）已构建并覆盖安装。概览按当前计划时间段高亮未完成任务，右侧完成按钮使用独立的 44×44 CSS 像素触摸区，左侧打开详情。逾期优先按明确截止时间判断，无截止时间时按计划结束时间判断。柱状图使用纯色背景，避免扁平化规则清除渐变后无色。实机截图已确认当前安排和柱状图，完成操作和逾期标签待用测试任务复验。

| 文件 | 作用 |
|---|---|
| `src/calendar/TimeGrid.tsx` | 手势（双指缩放 / 长按拖动 / 滑动换日）、抢占用滚动、sticky 表头与全天行 |
| `src/calendar/AgendaList.tsx` | 手机「列表」模式，按天分组 |
| `src/calendar/MonthView.tsx` | 总览月历，点日期进时间轴/周视图 |
| `src/calendar/calendarUtils.ts` | `isAllDayTask` / `allDayTasksForDay` / `timedTasksForDay` / `layoutDayEvents` |
| `src/lib/dates.ts` | `formatTimeRange`（全天文案）、`isFullDayTask` |
| `src/views/Calendar.tsx` | 模式切换、`useIsMobile`、日期导航、月视图左右滑动翻月 |
| `src/styles/global.css` | 底部覆盖块：扁平化、手机布局、`.timegrid-*`、`.agenda-*`、`.calendar-modes` |

手势参数常量都在 `TimeGrid.tsx` 顶部：`MIN_HOUR_HEIGHT=24`、`MAX_HOUR_HEIGHT=180`、`LONG_PRESS_MS=300`、`TOUCH_CANCEL_DISTANCE=10`、`SWIPE_DISTANCE=56`。时间轴手势依浏览器触摸事件工作；系统边缘返回手势仍由 Android 系统保留。

### 3.1 用户最新实机反馈（优先处理）

1. **周 / 3 天表头与网格不同步缩放**：普通宽度尚能对齐；缩小网格后，上方日期列宽没有同步缩小。
2. **周视图无法有效横向浏览**：普通左右滑动几乎无效果；放大后最多只能移动约两天，周六/周日基本不可见。3 天视图此前也只露出一天和两侧空列。
3. 1.3.2 移除了滚动视口本身的旧最小宽度，统一表头、全天行和正文的日期轨道及时间栏宽度。手机横向位移由 `TimeGrid.tsx` 写入同一滚动容器，纵向保持原生滚动。正式 WebView 未开放远程调试，本轮以 ADB 操作和截图验收。
4. 普通多日横滑只滚动网格；仅手指从滚动容器左右边缘起滑、距离 >120px 才翻页。日期表头必须与内容同步滚动。
5. 概览的 `nextTask` 可能错误高亮最后任务；用户要求高亮当前时间之后最近的未完成任务。实现位置 `src/views/Dashboard.tsx`，检查日期解析、全天任务、无开始时间和排序逻辑，并在规则处加代码注释。
6. 概览任务完成圆圈容易误触，用户希望实际命中区域扩大。`src/components/TaskCheckbox.tsx` 当前只是按钮调用 `toggleTaskComplete`；优先只扩大 hit area，不放大视觉圆圈，检查 `.task-checkbox` 的 CSS 与相邻任务行点击事件。
7. 概览没有明显识别/强调逾期任务。检查 `src/lib/dates.ts:isOverdue()` 和 Dashboard 的 overdue 过滤；区分已完成、只有 due_at、计划时间已结束等语义。修改时用注释写明逾期判定边界，并确保纯色环对应颜色语义。

---

## 4. 已验证（CDP + 种子数据）

`?seed=1` 需要 dev 环境；IndexedDB `tempo_local` 约 30 条数据，含中文示例项目。

- 手机 390×844 浏览器模拟：列表 / 时间轴 / 总览 / 概览 / 今天，顶栏与大标题均已消失。
- 平板 900×1000：周视图，侧栏保留新建。
- 桌面 1440×900：周视图 / 概览，右上角无工具。
- 双指缩放：小时高度从 56 变为 96，`scrollTop` 锚定不跳。
- 单日时间轴左滑：`?date=2026-12-09`。
- 长按后拖动：任务从 09:00 移到 11:00，任务面板未打开。
- 轻点任务：任务面板打开，标题正确。
- 全天任务：`Company Holiday` 出现在「全天」行，时间网格里不再有 24 小时色块。
- Android PJV110 已通过 ADB 安装并启动 1.3.1（versionCode 6）。
- 1.3.2 实机截图确认周六与周日可同时显示，左侧小时刻度固定，周六任务落在对应日期列。3 天截图确认三列同时显示并对齐。

---

## 5. 复验方法

```powershell
cd D:\My_Project\Tempo
npm run dev        # http://localhost:5173
npx tsc -b
npm run build
```

截图使用 CDP 脚本（`browser.screenshot` 会报 `Screenshot needs a visible tab`）：

- 脚本：`C:\Users\ASUS\AppData\Local\Temp\opencode\shot.mjs`
- 传 JSON 的 jobs 数组与 profile 目录；job 支持 `url / width / height / dpr / out / waitSelector / clickText / scroll / eval / touchScript`。
- 单元素数组必须手动补 `[...]`，否则报 `jobs is not iterable`。
- 单指触摸点写成 `@(,@(x,y))`，否则 PowerShell 会展开成两个参数。
- `touchScript` 的 `type` 用 `start / move / end / cancel`，脚本内部会映射成 CDP 的 `touchStart / touchMove / touchEnd / touchCancel`。

---

## 6. 已知问题 / 待办

| 优先级 | 问题 | 说明 |
|---|---|---|
| P0 | 手机周 / 3 天手势回归 | 1.3.2 已确认周末可达；补验双指缩放后的对齐、3 天横滑和边缘翻页 |
| P1 | 概览「下一项」高亮疑似选错 | 用户观察到最后一项被强调；应核实并高亮当前时间之后最近的未完成任务 |
| P1 | 完成按钮命中区太小 | 概览任务行完成圆圈容易误触；扩大触摸命中区但尽量维持原视觉尺寸 |
| P1 | 逾期任务缺乏识别与强调 | 检查 `isOverdue()` 定义和 Dashboard 视觉；无开始时间/截止时间任务也要有明确规则 |
| P1 | Windows 原生包未重新构建 | 需 `npm run desktop:build` 后确认侧栏新建、日历周视图 |
| P2 | 极端重叠时车道仍窄 | `layoutDayEvents` 已支持事件向右侧空闲车道扩展，但若整个时间段内 4 条车道都被占满，最长的事件仍只有 1 列；要彻底解决需改成逐段铺排（Google 式），风险较高 |
| P2 | 手机列表一次渲染 30 天 | 数据多时首屏略重；可改虚拟列表或分段加载 |
| P2 | 浅色主题未逐页复验 | 覆盖块以深色为主，浅色下事件底色/边框对比需要再看 |
| P3 | 时间轴文字在窄车道被截断 | 容器查询在宽 <88px 或高 <47px 时只留标题；属于有意取舍 |
| P3 | `?view=week` 在手机被忽略 | 手机会回落到 `list`；只有桌面/平板识别周/月 |
| P4 | 无障碍对比度 | `:focus-visible` 与 8.5–10px 小字仍需专门检查 |

---

## 7. 不要破坏的既有机制

- `document.body.classList` 的 `calendar-dragging`、`modal-open`
- `.sidebar.mobile-open` 抽屉开合
- QuickAdd 移动端全屏与键盘避让
- TaskPanel 的滚动与关闭（点遮罩 / Esc）
- 进度环的 `--progress`、周末条的百分比变量
- WebDAV 同步文件格式与调度（本轮完全未改）

---

## 8. 提交前清单

1. `npx tsc -b` 与 `npm run build` 通过。
2. 删除 `public/__device-preview.html`（临时预览页，未跟踪）。
3. 不要提交任何临时截图或截图脚本。
4. `git status` 应只剩本轮源码与文档改动。
5. 建议提交拆分：
   - `feat(calendar): mobile list/timeline/overview modes and pinch zoom`
   - `refactor(ui): flatten surfaces and collapse creation entries`
   - `docs: update handoff for calendar overhaul`
