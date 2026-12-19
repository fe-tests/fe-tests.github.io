#!/usr/bin/env node
/**
 * headless.mjs —— 替身 DOM 跑入口：boot → 主循环 → 菜单 → 开第一关 → 种一棵 → 暂停
 * 用法：node examples/pvz/tools/headless.mjs
 * 仿 battle-city/tools/headless.mjs：桩掉 document/window/canvas/Audio/fetch，
 * 手动泵 requestAnimationFrame，断言启动链路与 HUD 契约。
 * 入口经 window.__PVZ 暴露 state（headless 与调试共用）。
 */

let failures = 0;
function ok(cond, name) {
  if (cond) console.log(`  ✓ ${name}`);
  else { failures++; console.error(`  ✗ ${name}`); }
}

/* ---------- DOM 桩 ---------- */
function makeCtx() {
  const target = {
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
    measureText: () => ({ width: 10 }),
    getTransform: () => ({ a: 1, d: 1 }),
  };
  return new Proxy(target, {
    get(t, p) { return p in t ? t[p] : () => {}; },
    set(t, p, v) { t[p] = v; return true; },
  });
}
const ctx = makeCtx();

function makeEl(tag) {
  const el = {
    tagName: tag,
    children: [],
    textContent: '',
    className: '',
    disabled: false,
    width: 900,
    height: 600,
    style: {},
    _ls: {},
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      toggle(c, f) { f ? this._s.add(c) : this._s.delete(c); },
      contains(c) { return this._s.has(c); },
    },
    getContext: () => ctx,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 900, height: 600 }),
    addEventListener(type, fn) { (this._ls[type] = this._ls[type] || []).push(fn); },
    fire(type, ev) { (this._ls[type] || []).forEach((f) => f(ev || { preventDefault() {} })); },
    appendChild(c) { this.children.push(c); return c; },
    append(...cs) { this.children.push(...cs); },
    querySelector(sel) { return this._q?.[sel] || makeEl('div'); },
  };
  // innerHTML：赋值清空子树；读取时递归拼子节点文本（桩够 headless 断言用）
  let html = '';
  Object.defineProperty(el, 'innerHTML', {
    get() { return html || el.children.map((c) => c.innerHTML || c.textContent || '').join(''); },
    set(v) { html = v; el.children.length = 0; },
  });
  return el;
}

const stage = makeEl('div');
const overlay = makeEl('div');
const btnPause = makeEl('button');
const btnMute = makeEl('button');
stage._q = { '#overlay': overlay, '#btn-pause': btnPause, '#btn-mute': btnMute };
const game = makeEl('canvas');
const byId = { stage, overlay, 'btn-pause': btnPause, 'btn-mute': btnMute, game };

const winLs = {};
let rafCb = null;
let now = 0;

globalThis.document = {
  getElementById: (id) => byId[id] || makeEl('div'),
  createElement: (t) => makeEl(t),
};
globalThis.window = {
  devicePixelRatio: 1,
  addEventListener(type, fn) { (winLs[type] = winLs[type] || []).push(fn); },
};
globalThis.performance = { now: () => now };
globalThis.requestAnimationFrame = (cb) => { rafCb = cb; return 1; };
globalThis.localStorage = {
  _m: new Map(),
  getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
  setItem(k, v) { this._m.set(k, v); },
};
globalThis.fetch = async () => ({ ok: false });
globalThis.Image = class { set src(v) { setTimeout(() => this.onerror && this.onerror(), 0); } };
globalThis.Audio = class {
  constructor() { this.paused = true; this.ended = true; this.currentTime = 0; this.volume = 1; this.loop = false; }
  play() { return Promise.resolve(); }
  pause() {}
};

/* ---------- 跑入口 ---------- */
console.log('pvz headless');
await import('../js/main.js');

ok(typeof rafCb === 'function', '入口注册了 rAF 主循环');
const PVZ = globalThis.window.__PVZ;
ok(!!PVZ && !!PVZ.state, 'window.__PVZ 调试钩子可用');

function pump(frames, ms = 16.7) {
  for (let i = 0; i < frames; i++) {
    now += ms;
    const cb = rafCb;
    rafCb = null;
    cb && cb(now);
  }
}

pump(10);
ok(overlay.innerHTML.includes('植物大战僵尸'), '主菜单渲染（关卡选择面板）');
ok(btnPause.classList.contains('hidden'), '菜单态暂停按钮隐藏');

// 点第一关（找 overlay 里非 locked 的 level 按钮）
function findLevelButton(el) {
  if (String(el.tagName).toLowerCase() === 'button' && el.className.startsWith('level') && !el.className.includes('locked')) return el;
  for (const c of el.children) { const r = findLevelButton(c); if (r) return r; }
  return null;
}
const btn = findLevelButton(overlay);
ok(!!btn, '第一关按钮存在且未锁');
// 面板必须跨帧保持同一元素：每帧重建会让真实浏览器的 click 永远不触发
pump(5);
ok(findLevelButton(overlay) === btn, '菜单按钮跨帧是同一元素（点击不被重建吞掉）');
btn.fire('click');
pump(5);
ok(PVZ.state.screen === 'game' && !!PVZ.state.engine, '进入第 1 关并创建引擎');
ok(overlay.classList.contains('hidden'), '对局态 overlay 隐藏');
ok(!btnPause.classList.contains('hidden'), '对局态暂停按钮可见');

// 种一棵向日葵：点卡片 0（sunflower，rect 112..176 × 8..88）→ 点格子 (2,3)
game.fire('pointerdown', { clientX: 144, clientY: 48, preventDefault() {} });
ok(PVZ.state.engine.s.selected === 'sunflower', '点卡片选中向日葵');
PVZ.state.engine.s.sun = 500;
game.fire('pointerdown', { clientX: 400, clientY: 340, preventDefault() {} });
ok(PVZ.state.engine.s.plants.size === 1, '点格子种下向日葵');

pump(90);
ok(PVZ.state.engine.s.phase === 'playing', '主循环推进无异常');

// 键盘：Esc 暂停 → overlay 出现暂停面板；M 静音
(winLs.keydown || []).forEach((fn) => fn({ key: 'Escape', preventDefault() {} }));
pump(3);
ok(PVZ.state.engine.s.phase === 'paused', 'Esc 暂停');
ok(overlay.innerHTML.includes('已暂停'), '暂停面板渲染');
const findBtnText = (el, txt) => {
  if (String(el.tagName).toLowerCase() === 'button' && (el.innerHTML || '').includes(txt)) return el;
  for (const c of el.children) { const r = findBtnText(c, txt); if (r) return r; }
  return null;
};
const resumeBtn = findBtnText(overlay, '继续');
pump(4);
ok(resumeBtn && findBtnText(overlay, '继续') === resumeBtn, '暂停面板按钮跨帧同一元素');
(winLs.keydown || []).forEach((fn) => fn({ key: 'm', preventDefault() {} }));
pump(3);
ok(btnMute.textContent === '🔇', 'M 键静音并同步按钮图标');

console.log(failures ? `\n✗ ${failures} 项失败` : '\n全部通过 ✓');
process.exit(failures ? 1 : 0);