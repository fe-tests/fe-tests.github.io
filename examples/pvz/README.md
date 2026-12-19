# 🌻 植物大战僵尸

> 网页版 PvZ 移植：白天关卡塔防——10 种植物、5 种僵尸、5 关递进。阳光经济、波次推进、小推车保命、胜负结算，键盘 + 触控双端操作。素材取自 [studyzy/pvzjs](https://github.com/studyzy/pvzjs) 开源仓库（PopCap 原版提取，个人学习/非用途），GIF 经 ffmpeg 烘焙为帧条后由 Canvas 渲染。

| 字段 | 值 |
| --- | --- |
| 分类 | 游戏（`game`） |
| 状态 | `experimental`（改状态只改 `registry.json`） |
| 标签 | `#game` `#canvas` `#tower-defense` `#pvz` |
| 入口 | `examples/pvz/index.html` |
| 创建 / 更新 | 2026-12-19 18:56:00 / 2026-12-19 19:55:00 |

| 注册项 | `registry.json` 中 `url = "examples/pvz/index.html"` |

## 打开方式

```bash
node server.js                                # 站点根目录执行，监听 0.0.0.0:39977（含局域网地址）
# 浏览器打开 http://localhost:39977/examples/pvz/
```

拆分代码（`type="module"`）页面**必须**经 HTTP 访问（ES module 在 `file://` 下受 CORS 限制）。

## 玩法 / 用法

目标：**挡住全部波次的僵尸**，别让它们进屋。每行有一台小推车（一次性清场），推车用尽后进屋即输。

| 操作 | 桌面 | 移动端 |
| --- | --- | --- |
| 选植物 | 点顶部卡片 / 数字键 `1-0` | 点卡片 |
| 种植 | 点格子 | 点卡片 → 点格子 |
| 铲除 | 铲子按钮 / `S` | 点铲子 → 点格子 |
| 拾取阳光 | 点击阳光 | 点击阳光 |
| 暂停 / 静音 | `Esc`(P) / `M` | 右上 ⏸ / 🔊 |

- 阳光：天空每 9.5s 落一个 + 向日葵每 24s 产一个（各 25）；种植扣阳光，卡片有冷却。
- 植物（10）：向日葵、豌豆射手、坚果、寒冰射手（减速）、土豆雷、樱桃炸弹（3×3）、火爆辣椒（整行）、双发射手、大嘴花（吞食+消化）、三行射手。
- 僵尸（5）：普通、路障（+370 甲）、铁桶（+1100 甲）、报纸（破报激怒加速）、旗帜（波次领袖，移速快）。
- 关卡（5）：1-1 初来乍到 → 1-5 终局一波，逐关解锁（`localStorage`）。

## 实现概览

| 文件 | 职责 |
| --- | --- |
| `index.html` | 骨架 + 舞台/覆盖层 |
| `js/main.js` | 入口装配：固定步长 1/60 主循环、事件消费、调试钩子 `window.__PVZ` |
| `js/config.js` | 全部数值：规则、植物/僵尸表、5 关波次表、音效映射 |
| `js/engine.js` | 纯逻辑引擎（`ENGINE-START/END` 锚点，Node 可直跑） |
| `js/state.js` | 屏幕流转 + 引擎包装 + `localStorage` 存档 |
| `js/render.js` | Canvas 2D 渲染（层序/种子栏/横幅/震屏） |
| `js/sprites.js` | 帧条精灵表加载与取帧（`assets/sprites/manifest.json`） |
| `js/audio.js` | mp3 音效池 + BGM，首次手势解锁 |
| `js/input.js` | 指针/键盘/触控 |
| `js/ui.js` | DOM 覆盖层：主菜单/暂停/胜负结算 |
| `tools/bake-sprites.mjs` | 开发期：GIF → PNG 帧横条 + manifest（ffmpeg） |
| `tools/selftest.mjs` | 引擎断言 21 项（经济/命中/AOE/推车/胜负/可复现/下落阳光） |
| `tools/headless.mjs` | 替身 DOM 跑入口 16 项断言 |

- **引擎与表现分离**：纯逻辑在 `ENGINE-START/END` 之间，只 `emit` 事件（sfx/banner/shake），渲染与音频只读状态 + 消费事件。
- **素材管线**：`images/audio` 按运行时/烘焙所需入库（91 文件 6MB，来源与校验见 `docs/devlog.md` 下载记录）→ `bake-sprites.mjs` 烘焙 23 个 GIF 帧条 + 10 张两态卡面（3.3MB）→ 运行时 `drawImage` 子矩形；素材缺失走 emoji 兜底，不白屏。

## 依赖

- **无外部依赖**：原生 HTML/CSS/JS，零构建、零 npm 包、无 CDN。
- 运行时特性：Canvas 2D / Web Audio（mp3）/ localStorage / Pointer Events。
- 开发期工具：ffmpeg（仅 `bake-sprites.mjs` 用，产物入库后不再需要）。

## 素材出处与许可

- 图片/音频全量来自 [studyzy/pvzjs](https://github.com/studyzy/pvzjs)（fork 自 [Azure12355/game-plant-vs-zombies](https://github.com/Azure12355/game-plant-vs-zombies)），为 **PopCap《植物大战僵尸》原版提取**，仓库许可 Other。
- **仅限个人学习与非商业用途**；如需商用，请整体替换为自绘/程序化素材。

## 已知问题与限制

- 只做白天关卡（前院）：泳池/夜晚/屋顶、迷你游戏、图鉴商店未做（见 `docs/design.md` §1 非目标）。
- 波次为时间表驱动，非原版「进度点」驱动；数值参照原版取整，非逐帧复刻。
- 移动端横屏未专门优化；`SFX` 表只注册 10 个音频文件，其余入库音频是后续关卡存货。

## 开发文档

- [docs/design.md](docs/design.md) —— 需求与设计：玩法/交互、数据与算法、渲染管线、关键取舍、素材许可
- [docs/devlog.md](docs/devlog.md) —— 开发过程：里程碑、下载记录、踩坑与解法

## 改这份页面时

- 改数值/波次：只改 `js/config.js`；改引擎逻辑后跑 `node examples/pvz/tools/selftest.mjs` 与 `node examples/pvz/tools/headless.mjs`。
- 换素材：替换 `assets/images/` 后重跑 `node examples/pvz/tools/bake-sprites.mjs` 重新烘焙。
- 改标题/简介/分类/标签/状态/置顶：只改 `registry.json` 对应条目，首页刷新即生效（`url` 是去重键）。
- 返回门户写 `href="/"`；页面目录彼此自包含，不引用其它页面目录的文件。
