# 3D 四驱越野拉力 · 开发过程记录

> 里程碑：做了什么 → 为什么 → 结果。踩坑与解法、性能与兼容性记录附后。

## 里程碑

| # | 日期 | 做了什么 | 结果 |
| --- | --- | --- | --- |
| M1 | 2026-12-22 | 脚手架 `new-page.js --split` 建目录 + 注册条目；读仓库规范（页面目录/vendor 登记/降级要求/`forbidden-city` 先例） | 目录与注册表就位 |
| M2 | 2026-12-22 | 素材策略定为 **CC0 为主 + 程序化兜底**（用户要求精细化贴图）；Poly Haven API 选 6 包，`curl` 下载 18 张（字节数 + JPEG 魔数 + SHA-256 三校验），登记 `docs/assets.md` | 19.9 MB 入库，台账齐 |
| M3 | 2026-12-22 | 纯逻辑 `config/track/physics`（ENGINE 段）+ `tools/smoke.mjs` | smoke 44 项全绿 |
| M4 | 2026-12-22 | `textures.js`（加载 + 兜底 + 天空/尘埃/格子/窗格工厂）、`scenes.js` 三场景装配 | 三场景可渲染 |
| M5 | 2026-12-22 | `car.js` 车模 + 悬挂 + 尘埃粒子；追车相机；PMREM 环境反射 | 车模与反射成立 |
| M6 | 2026-12-22 | `input/hud/audio` + 菜单/倒计时/完赛流 + 画质档 + fps 哨兵 | 完整玩法闭环 |
| M7 | 2026-12-22 | 校验链 `headless.mjs`（CDP 9 项）/ `shot.mjs`（4 图）；截图复核三场景构图；文档/登记表/manifest | headless 全绿，构图复核通过 |
| M8 | 2026-12-23 | 用户报「启动中挡死」修复（菜单态收起 loading）+ 手柄支持（Gamepad API 标准映射，意图取并集） | headless 10 项全绿；smoke 46 项 |

## 踩坑与解法

1. **出生点即 0 号门**：`createRace` 把车放在 gates[0] 上，若 `cp` 从 0 起算，起步第一帧就「过门」，圈时少算终点线 crossing。→ `cp` 从 1 起算；smoke 钉测。
2. **smoke 假赛道门同点**：直线假赛道 4 门全放在原点 → 车 3 步「过完」直接完赛；门放 5000 m 外又让**出生点**出界被夹回。→ 0 号门在原点作出生点（cp 从 1 起算不计），其余门放远。
3. **ShaderMaterial uniform 必须显式声明**：尘埃粒子 vertex shader 用了 `px` 但只在 uniforms 对象里给了值，GLSL 报 `'px': undeclared identifier`（SwiftShader 下直接编译失败进 console error）。→ shader 源码补 `uniform float px;`。
4. **`frames` 计数漏了空场景分支**：菜单期 `cur = null` 走 early-return 分支，帧计数恒 0，headless「帧推进」误报。→ 两个 render 分支都自增。
5. **SwiftShader 启动丢上下文**：无头软件 GL 在 boot ~0.4 s 丢一次 WebGL 上下文、~1.5 s 自动恢复（three `onContextRestore` 重建 GL 状态）。第一版 `contextlost` 用失败面板盖住一切，恢复后只收面板**不回位覆盖层** → 菜单黑屏。→ `contextrestored` 里按当前阶段回位（菜单/HUD）+ PMREM 重烘（渲染目标恢复后是空的）；headless/shot 改断言「帧持续推进 + 失败面板隐藏」。
6. **本机 `chrome --version` 会拉起浏览器**：探针脚本里 `execSync(chrome --version)` 直接挂死 120 s。→ 探针删掉版本行；教训：无头脚本里别信「version 即时返回」。
7. **PowerShell 逗号数组吃参数**：`--tags=threejs,3d,…` 未加引号被 PS 拆成数组，注册表 tags 里 `3d` 变成 `3`。→ 直接修 `registry.json`；后续带逗号的参数一律加引号。
8. **返回按钮被菜单盖住**：`.orc-back` z-index 60 < 菜单 70，菜单态点不到「返回首页」。→ 提到 85（高于菜单/加载，低于失败面板 90）。
9. **菜单态 loading 不收起（用户报「启动中挡死」）**：`loaded()` 只在 `startScene` 里调用，boot 显示菜单后 loading（z 80）压住菜单（z 70）吃点击。headless 的截图「正常」是假象——SwiftShader 启动丢上下文经 `failPanel` 顺手藏了 loading，真浏览器不丢就露馅。→ boot 里 `showMenu` 后补 `hud.loaded()`；headless 加「菜单态 loading 已收起」断言。教训：**覆盖层显隐要以用户路径为准逐态过一遍，别让无头环境的副作用掩盖主路径**。

## 性能与兼容性记录

- **drawCalls**（headless，起点机位）：33（SwiftShader）；道具全 InstancedMesh，三场景实例 148~326。
- **显存估算**（docs/assets.md §1）：单场景 ≤ 67 MB（沙漠），≤ 128 MB 预算。
- **地形构建**：161² 顶点 × `heightAt`（24 m 粗网格距离查询）≈ 百毫秒级，带进度面板。
- **移动端**：触屏默认低档（dpr 1.0 / 无阴影 / propK 0.55）；fps 哨兵 3 s < 45 自动降档。
- **r128 口径**：`sRGBEncoding`（非 `.colorSpace`）、`roughnessMap` 读 G、法线 GL/Y+；`PMREMGenerator` 可用但恢复后需重烘。
- **校验链耗时**：smoke ≈ 1 s；headless ≈ 25 s；shot ≈ 60 s（均含 SwiftShader 软件渲染）。