# 天龙八部 · 像素江湖 · 开发过程

> 里程碑（做了什么 → 为什么 → 结果）、踩坑与解法、性能与兼容性记录。

## 里程碑

1. **脚手架 + 数据层 + 自检**：`tools/new-page.js tianlong-rpg --split` 建目录并追加注册条目；先写 `data/maps/story/state` 四份纯数据与纯逻辑，配 `tools/selftest.mjs`（52 断言）一次跑绿——地图矩形、实体落点、BFS 连通、战斗路径、存档往返全部在写渲染之前锁定。
2. **美术 + 渲染**：`sprites.js` 三张人物矩阵 × 调色板 + 代码绘制瓦片；`render.js` 地面层 + Y 排序 + 相机 + 战斗场景。2.5D 读感靠「高 sprite 超出瓦片 + 脚底排序 + 投影」。
3. **装配 + 输入 + 音效 + 样式**：`main.js` 场景机与事件回放；`input.js` Pointer Events 多点触控方向盘；`audio.js` 振荡器音效；`css/main.css` 横竖屏自适应 + 小屏紧凑 HUD。
4. **无头冒烟**：`tools/out/cdp-smoke.mjs`（CDP 驱动无头 Chrome）：选人 → 对话 → 地图 → 行走遇敌 → 战斗打到底 → 手机竖屏，7 断言 + 6 截图全绿、零 JS 错误。

## 踩坑与解法

- **`.overlay{display:flex}` 压过 UA 的 `[hidden]{display:none}`**：所有浮层（含 `#nocs` 失败面板）常显叠在一起，截图里满屏「无法启动」。加全局 `[hidden]{display:none!important}` 解决——DOM 断言查的是 `.hidden` 属性，查不出这类 CSS 覆盖，**必须看截图**。
- **CDP profile 磁盘缓存吃到旧 JS/CSS**：复用 `--user-data-dir` 时改了代码截图不变（sha 一致）。改为每次运行新 profile 目录。
- **无头 `confirm()` 阻塞**：上一轮留下的存档让「新的冒险」弹 confirm，无对话处理器 → 整页挂起。加 `Page.javascriptDialogOpening → handleJavaScriptDialog{accept:true}` + 运行前 `localStorage.clear()`。
- **触控模拟方法名**：`Input.setTouchEmulationEnabled` 不存在（静默失败），应为 `Emulation.setTouchEmulationEnabled`；且 app 的触控类只在 boot/resize 评估——脚本里补一次 `dispatchEvent(resize)` 才命中重评估路径（真机 boot 即有触屏，不受影响）。
- **selftest 抓出的手误**：第 1 章 r7 左段少一字符（25 长）；第 5 章宝箱落在树上；测试用例自身坐标错两处（栅栏在 x=3、Boss 触发用例忘了切章）。BFS 连通断言是地图手改的安全网。
- **高物底下黑方块**：地面层只画 `flat` 瓦片，树/岩/建筑所在格 `flat` 查不到直接 `continue` → 透明洞露画布黑底。补「高物/建筑底下先铺草地」。
- **HUD 与返回角标重叠 / 小屏横向溢出**：角标 ~98px 宽压住章节名 → HUD `padding-left:112px`；390px 屏血条被裁 → `max-width:520px` 紧凑档（条 56px、字号降档、角标收窄）。
- **战斗场景下方向盘「消失」**：并非 bug——战斗时 `controls` 本就隐藏；手机阶段截图改在回地图后取，断言 `display:flex` 通过。

## 性能与兼容性

- 单 rAF 全量重绘：视口 ~25×15 瓦片 + 排序 sprite（≤40 项）+ 战斗 sprite，无脏矩形/离屏缓存——headless 与真机桌面均流畅；瓶颈不在 CPU，不做优化（同 xiyouji-flyer 的取舍）。
- 兼容性：ES module（HTTP only）、Pointer Events、Web Audio（首次手势解锁）、localStorage（try/catch 降级）、`100dvh` + `env(safe-area-inset-*)`、`matchMedia` 触控探测（boot + resize 重评估）。
- 无头验证产物在 `tools/out/`（`.gitignore` 不入库）：`cdp-smoke.mjs` + 标题/选人/对话/地图/行走/战斗后/手机竖屏截图。

## 待办 / 后续可改

- 考据修订：按 `docs/design.md` §8 清单对照原著改 `※` 处（纯字符串）。
- 真机验收：手机横竖屏手感、多点触控同按、安全区留白。
- 可选加料（刻意未做）：BGM  pentatonic 循环、Boss 战 B 格、等距视角、多结局。