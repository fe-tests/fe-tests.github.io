/* 植物大战僵尸（pvz）· DOM 界面层：关卡选择 / 暂停 / 胜负结算 / 顶栏按钮
 * 画布只管对局内画面；菜单与结算用 DOM，样式在 css/main.css。 */

import { LEVELS } from './config.js';

export function createUI(root, state, hooks) {
  const { audio } = hooks;
  const overlay = root.querySelector('#overlay');
  const btnPause = root.querySelector('#btn-pause');
  const btnMute = root.querySelector('#btn-mute');

  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  function showMenu() {
    overlay.innerHTML = '';
    overlay.classList.remove('hidden');
    const panel = el('div', 'panel');
    panel.appendChild(el('h1', null, '🌻 植物大战僵尸'));
    panel.appendChild(el('p', 'sub', '白天关卡 · 点击卡片再点格子种植 · 点阳光收集 · 别让僵尸进屋'));
    const grid = el('div', 'levels');
    LEVELS.forEach((lv, i) => {
      const locked = i + 1 > state.unlocked;
      const b = el('button', 'level' + (locked ? ' locked' : ''), locked ? `🔒 ${lv.name}` : lv.name);
      b.disabled = locked;
      if (!locked) b.addEventListener('click', () => { audio.unlock(); state.startLevel(i); });
      grid.appendChild(b);
    });
    panel.appendChild(grid);
    overlay.appendChild(panel);
  }

  function showPause() {
    overlay.innerHTML = '';
    overlay.classList.remove('hidden');
    const panel = el('div', 'panel');
    panel.appendChild(el('h1', null, '⏸ 已暂停'));
    const row = el('div', 'row');
    const resume = el('button', 'btn', '继续');
    resume.addEventListener('click', () => { state.engine.s.phase = 'playing'; });
    const retry = el('button', 'btn', '重玩本关');
    retry.addEventListener('click', () => state.startLevel(state.levelIdx));
    const menu = el('button', 'btn', '回主菜单');
    menu.addEventListener('click', () => state.toMenu());
    row.append(resume, retry, menu);
    panel.appendChild(row);
    overlay.appendChild(panel);
  }

  function showResult(result) {
    overlay.innerHTML = '';
    overlay.classList.remove('hidden');
    const panel = el('div', 'panel');
    const won = result.won;
    panel.appendChild(el('h1', null, won ? '🏆 胜利！' : '🧟 僵尸吃掉了你的脑子'));
    panel.appendChild(el('p', 'sub', won ? `${LEVELS[result.levelIdx].name} 通关` : '再试一次，调整布局与种植时机'));
    const row = el('div', 'row');
    if (won && result.levelIdx + 1 < LEVELS.length) {
      const next = el('button', 'btn primary', '下一关');
      next.addEventListener('click', () => state.startLevel(result.levelIdx + 1));
      row.appendChild(next);
    }
    const retry = el('button', 'btn' + (won ? '' : ' primary'), '重玩');
    retry.addEventListener('click', () => state.startLevel(result.levelIdx));
    const menu = el('button', 'btn', '主菜单');
    menu.addEventListener('click', () => state.toMenu());
    row.append(retry, menu);
    panel.appendChild(row);
    overlay.appendChild(panel);
  }

  function sync() {
    const inGame = state.screen === 'game' && state.engine;
    btnPause.classList.toggle('hidden', !inGame);
    btnMute.textContent = state.muted ? '🔇' : '🔊';
    const phase = inGame ? state.engine.s.phase : null;
    if (!inGame) {
      if (state.screen === 'menu') showMenu();
      else overlay.classList.add('hidden');
    } else if (phase === 'paused') showPause();
    else if (state.result) showResult(state.result);
    else overlay.classList.add('hidden');
  }

  btnPause.addEventListener('click', () => {
    const s = state.engine?.s;
    if (s) s.phase = s.phase === 'playing' ? 'paused' : 'playing';
  });
  btnMute.addEventListener('click', () => hooks.toggleMute());

  return { sync };
}