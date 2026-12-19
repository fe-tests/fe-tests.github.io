# 植物大战僵尸 · 开发过程记录

> 约定：每完成一个阶段追加一条「做了什么 → 为什么 → 结果」；踩坑与解法单独成条。设计变更只改 [design.md](design.md)。

## 里程碑

| 日期 | 做了什么 | 为什么 | 结果 |
| --- | --- | --- | --- |
| 2026-12-19 18:56 | 用 `tools/new-page.js` 创建页面目录（`index.html` + `README.md` + `docs/`） | 建立符合规范的骨架 | 页面可访问，注册表已追加条目 |
| 2026-12-19 19:10 | 写完引擎/渲染/输入/音频/UI/入口 7 个模块 + `selftest.mjs` + `headless.mjs` | 先跑通纯逻辑与启动链路，素材未到不阻塞 | selftest 19 项、headless 14 项全绿 |
| 2026-12-19 19:20 | 修引擎波次队列 bug；修 headless 桩 3 处 | 见「踩坑与解法」 | 自检全绿 |
| 2026-12-19 19:40 | 下载 pvzjs 全量素材并入库 `assets/images|audio/`；`bake-sprites.mjs` 烘焙帧条 | 用户要求「先从网上下载完整素材」 | 见下方下载记录 |

## 下载记录（素材来源）

- 源仓库：[studyzy/pvzjs](https://github.com/studyzy/pvzjs)（main 分支，fork 自 Azure12355/game-plant-vs-zombies；图片/音频为 PopCap 原版提取，**个人学习/非商业用途**）。
- zip 来源：`https://github.com/studyzy/pvzjs/archive/refs/heads/main.zip`
- SHA-256：（下载完成后填写）
- 下载日期：2026-12-19

## 踩坑与解法

- **波次队列卡死判胜**：现象——selftest「第 1 关可通关」跑满 20000 步不判胜，`spawnQueue` 恒剩 3 个。根因——队列排空写在 `if (!s.spawnedAll)` 里，末波开始（`spawnedAll=true`）后队列里已入队的僵尸再不释放。解法——排空逻辑移出波次展开块，独立每帧执行。影响面——所有关卡的判胜。
- **headless 桩三处**：① `stage._q` 在 `btnPause/btnMute` 声明前赋值（TDZ）→ 移到声明后；② `findLevelButton` 用 `className.startsWith('level')` 误中容器 `levels` div → 加 `tagName === 'button'` 判定；③ `stage.querySelector('#btn-pause')` 未映射 → `_q` 补映射。教训：桩的 `innerHTML` 要做成「读时递归拼子树」，否则 `appendChild` 后断言拿不到文本。
- **GitHub 直连下载不稳**：现象——`Invoke-WebRequest` 280s 超时只拿到 24.1MB 截断 zip（中央目录缺失，`Expand-Archive` 报「找不到中央目录结尾记录」）；`curl` 重试后仍只有 ~11KB/s。解法——curl 多路重试 + ghproxy 镜像并行，先到先用（记录见 devlog 里程碑）。教训：国内拉 GitHub 大包要预留镜像/重试，zip 完整性必须用「能解包」验证而非只看文件大小。
- **selftest 计时断言被波次污染**：现象——「卡片进入冷却」在 `run(8)` 后断言失败（冷却 7.5s 已被走完）；「该行僵尸清空」被 16s 后波次新怪干扰。解法——冷却断言移到种植当刻；僵尸用固定 id 追踪。教训：纯逻辑测试里「时间推进」与「波次事件」要隔离断言。

## 性能与兼容记录

- 入口体积：（拆分后填各文件之和）
- 帧率 / 内存基线：（待浏览器实测后填）
- 测试过的浏览器与设备：headless.mjs（Node 24 替身 DOM）；浏览器实测待填。

## 拆分记录（做了拆才写，没拆就删掉本节）

| 日期 | 从哪拆到哪 | 触发原因（行数 / 职责混杂 / 复用） | 模块边界 |
| --- | --- | --- | --- |
| 2026-12-19 18:56 | 脚手架即 `--split`：`js/main|state|render|input.js` + `css/main.css` | new-page.js 约定；预计引擎+渲染超单文件软上限 | 入口装配 / 状态 / 渲染 / 输入，另加 `js/engine.js`（纯逻辑锚点）、`js/sprites.js`、`js/audio.js`、`js/ui.js`、`js/config.js`（数据） |

## 提交历史

```bash
git log --date=format:'%Y-%m-%d %H:%M:%S' --format='%ad %h %s' -- examples/pvz/
```