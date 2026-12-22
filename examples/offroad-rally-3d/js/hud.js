/* 3D 四驱越野拉力（offroad-rally-3d）· js/hud.js —— DOM 层（不得白屏的第一道防线）
 * loading / 失败面板 / 场景菜单（含最佳圈速）/ 倒计时 / 比赛 HUD / 暂停 / 完赛面板。
 * 全部由本模块建 DOM；index.html 只留骨架与返回门户链接。样式见 css/main.css（.orc-* 前缀）。 */

import { BIOMES, PHYS } from './config.js';

const el = (tag, cls, html) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
};

export function fmtTime(ms) {
  if (ms == null || !Number.isFinite(ms)) return '—';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const t = Math.floor(ms % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(t).padStart(3, '0')}`;
}

export function createHUD(handlers) {
  const H = {};

  /* ---- loading ---- */
  H.loading = el('div', 'orc-loading');
  H.loading.innerHTML = '<div class="orc-loading-card"><h1>🚙 3D 四驱越野拉力</h1>'
    + '<div class="orc-bar"><div class="orc-bar-fill" id="orc-load-fill"></div></div>'
    + '<p class="orc-load-msg" id="orc-load-msg">启动中…</p></div>';
  document.body.appendChild(H.loading);
  const loadFill = H.loading.querySelector('#orc-load-fill');
  const loadMsg = H.loading.querySelector('#orc-load-msg');

  /* ---- 失败面板 ---- */
  H.fail = el('div', 'orc-fail hidden');
  H.fail.innerHTML = '<div class="orc-fail-card"><h2 id="orc-fail-title"></h2><div id="orc-fail-lines"></div>'
    + '<button class="orc-btn" id="orc-fail-retry" type="button">重试</button></div>';
  document.body.appendChild(H.fail);
  H.fail.querySelector('#orc-fail-retry').addEventListener('click', () => location.reload());

  /* ---- 场景菜单 ---- */
  H.menu = el('div', 'orc-menu hidden');
  const cards = el('div', 'orc-cards');
  H.menuCards = cards;
  H.menu.innerHTML = '<div class="orc-menu-card">'
    + '<h1>🚙 3D 四驱越野拉力</h1>'
    + '<p class="orc-sub">沙漠戈壁 · 森林草地 · 城市公路 —— 检查点计时赛，每场 2 圈</p>'
    + '<div class="orc-cards-slot"></div>'
    + '<p class="orc-keys">键盘：W/↑ 油门 · S/↓ 刹车 · A/D 转向 · Space 手刹漂移 · R 复位 · P 暂停<br>触屏：左半屏摇杆转向，右下 油/刹 按钮<br>手柄：左摇杆/十字键转向 · RT 油门 · LT 刹车/倒车 · RB 手刹 · X 复位 · Start 暂停</p>'
    + '<div class="orc-qrow"><span>画质</span><span class="orc-qseg" id="orc-qseg-menu"></span></div>'
    + '</div>';
  const slot = H.menu.querySelector('.orc-cards-slot');
  slot.appendChild(cards);
  document.body.appendChild(H.menu);

  /* ---- 倒计时 ---- */
  H.count = el('div', 'orc-count hidden', '3');
  document.body.appendChild(H.count);

  /* ---- 比赛 HUD ---- */
  H.hud = el('div', 'orc-hud hidden');
  H.hud.innerHTML = '<div class="orc-tl orc-panel"><span id="orc-scene"></span>'
    + '<span id="orc-lap"></span><span id="orc-gate"></span></div>'
    + '<div class="orc-tr orc-panel"><span class="orc-speed"><b id="orc-kmh">0</b><i>km/h</i></span>'
    + '<span class="orc-times"><em>本圈 <b id="orc-tlap">—</b></em><em>上圈 <b id="orc-tlast">—</b></em><em>最佳 <b id="orc-tbest">—</b></em></span>'
    + '<button class="orc-qbtn" id="orc-qbtn" type="button" aria-label="切换画质">画质</button></div>';
  document.body.appendChild(H.hud);
  H.hud.querySelector('#orc-qbtn').addEventListener('click', () => handlers.onQualityCycle && handlers.onQualityCycle());

  /* ---- 暂停 ---- */
  H.pause = el('div', 'orc-overlay hidden');
  H.pause.innerHTML = '<div class="orc-overlay-card"><h2>已暂停</h2>'
    + '<button class="orc-btn" id="orc-resume" type="button">继续</button>'
    + '<button class="orc-btn ghost" id="orc-pmenu" type="button">回菜单</button></div>';
  document.body.appendChild(H.pause);
  H.pause.querySelector('#orc-resume').addEventListener('click', () => handlers.onPauseResume && handlers.onPauseResume());
  H.pause.querySelector('#orc-pmenu').addEventListener('click', () => handlers.onMenu && handlers.onMenu());

  /* ---- 完赛 ---- */
  H.finish = el('div', 'orc-overlay hidden');
  H.finish.innerHTML = '<div class="orc-overlay-card"><h2 id="orc-fin-title">完赛</h2>'
    + '<div class="orc-fin-rows" id="orc-fin-rows"></div>'
    + '<button class="orc-btn" id="orc-retry" type="button">再跑一次</button>'
    + '<button class="orc-btn ghost" id="orc-fmenu" type="button">换场景</button></div>';
  document.body.appendChild(H.finish);
  H.finish.querySelector('#orc-retry').addEventListener('click', () => handlers.onRetry && handlers.onRetry());
  H.finish.querySelector('#orc-fmenu').addEventListener('click', () => handlers.onMenu && handlers.onMenu());

  /* ---- 画质分段（菜单内） ---- */
  const qseg = H.menu.querySelector('#orc-qseg-menu');
  H.qBtns = {};
  for (const q of ['low', 'mid', 'high']) {
    const b = el('button', 'orc-q', q === 'low' ? '低' : q === 'mid' ? '中' : '高');
    b.type = 'button';
    b.addEventListener('click', () => handlers.onQuality && handlers.onQuality(q));
    qseg.appendChild(b);
    H.qBtns[q] = b;
  }

  /* ---- 方法 ---- */
  H.progress = (p, msg) => {
    H.loading.classList.remove('gone');
    loadFill.style.width = Math.round(p * 100) + '%';
    if (msg) loadMsg.textContent = msg;
  };
  H.loaded = () => {
    H.loading.classList.add('gone');
    setTimeout(() => H.loading.classList.add('hidden'), 600);
  };
  H.failPanel = (info) => {
    H.loading.classList.add('hidden');
    H.menu.classList.add('hidden');
    H.fail.classList.remove('hidden');
    H.fail.querySelector('#orc-fail-title').textContent = info.title;
    const box = H.fail.querySelector('#orc-fail-lines');
    box.innerHTML = '';
    for (const line of info.lines || []) box.appendChild(el('p', null, line));
  };
  H.hideFail = () => H.fail.classList.add('hidden');
  H.showMenu = (best) => {
    H.finish.classList.add('hidden');
    H.pause.classList.add('hidden');
    H.hud.classList.add('hidden');
    H.menu.classList.remove('hidden');
    cards.innerHTML = '';
    for (const b of BIOMES) {
      const bestMs = best && best[b.id];
      const c = el('button', 'orc-card');
      c.type = 'button';
      c.dataset.biome = b.id;
      c.innerHTML = `<span class="orc-card-emoji">${b.emoji}</span><span class="orc-card-name">${b.name}</span>`
        + `<span class="orc-card-best">最佳圈速 ${fmtTime(bestMs)}</span>`;
      c.addEventListener('click', () => handlers.onStart && handlers.onStart(b.id));
      cards.appendChild(c);
    }
  };
  H.hideMenu = () => H.menu.classList.add('hidden');
  H.showHud = (on) => H.hud.classList.toggle('hidden', !on);
  H.setHud = (d) => {
    H.hud.querySelector('#orc-scene').textContent = d.sceneEmoji + ' ' + d.sceneName;
    H.hud.querySelector('#orc-lap').textContent = `圈 ${d.lap}/${PHYS.laps}`;
    H.hud.querySelector('#orc-gate').textContent = `门 ${Math.min(d.cp, d.gateTotal)}/${d.gateTotal}`;
    H.hud.querySelector('#orc-kmh').textContent = String(Math.round(Math.abs(d.speed) * 3.6));
    H.hud.querySelector('#orc-tlap').textContent = fmtTime(d.tLap * 1000);
    H.hud.querySelector('#orc-tlast').textContent = fmtTime(d.tLast);
    H.hud.querySelector('#orc-tbest').textContent = fmtTime(d.tBest);
  };
  H.countdown = (n) => {
    H.count.classList.remove('hidden');
    H.count.textContent = n === 'GO' ? 'GO!' : String(n);
    H.count.classList.remove('pop');
    void H.count.offsetWidth;   // 重触发动画
    H.count.classList.add('pop');
    if (n === 'GO') setTimeout(() => H.count.classList.add('hidden'), 800);
  };
  H.hideCount = () => H.count.classList.add('hidden');
  H.pausePanel = (on) => H.pause.classList.toggle('hidden', !on);
  H.finishPanel = (d) => {
    H.finish.classList.remove('hidden');
    H.finish.querySelector('#orc-fin-title').textContent = `${d.sceneEmoji} ${d.sceneName} · 完赛`;
    H.finish.querySelector('#orc-fin-rows').innerHTML =
      `<div class="orc-fin-row"><span>总用时</span><b>${fmtTime(d.tTotal)}</b></div>`
      + d.laps.map((t, i) => `<div class="orc-fin-row"><span>第 ${i + 1} 圈</span><b>${fmtTime(t)}</b></div>`).join('')
      + `<div class="orc-fin-row"><span>本场景最佳圈</span><b>${fmtTime(d.best)}${d.newRecord ? ' <i class="orc-new">新纪录!</i>' : ''}</b></div>`;
  };
  H.setQuality = (q) => { for (const k of ['low', 'mid', 'high']) H.qBtns[k].classList.toggle('on', k === q); };

  H.setQuality('mid');
  return H;
}