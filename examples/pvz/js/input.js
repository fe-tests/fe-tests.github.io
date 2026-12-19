/* 植物大战僵尸（pvz）· 输入层：指针（鼠标/触控）+ 键盘
 * 画布坐标 → 逻辑 900×600；点序：阳光拾取 → 卡片/铲子 → 格子种植。 */

import { GRID, CARDS } from './config.js';
import { cardRect, shovelRect, cellRect, inRect, LAYOUT } from './render.js';

export function bindInput(canvas, state, hooks) {
  const { audio, renderer } = hooks;

  function toLogical(ev) {
    const rc = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rc.left) * (900 / rc.width),
      y: (ev.clientY - rc.top) * (600 / rc.height),
    };
  }

  canvas.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    audio.unlock();
    const s = state.engine?.s;
    if (!s || state.screen !== 'game' || s.phase !== 'playing') return;
    const { x, y } = toLogical(ev);

    // 1) 拾取阳光
    if (state.engine.collectSunAt(x, y)) return;

    // 2) 卡片与铲子
    for (let i = 0; i < CARDS.length; i++) {
      if (inRect(x, y, cardRect(i))) { state.engine.selectCard(CARDS[i]); return; }
    }
    if (inRect(x, y, shovelRect())) { state.engine.toggleShovel(); return; }

    // 3) 格子
    const c = Math.floor((x - GRID.fieldX) / GRID.cellW);
    const r = Math.floor((y - GRID.fieldY) / GRID.cellH);
    if (r >= 0 && r < GRID.rows && c >= 0 && c < GRID.cols) {
      if (s.shovel) state.engine.shovelAt(r, c);
      else state.engine.plantAtCell(r, c);
    }
  });

  // 悬停高亮（种植预览）
  canvas.addEventListener('pointermove', (ev) => {
    const s = state.engine?.s;
    if (!s) return;
    const { x, y } = toLogical(ev);
    const c = Math.floor((x - GRID.fieldX) / GRID.cellW);
    const r = Math.floor((y - GRID.fieldY) / GRID.cellH);
    s.hover = (s.selected || s.shovel) && r >= 0 && r < GRID.rows && c >= 0 && c < GRID.cols ? { r, c } : null;
  });
  canvas.addEventListener('pointerleave', () => {
    const s = state.engine?.s;
    if (s) s.hover = null;
  });

  window.addEventListener('keydown', (ev) => {
    if (state.screen !== 'game') return;
    const s = state.engine?.s;
    if (!s) return;
    if (ev.key === 'Escape' || ev.key === 'p' || ev.key === 'P') {
      if (s.phase === 'playing') s.phase = 'paused';
      else if (s.phase === 'paused') s.phase = 'playing';
      return;
    }
    if (ev.key === 'm' || ev.key === 'M') { hooks.toggleMute(); return; }
    if (s.phase !== 'playing') return;
    const digit = '1234567890'.indexOf(ev.key);
    if (digit >= 0 && digit < CARDS.length) state.engine.selectCard(CARDS[digit]);
    if (ev.key === 's' || ev.key === 'S') state.engine.toggleShovel();
  });

  // 触控滚动冲突：画布区域禁止默认滚动/双击缩放
  canvas.addEventListener('touchmove', (ev) => ev.preventDefault(), { passive: false });
}