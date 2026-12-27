# 🛩️ Skyflight · 四季自由飞行

> Three.js 6 km 自由飞行：雪山大河、城市乡镇、春夏秋冬四季实时切换；12 个光环航线计圈，键鼠 / 触屏 / 手柄三操控。免编译部署版（无打包，ES module + 本地化 three r160）。

| 字段 | 值 |
| --- | --- |
| 分类 | 游戏（`game`） |
| 状态 | `stable` |
| 标签 | `threejs` `3d` `flight` `四季` `gamepad` `移动端` `触控` |
| 入口 | `examples/skyflight/index.html`（已拆 `js/` + `css/`；three r160 在全站共享 `assets/vendor/three/r160/`） |
| 创建 / 更新 | 2026-12-27 19:57:00 |
| 注册页 | `registry.json` 中 `url = "examples/skyflight/index.html"` |

## 打开方式

```bash
node server.js                                   # 站点根目录，监听 39977
# 浏览器打开 http://localhost:39977/examples/skyflight/
```

ES module 与 fetch 资源需要 HTTP，`file://` 直打开无效。

## 玩法

- **操控**：键鼠（WASD + Space/C 升降 + Shift 加速 + 鼠标环顾）、触屏（虚拟摇杆 + 拖动环顾 + 升降/加速/暂停/切季按钮）、手柄（左摇杆移动 / 右摇杆环顾 / 十字键升降 / RT 加速 / LB·RB 切季 / A 开始 / Start 暂停）。
- **四季**：`1-4` 或 `T` 自动轮换（键盘）；`LB/RB`（手柄）；「季」按钮（触屏）——草色 / 雪线 / 水色 / 天空 / 飘雪 2.5 s 插值联动。
- **玩法**：穿过 12 个金色光环完赛计时，最佳成绩存 localStorage。

## 实现概要

| 文件 | 职责 |
| --- | --- |
| `index.html` | 骨架 + 返回门户链接 + import map（指向 `../../assets/vendor/three/r160/` 本地化 three）+ 模块入口 |
| `js/main.js` | 地形 / 水 / 天空 / 四季 / 飞行 / 光环 / HUD / 三操控，单文件源码 |
| `css/main.css` | HUD 与浮层样式 |
| `../../assets/vendor/three/r160/` | three.module.js r160 + GLTFLoader + BufferGeometryUtils（MIT，全站共享登记） |
| `assets/` | Blender 4.5 无头生成：heightmap.png、4 个 GLB 资产库、layout.json |

地形为 512² 高度场（16-bit 拆 PNG 双字节）双线性采样 256² 网格；约 3600 个实例化植被/建筑（60 draw call）；四季参数插值重染顶点色。

## 已知限制

- 建筑/树木无碰撞（仅地形碰撞）；世界边缘以海面收尾。
- 音频为 WebAudio 合成；真机手柄/触屏未实测（CDP 模拟验证）。
