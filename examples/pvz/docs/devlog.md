# 植物大战僵尸 · 开发过程记录

> 约定：每完成一个阶段追加一条「做了什么 → 为什么 → 结果」；踩坑与解法单独成条。设计变更只改 [design.md](design.md)。

## 里程碑

| 日期 | 做了什么 | 为什么 | 结果 |
| --- | --- | --- | --- |
| 2026-12-19 18:56 | 用 `tools/new-page.js` 创建页面目录（`index.html` + `README.md` + `docs/`） | 建立符合规范的骨架 | 页面可访问，注册表已追加条目 |
| 2026-12-19 19:10 | 写完引擎/渲染/输入/音频/UI/入口 7 个模块 + `selftest.mjs` + `headless.mjs` | 先跑通纯逻辑与启动链路，素材未到不阻塞 | selftest 19 项、headless 14 项全绿 |
| 2026-12-19 19:20 | 修引擎波次队列 bug；修 headless 桩 3 处 | 见「踩坑与解法」 | 自检全绿 |
| 2026-12-19 19:50 | 下载 pvzjs 全量素材入库 `assets/images|audio/`（853 文件 62.6MB）；`bake-sprites.mjs` 烘焙 23 个帧条 + 10 张卡面（3.3MB） | 用户要求「先从网上下载完整素材」 | 见下方下载记录；HTTP 冒烟全 200 |
| 2026-12-19 20:50 | 难度调平：首波 16→24s、波间隔 20→26s、僵尸血量 270→180（护甲同比例下调）、1-1/1-2 波次减量、向日葵 24→20s | 首版试玩反馈「僵尸出现太快、血条太厚」 | selftest/headless 全绿 |
| 2026-12-19 20:56 | 下落中的阳光可点击收集：`collectSunAt` 去掉 `state==='idle'` 过滤 + selftest 断言 | 用户反馈下落中的阳光点不到 | selftest 21 项全绿 |
| 2026-12-19 20:58 | 素材裁剪：images/audio 853→90 文件（62.6→6MB），仅留烘焙映射引用的 10 植物目录 + 5 僵尸目录 + 10 卡面 + 11 个运行时 mp3；历史重写（素材提交 amend + 后续 5 提交 rebase）强推 | 用户要求「没有用到的素材清除掉」 | selftest/headless 全绿 |
| 2026-12-19 21:10 | 失败音乐 404 修复：SFX 表笔误 `lossmusic.mp3`（源文件实名 `losemusic.mp3`），改 config + 从旧提交补回文件；images/audio 90→91 文件 | 服务日志实测败北时 3×404（裁剪前即存在） | 11 个 mp3 齐，自检全绿 |

## 下载记录（素材来源）

- 源仓库：[studyzy/pvzjs](https://github.com/studyzy/pvzjs)（main 分支，fork 自 [Azure12355/game-plant-vs-zombies](https://github.com/Azure12355/game-plant-vs-zombies)；图片/音频为 PopCap 原版提取，**个人学习/非商业用途**）。
- 文件清单：`api.github.com/repos/studyzy/pvzjs/git/trees/<images|audio sha>?recursive=1`（904 个 gif/png/mp3，67.2MB）。
- 逐文件下载：GitHub 直连（zip/clone）与镜像（ghproxy/gh-proxy/kkgithub/gitclone）均不稳或损坏 → 改从 **GitHub Pages 快照**拉取：主源 `https://azure12355.github.io/game-plant-vs-zombies/`，回退 `https://studyzy.github.io/pvzjs/`；12 路并行。
- 校验：逐文件与 git tree blob 尺寸比对——**851/904 精确匹配**（含 3 个中文文件名经 UTF-8 重抓）；2 个为 Pages 快照版本差异（`PB10.gif`、`Zomboni/5.gif`）；**51 个缺失**全是 Pages 快照没有的 PvZ2/中文版独占素材（4Sunflower、ChomperPea、FirePeashooter、PineTree、WaterShooter、BigFootballZombie、PeaShooterZombie 等），MVP 10 植物 + 5 僵尸 + 10 卡片图标 + 10 音频**零缺口**。
- 入库结果：`assets/images|audio/` 首批 853 文件 62.6MB，裁剪后 91 文件 6MB（见里程碑表）；`assets/sprites/` 烘焙产物 23 帧条 + 10 卡面 + manifest 3.3MB。
- 下载日期：2026-12-19

## 踩坑与解法

- **波次队列卡死判胜**：现象——selftest「第 1 关可通关」跑满 20000 步不判胜，`spawnQueue` 恒剩 3 个。根因——队列排空写在 `if (!s.spawnedAll)` 里，末波开始（`spawnedAll=true`）后队列里已入队的僵尸再不释放。解法——排空逻辑移出波次展开块，独立每帧执行。影响面——所有关卡的判胜。
- **headless 桩三处**：① `stage._q` 在 `btnPause/btnMute` 声明前赋值（TDZ）→ 移到声明后；② `findLevelButton` 用 `className.startsWith('level')` 误中容器 `levels` div → 加 `tagName === 'button'` 判定；③ `stage.querySelector('#btn-pause')` 未映射 → `_q` 补映射。教训：桩的 `innerHTML` 要做成「读时递归拼子树」，否则 `appendChild` 后断言拿不到文本。
- **GitHub 直连下载不稳**：现象——`Invoke-WebRequest` 280s 超时只拿到 24.1MB 截断 zip（中央目录缺失，`Expand-Archive` 报「找不到中央目录结尾记录」）；`curl` 重试后仍只有 ~11KB/s。解法——curl 多路重试 + ghproxy 镜像并行，先到先用（记录见 devlog 里程碑）。教训：国内拉 GitHub 大包要预留镜像/重试，zip 完整性必须用「能解包」验证而非只看文件大小。
- **Pages 快照 ≠ git tree**：直连/镜像全灭后改拉 Pages 站点逐文件；首跑 996/1001 是 404 页——根因是子树 API 的路径相对子目录（缺 `images/`、`audio/` 前缀）；修正后仍有 54 个 404（快照缺口，见下载记录）与 3 个乱码路径——根因是 **Windows PowerShell 5.1 `Get-Content` 默认 ANSI 读 UTF-8 清单**，中文路径读花。解法——清单改由 node 读写（UTF-8），404 页按「9379 字节 + HTML 头」清除。教训：跨工具传清单注意编码；「文件存在」不等于「下载成功」，要按尺寸/内容校验。
- **ffmpeg tile 末格报错**：`tile=32x1` 对 47 帧 GIF 报 `Invalid argument`（末个不满格）。解法——布局宽 = 实际帧数（`tile=Nx1`，N=帧数）。
- **菜单按钮「点了没反应」（浏览器实测）**：现象——用户点「1-1 初来乍到」无反应，控制台零报错、a11y 树按钮可用。根因——`ui.sync()` 在菜单/暂停/结算态**每帧** `overlay.innerHTML=''` 重建面板，mousedown 与 mouseup 落在不同节点上，click 永不触发；headless 桩 `fire()` 直调监听器，测不出。解法——视图键（menu/pause/result/game/none）变化才重建，元素跨帧保持同一身份；headless 补「跨帧同一元素」断言 ×2。教训：替身 DOM 跑通 ≠ 真实点击链路，凡「每帧刷 DOM」的 UI 都要查元素同一性。
- **selftest 计时断言被波次污染**：现象——「卡片进入冷却」在 `run(8)` 后断言失败（冷却 7.5s 已被走完）；「该行僵尸清空」被 16s 后波次新怪干扰。解法——冷却断言移到种植当刻；僵尸用固定 id 追踪。教训：纯逻辑测试里「时间推进」与「波次事件」要隔离断言。

## 性能与兼容记录

- 入口体积：代码 + 文档 + 工具 47.5KB（不含素材）；素材 6MB 入库（62.6MB 裁剪而来），运行时实际加载 = manifest + 按需帧条（单局约 1–2MB）+ 11 个 mp3（含 BGM）。
- 帧率 / 内存基线：待浏览器实测（canvas 实体上限 ~60 僵尸 + 弹丸，理论无压力）。
- 测试过的浏览器与设备：headless.mjs（Node 24 替身 DOM，16 项）；HTTP 冒烟（页面/模块/manifest/帧条/音频/registry 全 200）；浏览器实测待填。

## 拆分记录（做了拆才写，没拆就删掉本节）

| 日期 | 从哪拆到哪 | 触发原因（行数 / 职责混杂 / 复用） | 模块边界 |
| --- | --- | --- | --- |
| 2026-12-19 18:56 | 脚手架即 `--split`：`js/main|state|render|input.js` + `css/main.css` | new-page.js 约定；预计引擎+渲染超单文件软上限 | 入口装配 / 状态 / 渲染 / 输入，另加 `js/engine.js`（纯逻辑锚点）、`js/sprites.js`、`js/audio.js`、`js/ui.js`、`js/config.js`（数据） |

## 提交历史

```bash
git log --date=format:'%Y-%m-%d %H:%M:%S' --format='%ad %h %s' -- examples/pvz/
```
