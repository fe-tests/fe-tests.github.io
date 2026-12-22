/* 3D 四驱越野拉力 · headless 冒烟（真浏览器，零 npm 依赖）
 * 用法（站点根目录）：
 *   node examples/offroad-rally-3d/tools/headless.mjs [--url=http://localhost:39977/examples/offroad-rally-3d/]
 * 前置：另开一个终端 `node server.js`（端口 39977）。
 * 做法：本机 Chrome/Edge --headless=new + CDP（Node 22+ 内置 WebSocket）。
 * 检查：boot 就绪 / 沙漠场景到 racing / 按住 ↑ 2.5 s 速度 > 3 / drawCalls > 0 / 城市切换 / console 零报错。
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

const CANDIDATES = [
  process.env.CHROME,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean);
const browser = CANDIDATES.find((p) => existsSync(p));

const URL_TARGET = (process.argv.find((a) => a.startsWith('--url=')) || '').split('=')[1]
  || 'http://localhost:39977/examples/offroad-rally-3d/';
const PORT = 9223 + Math.floor(Math.random() * 40);

if (!browser) {
  console.error('未找到 Chrome / Edge —— 用 CHROME=<路径> 指定，或跳过本脚本（smoke.mjs 已覆盖纯逻辑）');
  process.exit(2);
}
if (typeof WebSocket !== 'function') {
  console.error('需要 Node 22+（内置 WebSocket）；当前 ' + process.version);
  process.exit(2);
}

const chrome = spawn(browser, [
  '--headless=new',
  '--remote-debugging-port=' + PORT,
  '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--use-gl=swiftshader',                 // 无 GPU 环境也要能出 WebGL
  '--enable-unsafe-swiftshader',
  '--window-size=1280,720',
  '--user-data-dir=' + process.env.TEMP + '\\dsh-orc-chrome-' + PORT,
  URL_TARGET,
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ws = null, nextId = 1;
const pending = new Map();
const errors = [];
const warns = [];

function onMsg(data) {
  const m = JSON.parse(data);
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    p.res(m);
  } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    errors.push(m.params.args.map((a) => a.value || a.description || '').join(' '));
  } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'warning') {
    warns.push(m.params.args.map((a) => a.value || a.description || '').join(' '));
  } else if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    errors.push((d && d.exception && d.exception.description) || 'exception');
  }
}
function send(method, params = {}) {
  return new Promise((res) => {
    const id = nextId++;
    pending.set(id, { res });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evalr(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  return r.result && r.result.result ? r.result.result.value : undefined;
}
async function waitForPhase(target, tries = 80) {
  for (let i = 0; i < tries; i++) {
    const p = await evalr('window.__rally().phase');
    if (p === target) return p;
    await sleep(250);
  }
  return '';
}

let fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) console.log(`  ✓ ${name}${extra ? ' — ' + extra : ''}`);
  else { fail++; console.error(`  ✗ ${name}${extra ? ' — ' + extra : ''}`); }
};

async function main() {
  let page = null;
  for (let i = 0; i < 40 && !page; i++) {
    try {
      const res = await fetch('http://127.0.0.1:' + PORT + '/json/list');
      const list = await res.json();
      page = list.find((t) => t.type === 'page' && /offroad-rally-3d/.test(t.url));
    } catch (e) { /* 浏览器还没起来 */ }
    if (!page) await sleep(300);
  }
  if (!page) { console.error('未找到页面 target'); process.exit(2); }

  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (e) => onMsg(e.data);
  await send('Runtime.enable');
  await send('Page.enable');

  let booted = false;
  for (let i = 0; i < 40 && !booted; i++) { booted = (await evalr('!!window.__rally')) === true; if (!booted) await sleep(250); }
  ok('页面 boot：window.__rally 就绪', booted);

  // 渲染帧持续推进（swiftshader 可能丢一次上下文后自动恢复，这里只认「活着在渲染」）
  const f1 = await evalr('window.__rally().frames');
  await sleep(800);
  const f2 = await evalr('window.__rally().frames');
  ok('渲染帧持续推进', f2 > f1 + 3, `${f1} → ${f2}`);

  // 菜单态稳态：loading 收起 + 菜单可见 + 失败面板隐藏（否则覆盖层吃掉全部点击）
  // 轮询而非单点：swiftshader 丢上下文窗口期菜单会短暂被失败面板收起
  let menuOk = false;
  for (let i = 0; i < 30 && !menuOk; i++) {
    menuOk = await evalr("(function(){var m=document.querySelector('.orc-menu'),l=document.querySelector('.orc-loading'),f=document.querySelector('.orc-fail');return !m.classList.contains('hidden')&&(l.classList.contains('gone')||l.classList.contains('hidden'))&&f.classList.contains('hidden');})()");
    if (!menuOk) await sleep(300);
  }
  ok('菜单态：loading 已收起、菜单可见、失败面板隐藏（不挡点击）', menuOk);

  // GL 缓冲必须等于视口 × pixelRatio：boot 漏 setSize 会停 300×150 被 CSS 拉伸 = 整幅糊化
  const gl = await evalr('window.__rally().gl');
  ok('GL 缓冲 = 视口 × pixelRatio（非默认 300×150 拉伸）',
    gl && gl.w === Math.round(gl.cw * gl.ratio) && gl.h === Math.round(gl.ch * gl.ratio) && gl.cw > 400,
    gl ? `${gl.w}×${gl.h} buf vs ${gl.cw}×${gl.ch} css @${gl.ratio}` : 'null');

  await evalr("window.__rallyStart('desert')");
  const phase1 = await waitForPhase('racing');
  ok('沙漠场景：倒计时后进入 racing', phase1 === 'racing', phase1 || 'timeout');

  const keyUp = (type) => send('Input.dispatchKeyEvent', { type, windowsVirtualKeyCode: 38, nativeVirtualKeyCode: 38, key: 'ArrowUp', code: 'ArrowUp' });
  await keyUp('keyDown');
  await sleep(2500);
  await keyUp('keyUp');
  const st = await evalr('window.__rally()');
  ok('按住 ↑ 2.5 s：速度 > 3 m/s', st && st.speed > 3, st ? `v=${st.speed.toFixed(1)}` : '');
  ok('drawCalls > 0（真在渲染）', st && st.drawCalls > 0, st ? `calls=${st.drawCalls}` : '');
  ok('位置已推进（|x|+|z| > 10）', st && Math.abs(st.x) + Math.abs(st.z) > 10, st ? `(${st.x.toFixed(0)},${st.z.toFixed(0)})` : '');

  await evalr("window.__rallyStart('city')");
  const phase2 = await waitForPhase('racing');
  ok('切换城市场景：进入 racing', phase2 === 'racing', phase2 || 'timeout');
  const st2 = await evalr('window.__rally()');
  ok('城市场景数值有限（无 NaN）', st2 && Number.isFinite(st2.speed) && Number.isFinite(st2.x) && Number.isFinite(st2.z));

  const failHidden = await evalr("document.querySelector('.orc-fail').classList.contains('hidden')");
  ok('失败面板隐藏（未丢上下文或已自动恢复）', failHidden === true);

  // CC0 贴图必须真的在屏上：兜底路径会 console.warn，且 __rally().tex 记录 fallback 状态
  const tex = await evalr('window.__rally().tex');
  ok('CC0 贴图在屏（未落回程序化兜底）', tex && tex.ground === false && tex.track === false, JSON.stringify(tex));
  const texWarn = warns.filter((w) => w.includes('贴图加载失败'));
  ok('无贴图加载警告（路径正确）', texWarn.length === 0, texWarn.slice(0, 2).join(' | '));

  ok('console 零报错 / 未捕获异常', errors.length === 0, errors.slice(0, 3).join(' | '));
}

main()
  .catch((e) => { console.error('headless 脚本错误:', (e && e.message) || e); fail++; })
  .finally(() => {
    console.log(fail === 0 ? '\nheadless 全部通过 ✓' : `\nheadless ${fail} 项未通过 ✗`);
    try { ws && ws.close(); } catch (e) { /* ignore */ }
    chrome.kill();
    setTimeout(() => process.exit(fail === 0 ? 0 : 1), 300);
  });