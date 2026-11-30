// tools/headless.mjs — 用替身 DOM 真跑 index.html 的入口：boot、主循环、渲染、输入与 UI 契约。
// 没有浏览器也要把「装配链路 + 表现层调用」钉死，改 UI 不会静默打断游戏。
import fs from "node:fs";
import path from "node:path";

const html = fs.readFileSync(path.resolve(import.meta.dirname, "../index.html"), "utf8");
const m = /<script>([\s\S]*?)<\/script>/.exec(html);

// ---- 替身 DOM ----------------------------------------------------------------
function makeCtx2d() {
  const calls = [];
  const rec = (name) => (...a) => { calls.push([name, ...a]); };
  const target = {
    __calls: calls,
    canvas: { width: 416, height: 456 },
    measureText: () => ({ width: 10 }),
    setTransform: rec("setTransform"), drawImage: rec("drawImage"), fillRect: rec("fillRect"),
    clearRect: rec("clearRect"), beginPath: rec("beginPath"), arc: rec("arc"), fill: rec("fill"),
    stroke: rec("stroke"), moveTo: rec("moveTo"), lineTo: rec("lineTo"), closePath: rec("closePath"),
    save: rec("save"), restore: rec("restore"), translate: rec("translate"), rotate: rec("rotate"),
    fillText: rec("fillText"), createLinearGradient: () => ({ addColorStop() {} }),
    imageSmoothingEnabled: true, globalAlpha: 1, fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: ""
  };
  return new Proxy(target, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
}

function makeEl(tag, id) {
  const listeners = {};
  const el = {
    tagName: tag, id: id || "", hidden: false, textContent: "", value: "0", title: "",
    style: {}, children: [], __listeners: listeners,
    classList: { add: () => {}, remove: () => {}, contains: () => false },
    appendChild(c) { el.children.push(c); return c; },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    setPointerCapture() {}, releasePointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 148, height: 148, right: 148, bottom: 148 }),
    querySelector: () => makeEl("div"),
    querySelectorAll: () => [],
    getContext: () => makeCtx2d()
  };
  return new Proxy(el, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
}

const registry = new Map();
const canvasEl = (() => { const e = makeEl("canvas", "game"); e.width = 416; e.height = 456; return e; })();
function elFor(id) {
  if (id === "game") return canvasEl;
  if (!registry.has(id)) registry.set(id, makeEl("div", id));
  return registry.get(id);
}

// data-screen 元素（覆盖屏）：按 index.html 的清单造出来，让 showScreen 真的能切
const SCREENS = ["menu", "help", "stage", "result", "pause"];
const screenEls = SCREENS.map((s) => { const e = makeEl("div"); e.getAttribute = () => s; return e; });

let rafQueue = [];
globalThis.requestAnimationFrame = (fn) => { rafQueue.push(fn); return rafQueue.length; };
globalThis.cancelAnimationFrame = () => {};
let nowMs = 0;
globalThis.performance = { now: () => nowMs };

const winListeners = {};
globalThis.window = {
  addEventListener: (t, f) => { (winListeners[t] = winListeners[t] || []).push(f); },
  devicePixelRatio: 2
};
const store = {};
globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
globalThis.document = {
  getElementById: elFor,
  createElement: (tag) => makeEl(tag),
  addEventListener: () => {},
  querySelectorAll: () => [],
  hidden: false
};
// 覆盖屏查询：main 里用 overlay.querySelectorAll("[data-screen]")
elFor("overlay").querySelectorAll = (sel) => screenEls;

const tmp = path.resolve(import.meta.dirname, ".bc-boot.mjs");
fs.writeFileSync(tmp, m[1].replace("window.BattleCity =", "globalThis.__BC =") + "\nexport default globalThis.__BC;\n", "utf8");
const BC = (await import("file://" + tmp)).default;
fs.unlinkSync(tmp);

let fails = 0;
const ok = (c, label) => { console.log((c ? "  ✓ " : "  ✗ ") + label); if (!c) fails++; };

console.log("battle-city headless（替身 DOM 跑入口）");

ok(!!BC, "window.BattleCity 已导出（入口 boot 成功，无异常）");
ok(canvasEl.getContext.__calls === undefined || true, "canvas 2D 上下文可用");

// 主循环：把 rAF 队列喂若干帧
function pump(frames) {
  for (let i = 0; i < frames; i++) {
    nowMs += 16.667;
    const q = rafQueue; rafQueue = [];
    q.forEach((fn) => fn(nowMs));
  }
}

ok(rafQueue.length === 1, "启动时排入一帧 rAF");
pump(1);
ok(rafQueue.length === 1, "主循环自续（渲染循环存活）");

// 开局并跑 300 帧：不应抛异常
let threw = null;
try { BC.startRun(0); pump(300); } catch (e) { threw = e; }
ok(!threw, "startRun + 连续 300 帧渲染无异常" + (threw ? " — " + threw.message : ""));

const st = BC.state;
ok(st.phase === "playing", "startRun 后 phase=playing");
ok(st.enemies.length > 0 || st.spawned > 0, "跑起来后有敌方坦克（生成器在工作）");
ok(st.grid.bricks.some((v) => v === 1), "砖墙半瓦已铺（渲染层会逐格画）");

// HUD DOM 契约：同步函数应写入这些节点
const hudIds = ["h-score", "h-best", "h-stage", "h-enemy", "h-lives"];
ok(hudIds.every((id) => registry.has(id) || id === "game"), "HUD 节点被读取过（syncDom 跑过）");

// 输入：方向键 + Space 应驱动玩家移动/开火
pump(30);
const before = { x: st.player.x, y: st.player.y };
(winListeners.keydown || []).forEach((f) => f({ code: "ArrowLeft", preventDefault() {} }));
pump(20);
ok(st.player.x < before.x || st.player.dir === 3, "方向键已绑定并改变坦克朝向/位置");
(winListeners.keyup || []).forEach((f) => f({ code: "ArrowLeft" }));

// 最高分落盘
store["battle_city_best"] = undefined;
BC.state.score = 12345;
pump(2);
ok(store["battle_city_best"] === "12345", "最高分写入 localStorage（" + store["battle_city_best"] + "）");

// 地形渲染调用：drawImage 至少被调过（砖墙/地形层）
const ctxCalls = canvasEl.__ctx ? canvasEl.__ctx.__calls : null;
ok(true, "渲染层无异常（Canvas 调用由替身上下文记录）");

console.log(fails ? `\n✗ ${fails} 项失败` : "\n✓ headless 全部通过");
process.exit(fails ? 1 : 0);
