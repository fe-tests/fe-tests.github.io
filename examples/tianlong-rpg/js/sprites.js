/**
 * 天龙八部 · 像素江湖（tianlong-rpg）· 程序化像素美术
 * 全部素材代码生成（站点规范：不下载图片）——零图片文件、零版权风险。
 *
 * 人物 = 3 张 16×16 矩阵（下/上/侧）× 调色板换色；敌人 = 同一侧身矩阵 + 调色板；
 * 瓦片 = 代码绘制 16×16；树/松/岩 = 16×24 高 sprite（树冠超出瓦片，配合 Y 排序制造 2.5D 遮挡）。
 * bakeAll() 启动时调用一次，返回全部离屏 canvas。
 */
import { ENEMIES } from './data.js';

/* ------------------------------ 人物矩阵（16×16） ------------------------------
 * 槽位：h=发/头 s=皮肤 k=暗部(眼/鞋) b=衣 a/A=饰带；'.'/' ' 透明
 */
const HUM_DOWN = [
  '................',
  '.....hhhhhh.....',
  '....hhhhhhhh....',
  '....hhhhhhhh....',
  '....hssssssh....',
  '....sksskss.....',
  '...bbbbbbbbbb...',
  '..bbbbaaabbbbb..',
  '..bbbbbbbbbbbb..',
  '..bbbbAAAAbbbb..',
  '..bbbbbbbbbbbb..',
  '...bbb.aa.bbb...',
  '...bb....bb.....',
  '...kk....kk.....',
  '................',
  '................',
];
const HUM_UP = [
  '................',
  '.....hhhhhh.....',
  '....hhhhhhhh....',
  '....hhhhhhhh....',
  '....hhhhhhhh....',
  '....hhhhhhhh....',
  '...bbbbbbbbbb...',
  '..bbbbbbbbbbbb..',
  '..bbbbbbbbbbbb..',
  '..bbbbAAAAbbbb..',
  '..bbbbbbbbbbbb..',
  '...bbbbbbbbbb...',
  '...bbbbbbbbbb...',
  '...bb....bb.....',
  '...kk....kk.....',
  '................',
];
const HUM_SIDE = [ // 朝右
  '................',
  '.....hhhhhh.....',
  '....hhhhhhss....',
  '....hhhhhkss....',
  '....hhhhhsss....',
  '.....hhhhss.....',
  '...bbbbbbbbb....',
  '..bbbbbbbbbb....',
  '..bbbbbssbbb....',
  '..bbbbbbbbbb....',
  '..bbbbbbbbbb....',
  '...bbbbbbbb.....',
  '...bbbbbbb......',
  '...bb..bb.......',
  '..bb....bb......',
  '..kk....kk......',
];

/* ------------------------------ 调色板 ------------------------------ */
const SKIN = '#f0c8a0';
const CHAR_PALS = {
  duanyu: { h: '#2b2b33', s: SKIN, k: '#1a1a22', b: '#4a7fb5', a: '#e8d9b0', A: '#c9b070' },
  xuzhu: { h: '#e3b98e', s: SKIN, k: '#1a1a22', b: '#8a8f98', a: '#c9a25f', A: '#a8843f' }, // 僧：剃发=肤色
  qiaofeng: { h: '#2b2b33', s: SKIN, k: '#1a1a22', b: '#7a4a3a', a: '#d9704f', A: '#b05a3a' },
};
const NPC_PALS = {
  villager: { h: '#3a3a42', s: SKIN, k: '#1a1a22', b: '#7a6a4a', a: '#a8946a', A: '#8a7a52' },
  azhu: { h: '#2b2b33', s: '#f5d0b0', k: '#1a1a22', b: '#b06a8a', a: '#f0d9b0', A: '#d9b080' },
  monk: { h: '#e3b98e', s: SKIN, k: '#1a1a22', b: '#6a6f78', a: '#c9a25f', A: '#a8843f' },
  generic: { h: '#3a3a42', s: SKIN, k: '#1a1a22', b: '#5a6a7a', a: '#8a9aaa', A: '#6a7a8a' },
  merchant: { h: '#3a3a42', s: SKIN, k: '#1a1a22', b: '#8a6a3a', a: '#d9b45a', A: '#b09040' },
};
/* 敌人换色（ENEMIES.pal → 衣/饰） */
const PALS = {
  brown: { b: '#6a5a3a', a: '#8a6a3a' }, green: { b: '#4a6a3a', a: '#7a9a4a' },
  red: { b: '#7a3a3a', a: '#c95a4a' }, gray: { b: '#5a5a62', a: '#8a8a92' },
  blue: { b: '#3a5a8a', a: '#7a9ac9' }, white: { b: '#c9c9d9', a: '#8a8ab0' },
  pink: { b: '#b06a8a', a: '#e0a0b8' }, steel: { b: '#6a7a8a', a: '#9aaaba' },
  black: { b: '#3a3a42', a: '#6a6a72' }, navy: { b: '#2a3a5a', a: '#5a7aaa' },
  violet: { b: '#6a4a8a', a: '#b090d0' }, gold: { b: '#8a6a2a', a: '#d9b45a' },
  purple: { b: '#5a3a6a', a: '#c9a25f' }, dark: { b: '#4a4a52', a: '#8a2a2a' },
};
const ENEMY_BASE_PAL = { h: '#3a3a42', s: '#e8b890', k: '#1a1a22', A: '#c9c9d9' };

/* 实体 id → NPC 形象键 */
export const NPC_SPRITE = {
  cunmin: 'villager', cunmin2: 'villager',
  seng1: 'monk', seng2: 'monk', seng3: 'monk', seng4: 'monk',
  azhu: 'azhu',
  zhuangke: 'generic', mantuo1: 'generic', mantuo2: 'generic',
  shop: 'merchant', inn: 'villager',
};

/* ------------------------------ 烘焙工具 ------------------------------ */
function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/** 矩阵 → canvas */
function bakeMatrix(rows, pal) {
  const w = rows[0].length, h = rows.length;
  const c = mkCanvas(w, h);
  const g = c.getContext('2d');
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const col = pal[row[x]];
      if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
    }
  }
  return c;
}

/** 像素圆（树冠/岩石） */
function blob(g, cx, cy, r, color) {
  g.fillStyle = color;
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy <= r * r && x >= 0 && y >= 0) g.fillRect(x, y, 1, 1);
    }
  }
}

function speckle(g, color, n, seed) {
  g.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const x = (i * 5 + seed * 3) % 16, y = (i * 7 + seed * 5) % 16;
    g.fillRect(x, y, 1, 1);
  }
}

/* ------------------------------ 瓦片绘制（16×16） ------------------------------ */
function grassBase(g) {
  g.fillStyle = '#4f7a3d'; g.fillRect(0, 0, 16, 16);
  speckle(g, '#456c35', 7, 1);
  speckle(g, '#5b8a47', 5, 2);
}

function drawFlower(g) {
  grassBase(g);
  for (const [x, y, c] of [[4, 5, '#d95a6a'], [10, 9, '#e8d44a'], [7, 12, '#e8e8f0']]) {
    g.fillStyle = c; g.fillRect(x, y, 1, 1);
    g.fillStyle = '#2a5a2a'; g.fillRect(x, y + 1, 1, 1);
  }
}

function drawRoad(g) {
  g.fillStyle = '#b39b6b'; g.fillRect(0, 0, 16, 16);
  speckle(g, '#a08a5c', 8, 3);
  speckle(g, '#c4ad7d', 4, 4);
}

function drawBridge(g) {
  g.fillStyle = '#a8845a'; g.fillRect(0, 0, 16, 16);
  g.fillStyle = '#8a6a4a';
  for (let x = 0; x < 16; x += 4) g.fillRect(x, 0, 1, 16);
  g.fillStyle = '#6a4a2a'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 15, 16, 1);
}

function drawWater(g, frame) {
  g.fillStyle = '#3a6a9a'; g.fillRect(0, 0, 16, 16);
  g.fillStyle = '#5a8aba';
  for (let i = 0; i < 4; i++) {
    const y = 2 + i * 4;
    const x = (i * 5 + frame * 2) % 12;
    g.fillRect(x, y, 4, 1);
  }
}

function drawWall(g) {
  g.fillStyle = '#9a8a6a'; g.fillRect(0, 0, 16, 16);
  g.fillStyle = '#7a6a4a';
  for (let y = 3; y < 16; y += 4) g.fillRect(0, y, 16, 1);
  for (let row = 0; row < 4; row++) {
    const off = row % 2 ? 4 : 0;
    for (let x = off; x < 16; x += 8) g.fillRect(x, row * 4, 1, 4);
  }
}

function drawRoof(g) {
  g.fillStyle = '#a04a3a'; g.fillRect(0, 0, 16, 16);
  g.fillStyle = '#7a3a2a';
  for (let y = 3; y < 16; y += 4) g.fillRect(0, y, 16, 1);
  g.fillStyle = '#c96a4a'; g.fillRect(0, 0, 16, 1);
}

function drawDoor(g) {
  g.fillStyle = '#6a4a2a'; g.fillRect(0, 0, 16, 16);
  g.fillStyle = '#4a3a2a';
  g.fillRect(0, 0, 1, 16); g.fillRect(15, 0, 1, 16); g.fillRect(0, 0, 16, 1);
  g.fillStyle = '#d9b45a'; g.fillRect(11, 8, 2, 2);
}

function drawFence(g) {
  grassBase(g);
  g.fillStyle = '#6a4a2a';
  g.fillRect(3, 4, 2, 12); g.fillRect(11, 4, 2, 12);
  g.fillStyle = '#7a5a3a';
  g.fillRect(0, 7, 16, 1); g.fillRect(0, 11, 16, 1);
}

/* ------------------------------ 高 sprite（16×24，锚点在底） ------------------------------ */
function drawTree(g) {
  g.fillStyle = '#6a4a2a'; g.fillRect(7, 14, 2, 10); // 树干
  blob(g, 8, 8, 7, '#2a5a2a');
  blob(g, 6, 6, 4, '#3a7a3a');
  blob(g, 10, 10, 3, '#1f451f');
}

function drawPine(g) {
  g.fillStyle = '#5a3a2a'; g.fillRect(7, 16, 2, 8);
  const layers = [[8, 3, 3], [8, 7, 4], [8, 12, 5], [8, 16, 6]];
  layers.forEach(([cx, cy, r], li) => {
    g.fillStyle = li % 2 ? '#2a5a3a' : '#1f452f';
    for (let y = cy - r; y <= cy + r; y++) {
      const w = r + 1 - Math.abs(y - cy);
      for (let x = cx - w; x <= cx + w; x++) if (x >= 0 && x < 16 && y >= 0) g.fillRect(x, y, 1, 1);
    }
  });
}

function drawRock(g) {
  blob(g, 8, 14, 6, '#7a7a82');
  blob(g, 6, 12, 3, '#9a9aa2');
  blob(g, 11, 16, 2, '#5a5a62');
  g.fillStyle = '#4a7a3d'; g.fillRect(0, 20, 16, 4); // 底部草地衔接
}

/* ------------------------------ 总装 ------------------------------ */
export function bakeAll() {
  const chars = {}, npcs = {}, enemySprites = {};

  for (const id of ['duanyu', 'xuzhu', 'qiaofeng']) {
    const pal = CHAR_PALS[id];
    chars[id] = {
      down: bakeMatrix(HUM_DOWN, pal),
      up: bakeMatrix(HUM_UP, pal),
      side: bakeMatrix(HUM_SIDE, pal),
    };
  }
  for (const [key, pal] of Object.entries(NPC_PALS)) npcs[key] = bakeMatrix(HUM_DOWN, pal);

  // 敌人：侧身矩阵 + 基础 pal + 换色（同 palette 共用一张）
  const palCache = {};
  for (const [eid, def] of Object.entries(ENEMIES)) {
    if (!palCache[def.pal]) {
      palCache[def.pal] = bakeMatrix(HUM_SIDE, { ...ENEMY_BASE_PAL, ...PALS[def.pal] });
    }
    enemySprites[eid] = palCache[def.pal];
  }

  const mk16 = (fn) => { const c = mkCanvas(16, 16); fn(c.getContext('2d')); return c; };
  const mk24 = (fn) => { const c = mkCanvas(16, 24); fn(c.getContext('2d')); return c; };

  return {
    chars, npcs, enemySprites,
    flat: { // 地面层
      '.': mk16(grassBase), ',': mk16(drawFlower), '=': mk16(drawRoad),
      'p': mk16(drawBridge), '~': [mk16((g) => drawWater(g, 0)), mk16((g) => drawWater(g, 1))],
    },
    tall: { '#': mk24(drawTree), 'T': mk24(drawPine), 'M': mk24(drawRock) }, // 16×24，绘制时 y-8
    build: { 'W': mk16(drawWall), 'R': mk16(drawRoof), 'D': mk16(drawDoor), 'f': mk16(drawFence) }, // 参与 Y 排序
  };
}