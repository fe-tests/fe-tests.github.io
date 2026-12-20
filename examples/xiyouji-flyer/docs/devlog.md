# 西游记·筋斗云飞行器 · 开发过程记录

> 约定：每完成一个阶段追加一条「做了什么 → 为什么 → 结果」；踩坑与解法单独成条，便于日后复用。
> 设计变更只改 [design.md](design.md)，这里记流水；两边都写清日期。

## 里程碑

| 日期 | 做了什么 | 为什么 | 结果 |
| --- | --- | --- | --- |
| 2026-12-20 18:04:57 | 用 `tools/new-page.js` 创建页面目录（`index.html` + `README.md` + `docs/`） | 建立符合规范的骨架 | 页面可访问，注册表已追加条目 |
| 2026-12-20 18:2x | 修正 `js/nodes.js` 数据：82 特殊 + 18 普通 → 19 普通 + 81 特殊（97 晒经石 S→P，修 96 标题错字） | 注释与 META 声称 19+81 八十一难，数据必须自洽 | grep 复核 81 个 S、29 道问答 |
| 2026-12-20 18:3x | 完整实现：layout/state/art/render/ui/input/main 七模块 + `css/main.css` 打印满版 + `tools/selftest.mjs` | 核心玩法与 A4 打印一次做完 | 自检 29/29 通过；无头截图目检棋盘满版（`tools/out/screen.png`） |
| 2026-12-20 18:5x | 打印链路验证：`?print=1` DOM 满屏形态 + `@page`/`@media print` 297×210mm `!important` 复核 | 无头 Chrome 落盘被沙箱拒，PDF 拿不到，改验证机制本身 | 打印态类名、位图切换（`beforeprint`）、mm 尺寸全部确认 |
| 2026-12-20 19:1x | 修用户反馈「打印空白」：`setPrintResolution(true)` 改尺寸后**同步重绘**；打印加第 2 页规则说明（`template#rulesTpl` 单一来源 → 规则弹窗 + `#rulesprint`）；图例右端加两枚可剪棋子 | 打印快照不等下一帧 rAF，画布被改尺寸清空即空白；说明要能看也能印 | CDP 验证：printToPDF 2 页、MediaBox 841.9×595pt（A4 横向）、内嵌位图 100 个；打印媒体截图目检两页均满版 |
| 2026-12-20 19:2x | 修用户反馈「前进后退标记不清晰」：顺风/受阻瓦片右上角加白字色底角标「进 +2 / 退 −1」 | 原先只靠圈色区分，彩打/灰打/远看都认不出 | CDP 重捕目检：角标在 1123px 宽截图里已可辨，A4 实际尺寸 ≈ 6.8pt 粗体 |
| 2026-12-20 19:2x | 三改：① 顺风/受阻幅度随剧情轻重（`B(n)` 2~4 / `D(n)` 1~3，角标改纯符号「+2 / −3」）；② 问答 29 题改**降妖猜拳**（胜 +1 负 −1 平不变，打印版喊「三二一」同时出）；③ 规则/图例/快捷键/自检同步 | 问答纸面版要大人念题裁定、数据量大；猜拳两版同机制零数据 | 自检 37/37 通过；CDP 重捕：2 页 PDF、角标纯符号、图例「猜拳 · 胜 +1 / 负 −1」、第 2 页规则含新幅度 |
| 2026-12-20 19:3x | 规则文案澄清：得宝/休整「功德 +1」补注回合含义（荣誉分；加完照旧换人，不多掷不停轮），rulesTpl / README / design 三处同步 | 家长读规则会问「+1 是再来一次还是停一次」——代码里是 `event → next()` 换人，文案没写 | 弹窗与打印第 2 页同文案；纯文案无逻辑改动 |
| 2026-12-20 19:4x | 新增 🎲 再掷效果：自猜拳分出 9 处（21/30/36/44/54/65/72/79/88），猜拳 29→20；`next()` 认 `extraRoll` 不换人；图例加第 7 槽（slot 400→340 让位右端棋子） | 猜拳位太密、打断节奏；用户要求「再掷一次」奖励 | 自检 40/40；CDP 目检：🎲 角标 + 青圈 9 处、图例 7 项不压棋子 |
| 2026-12-20 19:4x | 规则第 2 页扩为五节（准备与流程 / 七种格子 / 功德与胜负 / 两版差异 / 亲子贴士），rulesTpl 仍单一来源；打印节奏收紧（12pt / 行高 1.6 / 节距 3mm） | 用户：篇幅充足可以更详细；旧版 8 条平铺且初版扩写后溢出第 3 页 | printToPDF 回 2 页、双栏排满目检通过 |

## 踩坑与解法

- **现象**：`--headless=new --virtual-time-budget=5000 --screenshot/--print-to-pdf` 对本站页面必挂起，`about:blank` 却正常。**根因**：`main.js` 的 rAF 循环永不停，虚拟时间永远不空闲，budget 到点也退不出。**解法**：无头验证去掉 `--virtual-time-budget`（真时间下 screenshot/print-to-pdf 秒出）。**影响面**：仅开发期验证命令；页面本身在真实浏览器不受影响。
- **现象**：无头 Chrome 写 `screenshot.png` / `output.pdf` 报「拒绝访问 (0x5)」，连 %TEMP% 也不行，而 PowerShell 重定向同目录正常。**根因**：沙箱受限令牌作用于 chrome.exe 子进程，D: 与 TEMP 均拒写。**解法**：放弃无头落盘，打印形态改用 `--headless --dump-dom` 看 DOM（`body.print-mode`、canvas 属性）+ 目检一次性 `--screenshot`（无 budget 时成功过）+ 复核打印 CSS。**影响面**：CI 里若要出 PDF 需放宽 chrome 写权限。
- **现象**：`--screenshot=path` / `--print-to-pdf=path` 带值形式在本机 Chrome 报「Multiple targets are not supported in headless mode」。**解法**：用无值形式 + 工作目录决定落盘文件名（能写盘时）。**影响面**：仅本机验证脚本。
- **现象**：初版 `nodes.js` 特殊格 82 个、普通 18 个，与 META「19+81」矛盾。**根因**：逐集手写时把「晒经石」也算了一难。**解法**：97 降为普通格；以 `state.nodes` 过滤计数做自检断言。**影响面**：问答/事件卡数量随之定型为 29 题。
- **坐标系**：逻辑单位恒为 2970×2100（0.1mm），屏幕模式 `canvas.width = cssW × dpr` 后用 `k = canvas.width / PAGE.w` 一次性 `setTransform`，美术代码只写逻辑单位；打印模式位图直接 2970×2100、CSS 交 `@media print` 的 mm `!important`，两条路径共用同一套绘制代码。
- **现象**：用户真机打印全空白（屏幕看棋盘正常）。**根因**：`canvas.width = …` 会清空位图，重绘排在下一个 rAF；Chrome 打印快照在 `beforeprint` 同一任务内取画布，拿到的就是空位图。**解法**：`setPrintResolution(true)` 里 resize 后立即用缓存的 `lastState` 同步重绘。**影响面**：仅打印/`?print=1` 路径；验证用 `tools/out/cdp-check.mjs`（CDP `Page.printToPDF`，node 落盘绕开 chrome 写盘沙箱限制）。
- **验证坑**：`tools/out/cdp-check.mjs` 复用 `--user-data-dir` 会吃 HTTP 缓存——改完 JS **或 CSS** 后 PDF 字节数一模一样；跑前删 profile 目录（或脚本里加 `Network.setCacheDisabled`）。URL 上的 `?_=` 只 bust 文档本身，bust 不了 `<link>`/模块请求。
- **现象**：旧问答角标写「对 +2 / 错 −1」但 `answer()` 实际只动位置不动功德，图例/规则/代码三处说法打架。**根因**：标签文案与结算逻辑分两个时代写的，没人拿自检对过。**解法**：改猜拳时把角标/图例/规则/`EFFECT_INFO`/自检断言一次对齐，并给幅度加区间断言（boost ∈ 2~4、drag ∈ −1~−3）。**影响面**：纯文案+数据；提醒以后改效果数值必须同步改 `EFFECT_INFO` 与 rulesTpl。

## 性能与兼容性记录

- 入口体积：`js/ + css/ + index.html` 合计约 52.5 KB（最大 `js/art.js` 15.0 KB / 385 行），无第三方资源。
- 帧率 / 内存基线：桌面 Chrome 无头与有头均整板重绘不掉帧（100 格程序化绘制 ≈ 每帧数百 path）；未测移动端。
- 测试过的浏览器与设备：Chrome（无头 dump-dom / screenshot、有头目检）；其它浏览器未实测，Canvas 2D 与 `mm` 打印单位均为标准特性。

## 拆分记录（做了拆分才写，没拆就删掉本节）

| 日期 | 从哪拆到哪 | 触发原因（行数 / 职责混杂 / 复用） | 模块边界 |
| --- | --- | --- | --- |
| 2026-12-20 18:3x | 单文件 → `js/` 八模块 | 数据(129)/美术(385)/状态(139)/渲染/交互/UI 职责各异 | `nodes.js` 纯数据；`layout.js` 纯常量；`state.js` 纯状态机（rng 注入）；`art.js` 只读状态画；`render.js` 只管尺寸变换；`ui.js` 只管 DOM；`input.js` 只管键盘；`main.js` 装配 |

## 提交历史

本页由脚手架创建于 2026-12-20 18:04:57。提交记录用下面命令自查并择要粘贴到里程碑表：

```bash
git log --date=format:'%Y-%m-%d %H:%M:%S' --format='%ad %h %s' -- examples/xiyouji-flyer/
```
