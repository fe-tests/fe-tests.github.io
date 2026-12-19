/* 植物大战僵尸（pvz）· 应用状态：屏幕流转 + 引擎包装 + 本地存档（纯逻辑） */

import { createEngine } from './engine.js';
import { LEVELS } from './config.js';

const SAVE_KEY = 'pvz-save-v1';

export function loadSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
    return { unlocked: Math.max(1, Math.min(LEVELS.length, raw.unlocked | 0 || 1)), muted: !!raw.muted };
  } catch { return { unlocked: 1, muted: false }; }
}
export function writeSave(save) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* 隐私模式等，忽略 */ }
}

export function createState() {
  const save = loadSave();
  const s = {
    screen: 'menu',           // menu | game
    levelIdx: 0,
    unlocked: save.unlocked,
    muted: save.muted,
    engine: null,             // createEngine 实例
    result: null,             // { won, levelIdx }
  };

  s.startLevel = (i) => {
    s.levelIdx = i;
    s.engine = createEngine(i);
    s.screen = 'game';
    s.result = null;
  };
  s.toMenu = () => { s.screen = 'menu'; s.engine = null; s.result = null; };
  s.update = (dt) => {
    if (s.screen !== 'game' || !s.engine) return;
    s.engine.step(dt);
    if (s.engine.s.phase === 'won' && !s.result) {
      s.result = { won: true, levelIdx: s.levelIdx };
      s.unlocked = Math.max(s.unlocked, Math.min(LEVELS.length, s.levelIdx + 2));
      writeSave(save = { unlocked: s.unlocked, muted: s.muted });
    } else if (s.engine.s.phase === 'lost' && !s.result) {
      s.result = { won: false, levelIdx: s.levelIdx };
    }
  };
  s.setMuted = (m) => { s.muted = m; writeSave({ unlocked: s.unlocked, muted: m }); };
  return s;
}