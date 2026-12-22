/* 3D 四驱越野拉力 · 截图复核（CDP，零 npm 依赖）
 * 用法（站点根目录，先起 node server.js）：node examples/offroad-rally-3d/tools/shot.mjs
 * 产出：tools/out/{menu,desert,forest,city}.png（1280×720，SwiftShader 软件渲染）。
 * 口径：SwiftShader 有光影伪影，**只判构图与遮挡，不判材质**（forbidden-city 先例）。 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'out');
mkdirSync(OUT, { recursive: true });

const CANDIDATES = [
  process.env.CHROME,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean);
const browser = CANDIDATES.find((p) => existsSync(p));
if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }

const PORT = 9323 + Math.floor(Math.random() * 40);
const chrome = spawn(browser, [
  '--headless=new', '--remote-debugging-port=' + PORT,
  '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--use-gl=swiftshader', '--enable-unsafe-swiftshader',
  '--window-size=1280,720',
  '--user-data-dir=' + process.env.TEMP + '\\dsh-orc-shot-' + PORT,
  'http://localhost:39977/examples/offroad-rally-3d/',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws = null, nextId = 1;
const pending = new Map();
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
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  const file = path.join(OUT, name + '.png');
  writeFileSync(file, Buffer.from(r.result.data, 'base64'));
  console.log('  截图 →', file);
}

/* 等「渲染活着 + 失败面板收起」（swiftshader 丢上下文后自动恢复需要一点时间） */
async function settle(maxMs = 15000) {
  const end = Date.now() + maxMs;
  let prev = await evalr('window.__rally().frames') || 0;
  while (Date.now() < end) {
    await sleep(400);
    const f = (await evalr('window.__rally().frames')) || 0;
    const failH = await evalr("document.querySelector('.orc-fail').classList.contains('hidden')");
    if (f > prev && failH) return true;
    prev = f;
  }
  return false;
}

async function main() {
  let page = null;
  for (let i = 0; i < 40 && !page; i++) {
    try {
      const res = await fetch('http://127.0.0.1:' + PORT + '/json/list');
      const list = await res.json();
      page = list.find((t) => t.type === 'page' && /offroad-rally-3d/.test(t.url));
    } catch (e) { /* 还没起来 */ }
    if (!page) await sleep(300);
  }
  if (!page) { console.error('未找到页面 target'); process.exit(2); }
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); p.res(m); }
  };
  await send('Runtime.enable');
  await send('Page.enable');

  for (let i = 0; i < 40 && (await evalr('!!window.__rally')) !== true; i++) await sleep(250);
  console.log('  settle(menu):', await settle());
  await sleep(800);
  await shot('menu');

  for (const id of ['desert', 'forest', 'city']) {
    await evalr(`window.__rallyStart('${id}')`);
    for (let i = 0; i < 80; i++) {
      const p = await evalr('window.__rally().phase');
      if (p === 'racing') break;
      await sleep(250);
    }
    await settle();
    await sleep(1500);   // 让车在起点停稳、太阳阴影相机就位
    await shot(id);
  }
}

main()
  .catch((e) => console.error('shot 脚本错误:', (e && e.message) || e))
  .finally(() => {
    try { ws && ws.close(); } catch (e) { /* ignore */ }
    chrome.kill();
    setTimeout(() => process.exit(0), 300);
  });