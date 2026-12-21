# ⚔️ 天龙八部 · 像素江湖

> 2.5D 像素风单机 RPG：段誉 / 虚竹 / 乔峰三主角任选，走无量山 → 少林 → 聚贤庄 → 曼陀山庄 → 少室山五章，回合制战斗 + 升级学招 + 铺子置装，localStorage 本机存档，桌面与手机浏览器都能玩。

| 字段 | 值 |
| --- | --- |
| 分类 | 游戏（`game`） |
| 状态 | `experimental`（改稳定只改 `registry.json`） |
| 标签 | `#game` `#canvas` `#rpg` `#pixel` `#mobile` `#金庸` |
| 入口 | `examples/tianlong-rpg/index.html` |
| 创建 / 更新 | 2026-12-21 21:37:57 / 2026-12-21 21:37:57 |
| 注册项 | `registry.json` 中 `url = "examples/tianlong-rpg/index.html"` |

> 本文件由 `tools/new-page.js` 从 `examples/template/` 生成后补全。
> 页面目录固定为：`index.html` + `README.md` + `docs/design.md` + `docs/devlog.md`，按需再加 `js/`、`css/`、`data/`、`tools/`。

## 打开方式

```bash
node server.js                                # 站点根目录执行，监听 0.0.0.0:39977（含局域网地址）
# 浏览器打开 http://localhost:39977/examples/tianlong-rpg/
```

拆分过代码（`type="module"`）的页面**必须**经 HTTP 访问（ES module 在 `file://` 下受 CORS 限制）；
手机真机玩：同一局域网访问 `http://<电脑IP>:39977/examples/tianlong-rpg/`。

## 玩法 / 用法

- **选人**：标题页「新的冒险」→ 三主角任选（段誉·续航多段 / 虚竹·厚重恢复 / 乔峰·刚猛爆发），基础属性、每级成长、招式组、形象各不相同；另两位在剧情里被点名。
- **探索**：顶视像素地图（2.5D = Y 轴深度排序 + 高 sprite 遮挡）。方向盘 / WASD 走路；靠近 NPC 按 A（或点它）对话；**铺子**买兵器/衣物/靴履与药品；**客栈**免费回满 + 存档；踩上**宝箱**自动开；地图上有随机遇敌（实体与出生点周围 5×5 格内安全）。
- **战斗**：回合制 1v1。菜单：攻击 / 招式 / 物品 / 逃跑（Boss 战退不了）。招式耗内力，Lv3/7/12 各解锁一招；升级全回复并弹面板。伤害 = `max(1, (攻·倍率 − 防·0.6) · rand(0.9~1.1))`，暴击 10%×1.5。
- **章节**：每章一个关主（Boss）拦路——临近强制开战；胜后对话过场，走到山顶**牌坊**进下一章；关主未除时踩牌坊只给提示。五章打完出结局 + 战报（等级/胜场/余钱）。
- **败北**：回本章起点满血复活，**不掉级不扣钱**（单机体验友好）。
- **存档**：进章 / 战斗结算 / 购物 / 宝箱 / 客栈自动写 `localStorage['tianlongRpg.v1']`；刷新后标题页「继续游戏」。隐私模式写不进时降级为无存档游玩。
- **按键**：`WASD/方向键` 移动 · `Z/回车/空格` 确认·对话 · `X/Esc` 取消·菜单 · `M` 菜单 · 战斗中 `1~4` 快捷出招。
- **触屏**：左下方向盘 + 右下 A/B（多点触控，方向盘与 A 可同按）；轻点画布 = A；对话框点按继续；战斗菜单点按。

## 实现概览

| 文件 | 职责 |
| --- | --- |
| `index.html` | 骨架、首屏关键样式、全部 DOM UI 容器（HUD/对话盒/战斗菜单/方向盘/浮层） |
| `css/main.css` | 布局与组件样式：横竖屏自适应、触控控件、浮层、浮动数字、小屏紧凑 HUD |
| `js/main.js` | 装配：场景状态机、rAF 主循环、对话/战斗事件逐条播放、存档编排、触控探测 |
| `js/state.js` | 纯逻辑状态机（`ENGINE-START/END` 锚点）：成长/伤害/回合结算/遇敌/存档往返，rng 可注入 |
| `js/data.js` | 数值即审阅入口：角色成长表、招式、物品、装备、敌人、遇敌表、经验曲线、伤害公式 |
| `js/maps.js` | 5 张 26×17 地图（字符串行 = 瓦片）+ 瓦片表 + 实体摆放（NPC/铺子/客栈/宝箱/关主/牌坊） |
| `js/story.js` | 剧情文本：NPC 对话、章节开场/Boss 前后/过场/结局；`byChar` 按主角变体句 |
| `js/sprites.js` | 程序化像素美术：3 张人物矩阵 × 调色板换色；瓦片代码绘制；启动烘焙离屏 canvas |
| `js/render.js` | Canvas 渲染：地面层 + Y 排序层 + 相机 + 战斗场景 + 震屏/闪白；DOM 浮标坐标换算 |
| `js/input.js` | 键盘 + 触控方向盘/A/B（Pointer Events 按 pointerId，多点触控、blur 兜底） |
| `js/audio.js` | WebAudio 程序化音效（振荡器 + 包络），首次手势解锁，静音可持久化 |
| `tools/selftest.mjs` | 纯逻辑自检：`node examples/tianlong-rpg/tools/selftest.mjs`（52 断言） |
| `tools/out/` | 一次性 CDP 冒烟脚本与截图（`.gitignore`，不入库） |
| `package.json` | 仅标 `{"type":"module"}`，让 selftest 直接 import `../js/*.js` |

- 状态机纯函数式推进，UI 只播事件与重绘；`rng` 注入后定种子可复现整局（selftest 用）。
- 渲染为单 rAF 全量重绘（视口内 ~25×15 瓦片 + 排序 sprite），无脏矩形优化——量级可接受，瓶颈不在 CPU。
- 素材零文件：人物/敌人/瓦片全部代码生成（矩阵 + 调色板 + 像素圆），音效振荡器合成。

## 依赖

- **无外部依赖**：原生 HTML/CSS/JS，零构建、零 npm 包、零图片/音频/字体文件。
- 运行时特性：Canvas 2D、ES module、Pointer Events、Web Audio、localStorage、`100dvh` / `env(safe-area-inset-*)`、`matchMedia`。
- 无 Canvas 2D / 模块加载失败时显示可读的「无法启动」面板（`#nocs`），不白屏。

## 已知问题与限制

- 必须经 `node server.js` 走 HTTP 访问（ES module 限制），`file://` 直开白屏。
- 人名/招式名凭原著记忆暂定，带 `※` 标记者待对照原著修订——**只改 `js/data.js` / `js/story.js` / `js/maps.js` 的字符串**，不动逻辑（考据清单见 `docs/design.md` §8）。
- 战斗为 1v1 回合制（刻意不做组队/动作/多段 AI）；无 BGM（仅程序化音效 + 静音开关）。
- 手机真机手感（多点触控、横屏叠键、安全区）待用户局域网设备确认；无头 CDP 已验证布局与逻辑。
- 无头验证脚本与截图在 `tools/out/`（不入库）：`cdp-smoke.mjs` 需先起 server，产物含标题/选人/对话/地图/战斗/手机竖屏截图。

## 开发文档

- [docs/design.md](docs/design.md) —— 需求与设计：玩法/交互设计、数据与算法、渲染与 UI、关键取舍、考据清单
- [docs/devlog.md](docs/devlog.md) —— 开发过程：里程碑、踩坑与解法、性能与兼容性记录

## 改这份页面时

- 改标题/简介/分类/标签/状态/置顶：只改 `registry.json` 对应条目，首页刷新即生效（`url` 是去重键）。
- 改平衡/数值：`js/data.js`（成长、招式、敌人、价格、曲线）；改剧情文案：`js/story.js`；改地图/实体落点：`js/maps.js`——三者都是纯数据，改完跑 `tools/selftest.mjs` 校验矩形/落点/连通/引用。
- 返回门户写 `href="/"`；引用顶级共享资源写 `../../assets/...`；页面自身文件写 `./js/...`、`./css/...`。
- 页面目录彼此自包含：除顶级 `assets/` 外不引用其它页面目录的文件。
- 超过软上限（单文件 ~1200 行 / 单模块 ~800 行）就拆分，并在 `docs/devlog.md` 记一笔。