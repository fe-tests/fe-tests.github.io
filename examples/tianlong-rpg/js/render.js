/**
 * 天龙八部 · 像素江湖（tianlong-rpg）· 渲染层
 * 单 canvas（内部 384×216，CSS 等比放大 + pixelated）：
 *   地图 = 地面层 + Y 轴深度排序层（高 sprite/建筑/实体/玩家按脚底 y 排序 → 2.5D 遮挡）
 *   战斗 = 程序化背景 + 敌我 sprite（Boss 放大）+ 血条；伤害数字由 main 用 DOM 浮动元素呈现。
 * 特效：fx.shake（震屏）/ flashE / flashP（命中闪白），main 置值、本层按 dt 衰减。
 */
import { NPC_SPRITE } from './sprites.js';

const W = 384, H = 216;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* 战斗背景天色（按章） */
const SKIES = [
  ['#8fc4e8', '#d9ecf7'], ['#c9d9e8', '#eef2f7'], ['#d9b98a', '#f0e0c0'],
  ['#9ab8d9', '#d9e8f0'], ['#6a7a9a', '#c9d0e0'],
];

export function createRenderer(canvas) {
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  let assets = null;
  const fx = { shake: 0, flashE: 0, flashP: 0 };
  const cam = { x: 0, y: 0 }; // 地图相机（main 换算 DOM 浮标用）

  const setAssets = (a) => { assets = a; };

  /* ------------------------------ 小工具 ------------------------------ */

  function sprite(g, c, x, y, { flip = false, scale = 1 } = {}) {
    const w = c.width * scale, h = c.height * scale;
    g.save();
    if (flip) { g.translate(Math.round(x) + w, Math.round(y)); g.scale(-1, 1); g.drawImage(c, 0, 0, w, h); }
    else g.drawImage(c, Math.round(x), Math.round(y), w, h);
    g.restore();
  }

  function shadow(g, cx, y, w) {
    g.fillStyle = 'rgba(20,30,20,0.30)';
    g.beginPath();
    g.ellipse(cx, y, w, w * 0.4, 0, 0, Math.PI * 2);
    g.fill();
  }

  function bar(g, x, y, w, ratio, color) {
    g.fillStyle = '#1a1a22'; g.fillRect(x - 1, y - 1, w + 2, 5);
    g.fillStyle = '#4a2a2a'; g.fillRect(x, y, w, 3);
    g.fillStyle = color; g.fillRect(x, y, Math.round(w * clamp(ratio, 0, 1)), 3);
  }

  /* ------------------------------ 地图 ------------------------------ */

  function drawMap(s, time, moving) {
    const m = s.map();
    const rows = m.rows, cols = rows[0].length;
    const mapW = cols * 16, mapH = rows.length * 16;

    // 相机
    const px = s.pos.x * 16 + 8, py = s.pos.y * 16 + 8;
    cam.x = mapW <= W ? (mapW - W) / 2 : clamp(px - W / 2, 0, mapW - W);
    cam.y = mapH <= H ? (mapH - H) / 2 : clamp(py - H / 2, 0, mapH - H);
    if (fx.shake > 0) {
      cam.x += (Math.random() - 0.5) * 5 * fx.shake;
      cam.y += (Math.random() - 0.5) * 5 * fx.shake;
    }
    const ox = Math.round(-cam.x), oy = Math.round(-cam.y);
    const x0 = Math.max(0, Math.floor(cam.x / 16) - 1), x1 = Math.min(cols - 1, Math.ceil((cam.x + W) / 16) + 1);
    const y0 = Math.max(0, Math.floor(cam.y / 16) - 1), y1 = Math.min(rows.length - 1, Math.ceil((cam.y + H) / 16) + 1);

    // 地面层
    const waterFrame = Math.floor(time * 1.5) % 2;
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const ch = rows[ty][tx];
        let c = assets.flat[ch];
        if (!c && (assets.tall[ch] || assets.build[ch])) c = assets.flat['.']; // 高物/建筑底下先铺草地
        if (!c) continue;
        const img = Array.isArray(c) ? c[waterFrame] : c;
        ctx.drawImage(img, tx * 16 + ox, ty * 16 + oy);
      }
    }

    // Y 排序层：高 sprite / 建筑 / 实体 / 玩家
    const list = [];
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const ch = rows[ty][tx];
        if (assets.tall[ch]) list.push({ y: ty * 16 + 16, fn: () => ctx.drawImage(assets.tall[ch], tx * 16 + ox, ty * 16 - 8 + oy) });
        else if (assets.build[ch]) list.push({ y: ty * 16 + 16, fn: () => ctx.drawImage(assets.build[ch], tx * 16 + ox, ty * 16 + oy) });
      }
    }
    for (const e of m.entities) {
      if (e.x < x0 - 1 || e.x > x1 + 1 || e.y < y0 - 1 || e.y > y1 + 1) continue;
      list.push({ y: e.y * 16 + 16, fn: () => drawEntity(e, s, time, ox, oy) });
    }
    // 玩家
    const bob = moving ? (Math.floor(time * 7) % 2 ? -1 : 0) : 0;
    list.push({
      y: s.pos.y * 16 + 16,
      fn: () => {
        const cx = s.pos.x * 16 + 8 + ox, cy = s.pos.y * 16 + 16 + oy + bob;
        shadow(ctx, cx, s.pos.y * 16 + 15 + oy, 5);
        const dir = s.facing === 'up' ? 'up' : s.facing === 'down' ? 'down' : 'side';
        const c = assets.chars[s.charId][dir];
        sprite(ctx, c, cx - 8, cy - 16, { flip: s.facing === 'left' });
      },
    });
    list.sort((a, b) => a.y - b.y);
    for (const it of list) it.fn();
  }

  function drawEntity(e, s, time, ox, oy) {
    const px = e.x * 16 + ox, py = e.y * 16 + oy;
    if (e.type === 'npc' || e.type === 'shop' || e.type === 'inn') {
      const key = NPC_SPRITE[e.id] || NPC_SPRITE[e.type] || 'generic';
      shadow(ctx, px + 8, py + 15, 5);
      sprite(ctx, assets.npcs[key] || assets.npcs.generic, px, py - 1 + ((Math.floor(time * 2) % 2) && e.type !== 'npc' ? 0 : 0));
      if (e.type === 'shop' || e.type === 'inn') {
        // 招牌：金/蓝小幡 + 一字
        ctx.fillStyle = e.type === 'shop' ? '#d9b45a' : '#5a8ab0';
        ctx.fillRect(px + 6, py - 8, 4, 6);
        ctx.fillStyle = '#1a1a22';
        ctx.font = '5px sans-serif';
        ctx.fillText(e.type === 'shop' ? '铺' : '栈', px + 6.5, py - 3.5);
      }
    } else if (e.type === 'boss') {
      const c = assets.enemySprites[e.eid];
      shadow(ctx, px + 8, py + 15, 6);
      sprite(ctx, c, px, py - 1, { flip: s.pos.x < e.x });
      // 头目微光
      if (!s.flags['boss_' + s.chapter]) {
        ctx.fillStyle = `rgba(217,80,60,${0.25 + 0.15 * Math.sin(time * 4)})`;
        ctx.fillRect(px + 2, py + 1, 12, 2);
      }
    } else if (e.type === 'chest') {
      const opened = !!s.flags['chest_' + e.id];
      shadow(ctx, px + 8, py + 14, 5);
      ctx.fillStyle = '#6a4a2a'; ctx.fillRect(px + 3, py + 6, 10, 8);
      ctx.fillStyle = '#8a6a3a'; ctx.fillRect(px + 3, py + (opened ? 3 : 5), 10, opened ? 4 : 3);
      ctx.fillStyle = '#d9b45a'; ctx.fillRect(px + 7, py + 8, 2, 3);
      ctx.fillStyle = '#1a1a22'; ctx.fillRect(px + 3, py + 13, 10, 1);
    } else if (e.type === 'exit') {
      const open = !!s.flags['boss_' + s.chapter];
      // 牌坊：双柱 + 横梁；开启后金色微光
      ctx.fillStyle = '#6a4a2a';
      ctx.fillRect(px + 2, py - 6, 2, 22); ctx.fillRect(px + 12, py - 6, 2, 22);
      ctx.fillStyle = open ? '#d9b45a' : '#8a6a4a';
      ctx.fillRect(px, py - 8, 16, 3);
      if (open) {
        ctx.fillStyle = `rgba(217,180,90,${0.3 + 0.2 * Math.sin(time * 3)})`;
        ctx.fillRect(px + 4, py - 4, 8, 20);
      }
    }
  }

  /* ------------------------------ 战斗 ------------------------------ */

  const anchors = { e: { x: 0, y: 0 }, p: { x: 0, y: 0 } };

  function drawBattle(s, time) {
    const b = s.battle;
    if (!b) return;
    const sky = SKIES[s.chapter] || SKIES[0];
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, sky[0]); grad.addColorStop(1, sky[1]);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);

    // 远山剪影 + 地面
    ctx.fillStyle = 'rgba(60,70,90,0.45)';
    for (let i = 0; i < 4; i++) {
      const mx = 20 + i * 100, mh = 40 + (i % 2) * 22;
      ctx.beginPath();
      ctx.moveTo(mx - 50, 150); ctx.lineTo(mx, 150 - mh); ctx.lineTo(mx + 50, 150);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#3f5a35'; ctx.fillRect(0, 150, W, H - 150);
    ctx.fillStyle = '#4a6a3d'; ctx.fillRect(0, 150, W, 4);

    // 敌（右侧，Boss 放大）
    const eScale = b.boss ? 4 : 3;
    const ew = 16 * eScale;
    const ex = Math.round(W * 0.68 - ew / 2), ey = Math.round(H * 0.34 - ew / 2);
    shadow(ctx, ex + ew / 2, ey + ew + 2, ew * 0.35);
    sprite(ctx, assets.enemySprites[b.eid], ex, ey, { flip: true, scale: eScale });
    if (fx.flashE > 0) {
      ctx.fillStyle = `rgba(255,255,255,${0.65 * fx.flashE})`;
      ctx.fillRect(ex, ey, ew, ew);
    }
    bar(ctx, ex + ew / 2 - 24, ey - 8, 48, b.ehp / b.emax, b.boss ? '#d9503c' : '#c95a4a');
    ctx.fillStyle = '#1a1a22';
    ctx.font = '7px sans-serif';
    ctx.fillText(b.def.name, ex + ew / 2 - 14, ey - 11);

    // 我（左侧）
    const pScale = 3;
    const pw = 16 * pScale;
    const pxx = Math.round(W * 0.26 - pw / 2), pyy = Math.round(H * 0.66 - pw / 2);
    shadow(ctx, pxx + pw / 2, pyy + pw + 2, pw * 0.35);
    sprite(ctx, assets.chars[s.charId].side, pxx, pyy, { scale: pScale });
    if (fx.flashP > 0) {
      ctx.fillStyle = `rgba(255,255,255,${0.65 * fx.flashP})`;
      ctx.fillRect(pxx, pyy, pw, pw);
    }
    const st = s.maxStats();
    bar(ctx, pxx + pw / 2 - 24, pyy - 8, 48, s.hp / st.hpMax, '#5aa45a');

    anchors.e = { x: ex + ew / 2, y: ey };
    anchors.p = { x: pxx + pw / 2, y: pyy };
  }

  /* ------------------------------ 标题/结局背景 ------------------------------ */

  function drawTitle(time) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#2a3a5a'); grad.addColorStop(0.6, '#6a7aa0'); grad.addColorStop(1, '#c9b98a');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    // 月
    ctx.fillStyle = '#e8e0c9';
    ctx.beginPath(); ctx.arc(W - 60, 40, 14, 0, Math.PI * 2); ctx.fill();
    // 远山两层
    ctx.fillStyle = 'rgba(40,50,70,0.7)';
    for (let i = 0; i < 5; i++) {
      const mx = i * 90 - 20, mh = 50 + (i % 3) * 24;
      ctx.beginPath(); ctx.moveTo(mx - 55, H); ctx.lineTo(mx, H - mh); ctx.lineTo(mx + 55, H); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(25,32,48,0.85)';
    for (let i = 0; i < 4; i++) {
      const mx = i * 120 + 30, mh = 34 + (i % 2) * 18;
      ctx.beginPath(); ctx.moveTo(mx - 60, H); ctx.lineTo(mx, H - mh); ctx.lineTo(mx + 60, H); ctx.closePath(); ctx.fill();
    }
    // 流云
    ctx.fillStyle = 'rgba(232,224,201,0.25)';
    const cx = ((time * 6) % (W + 80)) - 40;
    ctx.fillRect(cx, 30, 46, 5); ctx.fillRect(cx + 10, 36, 30, 4);
    ctx.fillRect(W - cx - 20, 58, 40, 5);
  }

  /* ------------------------------ 总入口 ------------------------------ */

  function draw(s, scene, time, dt, moving) {
    if (fx.shake > 0) fx.shake = Math.max(0, fx.shake - dt * 2.2);
    if (fx.flashE > 0) fx.flashE = Math.max(0, fx.flashE - dt * 5);
    if (fx.flashP > 0) fx.flashP = Math.max(0, fx.flashP - dt * 5);

    ctx.clearRect(0, 0, W, H);
    if (scene === 'map' || scene === 'dialogue' || scene === 'shop' || scene === 'inn' || scene === 'pause') {
      drawMap(s, time, moving);
    } else if (scene === 'battle') {
      drawBattle(s, time);
    } else {
      drawTitle(time);
    }
  }

  return {
    W, H, setAssets, draw, fx, cam, anchors,
    // 内部坐标 → 页面 CSS 坐标（DOM 浮标用）
    screenOf(wx, wy, rect) {
      const scale = rect.width / W;
      return { x: rect.left + (wx - cam.x) * scale, y: rect.top + (wy - cam.y) * scale };
    },
    battleAnchor(which, rect) {
      const scale = rect.width / W;
      const a = anchors[which];
      return { x: rect.left + a.x * scale, y: rect.top + a.y * scale };
    },
  };
}