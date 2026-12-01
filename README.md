# 入画 · 网页验证版

PRD：`../001产品PRD/入画_2D动漫美景白噪音_PRD_v4.0.md`。这一版是精简的验证版，只实现：

- 全屏场景（海报帧 + 循环视频，换景时交叉淡化）
- 一键开声音（Web Audio 无缝循环，两层混音）
- 专注计时：暂停、提前结束、刷新后恢复、小憩 5 分钟
- 夜行列车路线：7 个节点，含 1 个岔路
- 漫游：筛选、结果网格、随机或顺序换景
- 修为、今日统计
- 埋点

## 命令

```bash
npm install
npm run dev          # 本地开发 http://localhost:5173
npm test             # 单元测试（src/core 的规则 + catalog.json 校验）
npm run typecheck
npm run build        # 输出到 dist/
npm run preview      # 本地预览构建结果
```

只跑一个测试文件：`npx vitest run src/core/route.test.ts`

## 代码结构

```
src/
  core/          纯 TypeScript 业务规则，不依赖 Vue，都有单元测试
    timer.ts       专注计时（按时间戳计算；刷新恢复、30 分钟超时）
    route.ts       路线推进、岔路选择、上一站/下一站
    progress.ts    修为、境界、统计、专注记录
    scenes.ts      筛选、随机换景、解锁
    storage.ts     本地存储（带版本号；不可用时退回内存）
    analytics.ts   埋点（console / Umami / 百度统计）
    catalog.ts     catalog.json 校验
  services/audio.ts  声音引擎
  stores/app.ts      Pinia：把 core 的规则和界面、存储、声音、埋点连起来
  components/        界面
public/
  catalog.json   所有场景、声音、路线的数据。加内容只改这里，不改代码
  media/         开发用素材
```

**规则写在 `src/core/`**（并补测试），`stores/app.ts` 只负责调用。以后做桌面端或手机端时，`core/` 可以原样复用。

## 素材

现在的场景都用 `public/media/placeholder/` 里的两张图占位；声音没有文件，用合成的噪音代替（catalog 里的 `synth` 字段）。

换成正式素材的步骤：

1. 视频放到 `public/media/scenes/<场景id>/`，在 catalog.json 里给该场景加上：
   ```json
   "poster": "media/scenes/train_snow/poster.avif",
   "video": { "1080": "media/scenes/train_snow/av1-1080.mp4", "1440": "media/scenes/train_snow/av1-1440.mp4" }
   ```
   视频要求：静音、无缝循环、MP4 + faststart（编码参数见 PRD 第 7 章）。
2. 声音放到 `public/media/audio/`，在 catalog.json 里把 `"synth": "brown"` 换成 `"src": "media/audio/train_running.m4a"`。
3. 运行 `npm test`，会检查 catalog 里有没有引用不存在的场景、声音或节点。

上线后素材改放到对象存储 + CDN，catalog 里的路径改成 CDN 的完整地址即可，代码不用改。

## 部署

`npm run build` 后，把 `dist/` 整个上传到腾讯云 COS 或阿里云 OSS（开启静态网站托管），再绑定 CDN 和域名：

- `assets/` 下的文件名带哈希，可以设置长期缓存
- `index.html` 和 `catalog.json` 设置为不缓存，或缓存很短的时间
- 国内 CDN 绑定自己的域名前，必须完成 ICP 备案

## 统计

在 `.env.production` 里配置统计服务（参考 `.env.example`）。开发时事件会打印在浏览器控制台，前缀为 `[track]`。

| 指标 | 怎么算 |
|---|---|
| 激活率 | 发生 `audio_start` 的访客 / 访客总数 |
| 首日开始专注 | 发生 `focus_start` 的新访客 / 新访客 |
| 专注完成率 | `focus_complete` 次数 / `focus_start` 次数 |
| 路线推进 | `node_complete`、`route_choice`、`chapter_complete` |
| 完成后怎么选 | `complete_action` 的 `action` 属性（next / rest / stay / again） |
| D1 / D7 回访 | 统计后台的留存报表 |
| 渠道 | 外链带 `?utm_source=bilibili` 等，统计后台按来源拆分 |
