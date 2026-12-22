# 🚙 3D 四驱越野拉力

> Three.js 实景四驱越野拉力：沙漠戈壁、森林草地、城市公路三场景，CC0 实拍 PBR 贴图 + 程序化地形，检查点计时圈速，键鼠触屏双操控。

| 字段 | 值 |
| --- | --- |
| 分类 | 游戏（`game`） |
| 状态 | `experimental` |
| 标签 | `#threejs` `#3d` `#racing` `#越野` `#赛车` `#移动端` `#触控` |
| 入口 | `examples/offroad-rally-3d/index.html`（已拆分 `js/` + `css/`） |
| 创建 / 更新 | 2026-12-22 23:13:38 / 2026-12-22 23:36:00 |
| 注册项 | `registry.json` 中 `url = "examples/offroad-rally-3d/index.html"` |

## 打开方式

```bash
node server.js                                  # 站点根目录，监听 0.0.0.0:39977
# 浏览器打开 http://localhost:39977/examples/offroad-rally-3d/
node examples/offroad-rally-3d/tools/smoke.mjs    # 纯逻辑校验（44 项断言，不开浏览器）
node examples/offroad-rally-3d/tools/headless.mjs # CDP 无头校验（先起 server.js）
node examples/offroad-rally-3d/tools/shot.mjs     # 截图复核 → tools/out/*.png（先起 server.js）
```

ES module + 贴图加载都需要 HTTP：`file://` 直开打不开（站内通病，非本页新增）。

## 玩法 / 用法

- **菜单**：三张场景卡（沙漠戈壁 🏜️ / 森林草地 🌲 / 城市公路 🏙️），卡上显示本机最佳圈速；底部画质三档（低/中/高，桌面默认中、触屏默认低）。
- **比赛**：点卡片 → 3-2-1-GO 倒计时 → 沿赛道带按序通过检查点门架，**每场 2 圈**；过门有音效与「门 n/N」计数，过终点线计一圈。
- **完赛面板**：总用时、每圈用时、本场景最佳圈速；刷新纪录有「新纪录!」标记，存 `localStorage`（键 `offroad4x4.best.v1`，隐私模式下降级为内存记录）。
- **键鼠**：`W/↑` 油门 · `S/↓` 刹车（低速时变倒车）· `A/D/←/→` 转向 · `Space` 手刹漂移 · `R` 复位到下一个门 · `P/Esc` 暂停。
- **触屏**：左半屏按住拖拽 = 虚拟摇杆转向；右下「油 / 刹」两个 76px 圆钮；支持多点同时按。
- **手柄**：左摇杆 / 十字键转向 · `RT` 油门 · `LT` 刹车（低速变倒车）· `RB` 手刹漂移 · `X` 复位 · `Start` 暂停；摇杆死区 0.18，与键鼠/触控取并集不冲突。需安全上下文（`localhost` / https），局域网 http 下浏览器不给 Gamepad API（静默跳过，键鼠触控照常）。
- **手感**：沥青/赛道带抓地最高，离路按场景系数降速（沙漠 0.72 / 森林 0.84 / 城市路外 0.82）；手刹大幅降侧向握力产生漂移；坡道有上下坡分量；出界软夹回地形边。
- **画质**：fps 连续 3 s 低于 45 自动降一档；HUD 右上「画质」按钮手动循环三档（dpr / 阴影 / 阴影贴图尺寸即时生效；道具密度下次进场景生效）。

## 实现概览

| 文件 | 职责 |
| --- | --- |
| `index.html` | 骨架 + 返回门户链接 + vendor three 引入 + 模块入口 |
| `js/config.js` | 单一数据源：`TERRAIN / PHYS / QUALITY / BUDGET / SAVE_KEY / BIOMES`（三场景种子、样条、噪声、天空、地表系数、道具数） |
| `js/track.js` | **纯逻辑（ENGINE 段）**：种子随机、值噪声/fbm、闭合 Catmull-Rom 样条、检查点、`heightAt`（赛道走廊压平）、`surfaceAt`、`gradAlong` |
| `js/physics.js` | **纯逻辑（ENGINE 段）**：比赛状态机 `menu→countdown→racing→finished`、街机车辆模型（目标速度逼近 / 偏航 / 侧向握力 / 坡度 / 手刹漂移）、按序检查点与计圈、出界夹回、NaN 守卫 |
| `js/textures.js` | CC0 贴图加载（`data/tex/`，6 包）+ 任一张失败整包落回 Canvas2D 程序化；天空/尘埃/格子/窗格工厂 |
| `js/scenes.js` | 三场景装配：地形网格（顶点色 ramp）、赛道/人行道条带、门架+起点拱门、InstancedMesh 道具、天空穹顶、太阳/半球光 |
| `js/car.js` | 四驱越野皮卡/巴吉车模（轮廓挤出+玻璃+镀铬+emissive 灯）、四轮悬挂视觉、世界空间尘埃粒子（ShaderMaterial） |
| `js/audio.js` | WebAudio 合成：引擎（锯齿波+低通随转速）、过门 blip、倒计时 beep、完赛和弦；零音频文件 |
| `js/input.js` | 键盘 + 触控（摇杆/ pedals，pointerId 多点映射），只产出意图对象 |
| `js/hud.js` | DOM 覆盖层：loading / 失败面板 / 菜单 / 倒计时 / HUD / 暂停 / 完赛 |
| `js/main.js` | 装配：探测 → renderer（sRGB+ACES+PCFSoft）→ PMREM 环境 → 场景生命周期 → 主循环 → 追车相机 → fps 哨兵；上下文丢失/恢复处理 |
| `tools/smoke.mjs` `tools/headless.mjs` `tools/shot.mjs` | 校验链：纯逻辑 44 项 / CDP 真浏览器 9 项 / 截图复核 |

关键约定：

- **同源高度场**：地形网格、赛道条带、车辆悬挂、物理坡度全部走 `track.heightAt`，改地形只改 `config` 一处。
- **UV 统一**：地形 PlaneGeometry uv 0..1 × `repeat R`（R = TERRAIN.size / 14）= 14 m 平铺；条带几何 uv = 米 / (tileW × R)（tileW 默认 8 m），采样后同为「米 / 周期」——条带若忘除 R 会被再乘一次，平铺缩成 0.4 m 糊面（devlog 踩坑 11）。
- **r128 口径**：`outputEncoding = sRGBEncoding`（无 `.colorSpace`）；`roughnessMap` 读 G 通道、`material.roughness = 1` 由贴图调制；法线用 GL/Y+（`nor_gl`）。

## 依赖

- **Three.js r128**（本地化）：`../../assets/vendor/three/r128/three.min.js`，登记见 `assets/vendor/README.md`。
- **CC0 贴图 6 包 / 18 张 / 19.9 MB**：`data/tex/`（Poly Haven，CC0），逐张 SHA-256 与来源见 [docs/assets.md](docs/assets.md)；加载失败自动落回程序化贴图。
- 其余素材全程序化（天空/尘埃/格子/窗格/音效），零二进制文件。
- 运行时特性：WebGL、DOM HUD、pointer 多点触控、Web Audio、localStorage。

## 已知问题与限制

- **SwiftShader / 无头环境**会在启动 ~0.4 s 丢一次 WebGL 上下文并自动恢复（three `onContextRestore` 重建）；恢复后覆盖层按当前阶段回位、PMREM 重烘。真实 GPU 浏览器预计不触发。
- **道具密度 `propK` 只在装配时生效**：运行中切画质档，dpr/阴影即时变，道具数量下次进场景才变（`js/main.js setQuality` 有 `shortcut:` 注释）。
- **无 2D 降级视图**：3D 驾驶是核心玩法，无 WebGL 给失败面板（先例：`forbidden-city`）。
- 车模为程序化拼装的**风格化写实**（轮廓挤出+PBR 材质+环境反射），非扫描级资产；尘埃为点精灵近似。
- 无 AI 对手 / 小地图 / 昼夜天气（范围外，见 docs/design.md「关键取舍」）。

## 开发文档

- [docs/design.md](docs/design.md) —— 需求与设计：玩法/交互、数据与算法、渲染与 UI、关键取舍
- [docs/devlog.md](docs/devlog.md) —— 开发过程：里程碑、踩坑与解法、性能与兼容性记录
- [docs/assets.md](docs/assets.md) —— 素材台账：CC0 贴图登记（SHA-256/来源）+ 程序化素材表 + 预算

## 改这份页面时

- 改标题/简介/分类/标签/状态：只改 `registry.json` 对应条目，首页刷新即生效。
- 改场景手感/地形：只改 `js/config.js` 的 `BIOMES` 条目（样条、噪声、系数、道具数同源派生）。
- 新增贴图包：走 `docs/assets.md` §3 流程（CC0 → 下载 → 登记 SHA-256 → `textures.js TEX_DEFS` 加引用）。
- 返回门户写 `href="/"`；共享资源 `../../assets/...`；页面自身 `./js/... ./css/...`；页面目录自包含。
- 校验链：`smoke.mjs`（逻辑+预算+源码钉测）→ `headless.mjs`（真浏览器）→ `shot.mjs`（构图复核）。