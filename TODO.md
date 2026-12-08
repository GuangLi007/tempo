# Tempo 待办清单（UI 大修后）

最后更新：2026-12-08  
详细背景与实现说明见 `HANDOFF-UI.md`；项目架构与发布见 `HANDOFF.md`。

> 这一轮（手机三模式日历、扁平化、入口收敛）代码已完成并通过 `npx tsc -b`，**尚未提交/推送，也未在 Android 实机与 Windows 原生包上验证**。

---

## 必须做（P0）

- [ ] `npm run build` 通过（`tsc -b && vite build`）。
- [ ] 删除临时预览页 `public/__device-preview.html`，确认没有把截图或脚本带进仓库。
- [ ] 提交本轮改动并推送 `main`：
  - `feat(calendar): mobile list/timeline/overview and pinch zoom`
  - `refactor(ui): flatten surfaces and collapse creation entries`
  - `docs: update UI handoff and todo`
- [ ] Android 实机回归（USB）：
  - `npm run build:native` → `adb install -r`（或 `npm run android:apk`）
  - 双指缩放小时高度（36–96，默认 56）并确认不跳位
  - 长按 300ms 拖动改时间；快速滑动只滚动不拖动
  - 单日时间轴左右滑动换日
  - 底部 tab 与安全区、QuickAdd 全屏、TaskPanel 关闭
- [ ] Windows 原生包回归：`npm run desktop:build`，确认侧栏「新建任务」、周/月视图、拖动。

## 应该做（P1）

- [ ] 手机「列表」模式一次渲染 30 天，数据多时首屏偏重；改成分段加载或虚拟列表。
- [ ] 双指缩放后的小时高度不持久化；切页/刷新回到 56px。需要的话写 `localStorage`。
- [ ] 浅色主题逐页复验：事件底色、边框、月视图圆点在浅色下的对比度。
- [ ] 传递性重叠仍会让极端数据下的车道变窄（已加「向空闲车道扩展」缓解，但没有完全铺排）。

## 可以晚点（P2）

- [ ] `?view=week` 在手机被忽略（回落到 `list`）；如果希望手机也能看周视图需要放开。
- [ ] 时间轴窄车道（宽 <88px 或高 <47px）只显示标题，时间文案隐藏；可考虑 tooltip 或点开面板查看。
- [ ] 无障碍：`:focus-visible`、8.5–10px 小字的对比度与可读性。
- [ ] 设置页 WebDAV/AI 说明文字偏小，可统一到 ≥11.5px。

---

## 快速自检

```powershell
cd D:\My_Project\Tempo
npx tsc -b
npm run build
npm run dev   # http://localhost:5173/?seed=1
```

手机/平板/桌面截图脚本在 `C:\Users\ASUS\AppData\Local\Temp\opencode\shot.mjs`（用 CDP，不用 `browser.screenshot`）。用法见 `HANDOFF-UI.md` 第 5 节。

## 不要碰

- WebDAV 同步协议、文件格式、调度频率。
- `src/data/` 的写入模型与 Dexie schema。
- 签名私钥、口令、`.env`、API Key、Token 一律不入库。
