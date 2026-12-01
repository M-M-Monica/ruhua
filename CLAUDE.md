# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目

「入画」：2D 动漫风景 + 白噪音 + 专注计时的桌面网页。当前是**精简验证版**（Vite + Vue 3 + TypeScript + Pinia，纯静态 SPA，没有后端）。

- 产品需求以 `../001产品PRD/入画_2D动漫美景白噪音_PRD_v4.0.md` 为准，交互规则主要在第 4、5 章；设计稿在 `../003UI设计/`
- 验证版有意不做：修仙路线、分支树、合集、混音预设、画质自动选择、头像菜单 / 设置、壁纸模式。范围见 README

## 命令

```bash
npm run dev                            # 开发服务器
npm test                               # vitest，一次性运行
npx vitest run src/core/route.test.ts  # 只跑一个文件
npx vitest run -t "岔路"               # 按测试名过滤
npm run typecheck                      # vue-tsc --noEmit
npm run build                          # 先类型检查，再构建到 dist/
```

没有配置 lint。仓库里没有 E2E 测试。

## 架构

### 分层：规则放在 `src/core/`

- `src/core/` 是纯 TypeScript，**不能 import Vue 或 store**，所有规则以纯函数实现，并有单元测试。以后做桌面端或手机端时要原样复用这一层
- `src/stores/app.ts`（一个 Pinia setup store）负责把 core 的规则和界面、localStorage、声音引擎、埋点连起来。新规则先写进 core 并补测试，再到 store 里调用
- 组件直接读写 store，没有使用 props 逐层传递

### 内容由 `public/catalog.json` 驱动

场景、声音、筛选维度、路线、境界都定义在这个文件里，运行时 `fetch` 加载，新增内容不用改代码。类型定义见 `src/core/types.ts`。

- 路线是有向图：普通节点用 `next` 指向下一站，岔路节点用 `choice.options[].to` 分叉。两者不能同时存在，`nodes` 的 key 必须等于 `id`
- 场景带 `unlock: {routeId, nodeId}` 时，只有完成该节点后才会在漫游中解锁
- 声音没有 `src` 时，用 `synth` 合成噪音占位；`poster`、`video` 现在都指向 `public/media/placeholder/` 里的图
- `route.test.ts` 会用 `validateCatalog` 校验真实的 `catalog.json`，改完内容要跑测试

### 专注计时（`core/timer.ts` + store）

- 剩余时间由时间戳计算：`accumulatedMs + (now − lastResumeAt)`。store 每 500ms 和每次 `visibilitychange` 时调用 `tick()`，判断完成或超时，并更新标签页标题
- 关闭页面（`pagehide`）时，运行中的会话转为暂停并标记 `pauseReason: 'closed'`。下次打开由 `recover()` 判断：`complete` / `expired`（超过 30 分钟）/ `prompt`（询问是否继续）/ `restore`
- `finishSession()`：计时自然结束，记录修为，路线模式下调用 `completeNode`。`endSession()`：提前结束或超时，只计修为，不推进
- `kind: 'break'`（小憩）的会话不记录修为

### 路线推进（`core/route.ts`）

- 只有专注在**当前节点**上自然结束、并且时长 ≥ `minMinutes`，才推进节点；重游已完成的节点会返回 `replay`
- 岔路节点完成后进入 `pendingChoiceNodeId` 状态，没选方向之前 `canStartFocus` 为 false
- `chooseBranch` 可以随时改走另一条分支，两条分支的进度各自保留
- store 里的 `viewNodeId` 表示正在看的节点，为 null 时就是当前节点。路线模式下的场景、声音、专注都以它为准

### 界面状态（store 中的单槽位）

- `overlay`：居中浮层，同一时间只有一个。岔路选择和提前结束确认不能用 Esc 关闭
- `panel`：右侧面板，取值 roam 或 route
- `popover`：底部栏的小浮层，点击 `.pop-anchor` 以外的地方会关闭
- `App.vue` 负责界面自动隐藏：鼠标静止 3 秒后隐藏，但有 panel、popover 或 overlay 打开时不隐藏。专注中界面隐藏后，只在右上角显示一个计时环，避免和底部栏重复显示倒计时

### 存储与声音

- `core/storage.ts` 用 `{v, data, savedAt}` 包装数据，key 为 `ruhua.settings` / `ruhua.progress` / `ruhua.session` / `ruhua.client`。**改动数据结构时要提升 store 里的 `*_V` 版本号，并给 `load` 传 `migrate`**，否则老用户的数据会被丢弃
- `services/audio.ts` 的 AudioContext 必须由用户手势启动，入口是「轻触入画」胶囊或第一次开始专注。store 里有 watcher，场景或节点变化时自动切换声音

### 埋点

业务代码只调用 `track()`（在 `core/analytics.ts`）。发到哪个统计服务由 `VITE_ANALYTICS` 决定（console / umami / baidu），配置示例见 `.env.example`。事件名和属性要和 PRD 第 9 章保持一致，它们直接用来计算激活率、完成率、路线漏斗，不要随意改名。

## 约定

- 界面文案用中文，语气平静、克制，用"你"，不用感叹号，不用 NODE、ACTIVE 一类英文标签
- `vite.config.ts` 中 `base: './'`：静态资源都用相对路径，方便上传到对象存储的任意目录

## 浏览器自动化验证的坑

- Playwright 的 `page.clock` 会冻结 Vue `<Transition>` 的定时器，面板会停在透明状态。截面板时不要安装虚拟时钟
- 直接修改 localStorage 里的会话不会影响内存中的状态，而且刷新时 `pagehide` 会用内存值覆盖它。需要模拟时间流逝时，用 `page.clock.fastForward`
