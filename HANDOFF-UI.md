# Tempo UI 大修交接

最后更新：2026-12-08  
项目路径：`D:\My_Project\Tempo`  
分支：`main`  
当前状态：**P0 + 本轮日历/移动端大修已提交并推送（`00f5582`），待实机验证**  
类型检查：`npx tsc -b` 已通过（2026-12-08）  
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
| 手机时间轴 | 单日 `TimeGrid`，日期头由网格自带；左右滑动切换日期（阈值 56px，且横向位移 > 纵向 1.4 倍） |
| 双指缩放 | 缩放「时间轴密度」而非整个画布：小时高度 36–96px，默认 56；缩放时以双指中点为锚，`scrollTop` 保持不跳 |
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
- 清掉按钮/卡片的内阴影与渐变，去掉按钮按下的位移动画，隐藏 `project-card-glow`。
- `<=800px`：隐藏 `.app-header`、`.dashboard-hero`、`.today-header`、`.page-header`、`.calendar-title-block`、`.calendar-footer`；`--header-height: 0`。
- 手机时间轴高度 `calc(100dvh - 118px - env(safe-area-inset-bottom))`，正好停在底部 tab 之上；`sticky` 全天行 `top: 55px`（桌面 62px）。
- 冲突角标移到事件右下角，避免窄车道遮住标题（容器查询仍会在过窄/过矮时自动隐藏时间文案）。

---

## 3. 关键实现位置

| 文件 | 作用 |
|---|---|
| `src/calendar/TimeGrid.tsx` | 手势（双指缩放 / 长按拖动 / 滑动换日）、抢占用滚动、sticky 表头与全天行 |
| `src/calendar/AgendaList.tsx` | 手机「列表」模式，按天分组 |
| `src/calendar/MonthView.tsx` | 总览月历，点日期进时间轴/周视图 |
| `src/calendar/calendarUtils.ts` | `isAllDayTask` / `allDayTasksForDay` / `timedTasksForDay` / `layoutDayEvents` |
| `src/lib/dates.ts` | `formatTimeRange`（全天文案）、`isFullDayTask` |
| `src/views/Calendar.tsx` | 模式切换、`useIsMobile`、日期导航、月视图左右滑动翻月 |
| `src/styles/global.css` | 底部覆盖块：扁平化、手机布局、`.timegrid-*`、`.agenda-*`、`.calendar-modes` |

手势参数常量都在 `TimeGrid.tsx` 顶部：`MIN_HOUR_HEIGHT=36`、`MAX_HOUR_HEIGHT=96`、`LONG_PRESS_MS=300`、`TOUCH_CANCEL_DISTANCE=10`、`SWIPE_DISTANCE=56`。

---

## 4. 已验证（CDP + 种子数据）

`?seed=1` 需要 dev 环境；IndexedDB `tempo_local` 约 30 条数据，含中文示例项目。

- 手机 390×844：列表 / 时间轴 / 总览 / 概览 / 今天，顶栏与大标题均已消失。
- 平板 900×1000：周视图，侧栏保留新建。
- 桌面 1440×900：周视图 / 概览，右上角无工具。
- 双指缩放：小时高度从 56 变为 96，`scrollTop` 锚定不跳。
- 单日时间轴左滑：`?date=2026-12-09`。
- 长按后拖动：任务从 09:00 移到 11:00，任务面板未打开。
- 轻点任务：任务面板打开，标题正确。
- 全天任务：`Company Holiday` 出现在「全天」行，时间网格里不再有 24 小时色块。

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
| P1 | Android 实机未验证 | 需要 `npm run build:native` + USB `adb install`；重点看双指缩放、长按拖动、底部 tab 安全区、QuickAdd 全屏 |
| P1 | Windows 原生包未重新构建 | 需 `npm run desktop:build` 后确认侧栏新建、日历周视图 |
| P2 | 极端重叠时车道仍窄 | `layoutDayEvents` 已支持事件向右侧空闲车道扩展，但若整个时间段内 4 条车道都被占满，最长的事件仍只有 1 列；要彻底解决需改成逐段铺排（Google 式），风险较高 |
| P2 | 双指缩放不持久化 | 目前是组件内 state，切页或刷新回到 56px；如需记住可写入 localStorage |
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
