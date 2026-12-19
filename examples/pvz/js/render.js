/* 植物大战僵尸（pvz）· 渲染层：Canvas 2D，读引擎状态 + 精灵表（缺失走 emoji/色块兜底）
 * 布局：顶部种子栏（阳光计数 + 10 卡片 + 铲子）→ 5×9 草坪 → 底部波次进度条。 */

import { CANVAS, GRID, RULES, PLANTS, ZOMBIES, CARDS, LEVELS } from './config.js';

const PLANT_EMOJI = {
  sunflower: '🌻', peashooter: '🌱', wallnut: '🥜', snowpea: '❄️', potatomine: '🥔',
  cherrybomb: '🍒', jalapeno: '🌶️', repeater: '🌿', chomper: '🪴', threepeater: '🎍',
};
const CARD_ICON = {
  sunflower: 'card-sunflower', peashooter: 'card-peashooter', wallnut: 'card-wallnut',
  snowpea: 'card-snowpea', potatomine: 'card-potatomine', cherrybomb: 'card-cherrybomb',
  jalapeno: 'card-jalapeno', repeater: 'card-repeater', chomper: 'card-chomper', threepeater: 'card-threepeater',
};

export const LAYOUT = {
  barY: 6, barH: 84,
  sunX: 10, sunW: 96,
  cardsX: 112, cardW: 64, cardH: 80, cardGap: 4,
  shovelX: 112 + 10 * (64 + 4) + 8, shovelW: 64, shovelH: 80,
  progX: 540, progY: 584, progW: 344, progH: 12,
};

export function cardRect(i) {
  return { x: LAYOUT.cardsX + i * (LAYOUT.cardW + LAYOUT.cardGap), y: LAYOUT.barY + 2, w: LAYOUT.cardW, h: LAYOUT.cardH };
}
export function shovelRect() {
  return { x: LAYOUT.shovelX, y: LAYOUT.barY + 2, w: LAYOUT.shovelW, h: LAYOUT.shovelH };
}
export function cellRect(r, c) {
  return { x: GRID.fieldX + c * GRID.cellW, y: GRID.fieldY + r * GRID.cellH, w: GRID.cellW, h: GRID.cellH };
}
export function inRect(x, y, rc) { return x >= rc.x && x <= rc.x + rc.w && y >= rc.y && y <= rc.y + rc.h; }

export function createRenderer(canvas, sprites) {
  const ctx = canvas.getContext('2d');
  let banners = [];   // {text, t}
  let shakeT = 0, shakeMag = 0;
  let clock = 0;

  function resize() {
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    canvas.width = CANVAS.w * dpr;
    canvas.height = CANVAS.h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();

  function banner(text) { banners.push({ text, t: 0 }); }
  function shake(mag) { shakeMag = Math.max(shakeMag, mag); shakeT = 0.35; }

  function emoji(text, x, y, size) {
    ctx.font = `${size}px system-ui, "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  function drawLawn() {
    // 房子/小推车区
    ctx.fillStyle = '#5d4a36';
    ctx.fillRect(0, GRID.fieldY, GRID.fieldX, GRID.rows * GRID.cellH);
    ctx.fillStyle = '#7a6248';
    ctx.fillRect(0, GRID.fieldY, 18, GRID.rows * GRID.cellH);
    // 草坪条纹
    for (let r = 0; r < GRID.rows; r++) {
      ctx.fillStyle = r % 2 ? '#3e8948' : '#4c9a52';
      ctx.fillRect(GRID.fieldX, GRID.fieldY + r * GRID.cellH, GRID.cols * GRID.cellW, GRID.cellH);
    }
    // 右侧出怪区
    ctx.fillStyle = '#2f6b37';
    ctx.fillRect(GRID.fieldX + GRID.cols * GRID.cellW, GRID.fieldY, CANVAS.w - GRID.fieldX - GRID.cols * GRID.cellW, GRID.rows * GRID.cellH);
    // 网格线（淡）
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    for (let c = 1; c < GRID.cols; c++) {
      ctx.beginPath();
      ctx.moveTo(GRID.fieldX + c * GRID.cellW, GRID.fieldY);
      ctx.lineTo(GRID.fieldX + c * GRID.cellW, GRID.fieldY + GRID.rows * GRID.cellH);
      ctx.stroke();
    }
  }

  function drawSeedBar(s) {
    ctx.fillStyle = '#6b4f2f';
    ctx.fillRect(0, 0, CANVAS.w, LAYOUT.barY + LAYOUT.barH + 6);
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(4, LAYOUT.barY, CANVAS.w - 8, LAYOUT.barH);
    // 阳光计数
    ctx.fillStyle = '#f7d954';
    ctx.beginPath();
    ctx.arc(LAYOUT.sunX + 30, LAYOUT.barY + 30, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff8d0';
    ctx.beginPath();
    ctx.arc(LAYOUT.sunX + 30, LAYOUT.barY + 30, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2c18';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(s.sun), LAYOUT.sunX + 48, LAYOUT.barY + 66);
    // 卡片
    CARDS.forEach((type, i) => {
      const def = PLANTS[type];
      const rc = cardRect(i);
      const cd = s.cards[type];
      const afford = s.sun >= def.cost;
      ctx.fillStyle = s.selected === type ? '#cfe8a4' : '#e8d9b0';
      ctx.fillRect(rc.x, rc.y, rc.w, rc.h);
      ctx.strokeStyle = s.selected === type ? '#3f7d20' : '#9a7b4f';
      ctx.lineWidth = s.selected === type ? 3 : 1.5;
      ctx.strokeRect(rc.x + 1, rc.y + 1, rc.w - 2, rc.h - 2);
      // 图标：可用=彩色卡面，冷却/买不起=灰色卡面（原版种子栏两态）
      const icon = CARD_ICON[type];
      const usable = afford && cd <= 0;
      let drew = sprites.draw(ctx, usable ? icon : `${icon}-gray`, rc.x + 6, rc.y + 6, rc.w - 12, rc.h - 26, clock);
      if (!drew) drew = sprites.draw(ctx, icon, rc.x + 6, rc.y + 6, rc.w - 12, rc.h - 26, clock);
      if (!drew) emoji(PLANT_EMOJI[type], rc.x + rc.w / 2, rc.y + 30, 30);
      // 花费
      ctx.fillStyle = afford ? '#3a2c18' : '#a33';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(def.cost), rc.x + rc.w / 2, rc.y + rc.h - 11);
      // 冷却遮罩（自上而下消退）
      if (cd > 0) {
        const frac = cd / def.cd;
        ctx.fillStyle = 'rgba(20,20,30,0.55)';
        ctx.fillRect(rc.x + 1, rc.y + 1, rc.w - 2, (rc.h - 2) * frac);
      } else if (!afford) {
        ctx.fillStyle = 'rgba(20,20,30,0.35)';
        ctx.fillRect(rc.x + 1, rc.y + 1, rc.w - 2, rc.h - 2);
      }
    });
    // 铲子
    const sh = shovelRect();
    ctx.fillStyle = s.shovel ? '#ffd76e' : '#e8d9b0';
    ctx.fillRect(sh.x, sh.y, sh.w, sh.h);
    ctx.strokeStyle = s.shovel ? '#b8860b' : '#9a7b4f';
    ctx.lineWidth = s.shovel ? 3 : 1.5;
    ctx.strokeRect(sh.x + 1, sh.y + 1, sh.w - 2, sh.h - 2);
    emoji('🪏', sh.x + sh.w / 2, sh.y + sh.h / 2 - 6, 30);
  }

  function drawMowers(s) {
    for (const m of s.mowers) {
      if (m.phase === 'gone') continue;
      const y = GRID.fieldY + (m.r + 0.5) * GRID.cellH;
      ctx.fillStyle = '#b03a2e';
      ctx.fillRect(m.x - 20, y - 16, 40, 26);
      ctx.fillStyle = '#555';
      ctx.beginPath();
      ctx.arc(m.x - 10, y + 12, 7, 0, Math.PI * 2);
      ctx.arc(m.x + 10, y + 12, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlants(s) {
    const list = [...s.plants.values()].sort((a, b) => a.r - b.r || a.c - b.c);
    for (const p of list) {
      const rc = cellRect(p.r, p.c);
      const cx = rc.x + rc.w / 2, cy = rc.y + rc.h / 2 + 6;
      const def = PLANTS[p.type];
      // 土豆雷未就绪/大嘴花消化中：半透明提示
      if ((p.type === 'potatomine' && p.armT > 0) || (p.type === 'chomper' && p.digestT > 0)) ctx.globalAlpha = 0.55;
      let name = `plant-${p.type}`;
      if (p.type === 'chomper' && p.digestT > 0) name = 'plant-chomper-digest';
      if (p.type === 'potatomine' && p.armT > 0) name = 'plant-potatomine-notready';
      if (!sprites.draw(ctx, name, rc.x + 8, rc.y + 8, rc.w - 16, rc.h - 14, clock + p.r * 0.37 + p.c * 0.11)) {
        emoji(PLANT_EMOJI[p.type], cx, cy, p.type === 'wallnut' ? 44 : 40);
      }
      ctx.globalAlpha = 1;
      // 坚果损伤阶段
      if (p.type === 'wallnut') {
        const frac = p.hp / def.hp;
        if (frac < 0.66) {
          ctx.strokeStyle = 'rgba(60,35,10,0.8)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx - 14, cy - 18); ctx.lineTo(cx - 4, cy - 2); ctx.lineTo(cx - 12, cy + 12);
          ctx.stroke();
        }
        if (frac < 0.33) {
          ctx.beginPath();
          ctx.moveTo(cx + 16, cy - 14); ctx.lineTo(cx + 6, cy + 4); ctx.lineTo(cx + 14, cy + 16);
          ctx.stroke();
        }
      }
    }
  }

  function drawZombies(s) {
    const list = [...s.zombies].sort((a, b) => a.r - b.r || b.x - a.x);
    for (const z of list) {
      const y = GRID.fieldY + (z.r + 0.5) * GRID.cellH;
      const def = ZOMBIES[z.type];
      if (z.state === 'dying') {
        ctx.save();
        ctx.globalAlpha = Math.max(0, z.deadT / 0.4);
        ctx.translate(z.x, y);
        ctx.rotate((0.4 - z.deadT) * 2.2);
        emoji('🧟', 0, -8, 46);
        ctx.restore();
        continue;
      }
      let name = `zombie-${z.type}`;
      if (z.type === 'newspaper' && z.enraged) name = 'zombie-newspaper-rage';
      else if (z.state === 'eat') name += '-eat';
      if (!sprites.draw(ctx, name, z.x - 34, y - 52, 68, 84, clock + z.id * 0.23)) {
        emoji('🧟', z.x, y - 8, 46);
        // 兜底配件
        if (z.type === 'cone') { ctx.fillStyle = '#e67e22'; ctx.beginPath(); ctx.moveTo(z.x - 14, y - 44); ctx.lineTo(z.x + 14, y - 44); ctx.lineTo(z.x, y - 66); ctx.closePath(); ctx.fill(); }
        if (z.type === 'bucket') { ctx.fillStyle = '#95a5a6'; ctx.fillRect(z.x - 15, y - 62, 30, 20); }
        if (z.type === 'newspaper' && !z.enraged) emoji('📰', z.x + 16, y - 10, 20);
        if (z.type === 'flag') emoji('🚩', z.x + 18, y - 30, 22);
      }
      // 冰冻染色
      if (z.slowT > 0) {
        ctx.fillStyle = 'rgba(120,190,255,0.35)';
        ctx.beginPath();
        ctx.arc(z.x, y - 14, 30, 0, Math.PI * 2);
        ctx.fill();
      }
      // 血条（有护甲或受伤时）
      const total = def.hp + (def.armor || 0);
      const cur = Math.max(0, z.hp) + z.armor;
      if (cur < total) {
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(z.x - 22, y - 62, 44, 5);
        ctx.fillStyle = '#e74c3c';
        ctx.fillRect(z.x - 22, y - 62, 44 * (cur / total), 5);
      }
    }
  }

  function drawPeas(s) {
    for (const pea of s.peas) {
      ctx.fillStyle = pea.snow ? '#aee2ff' : '#5cb338';
      ctx.beginPath();
      ctx.arc(pea.x, pea.y, 8, 0, Math.PI * 2);
      ctx.fill();
      if (pea.snow) {
        ctx.fillStyle = '#e8f7ff';
        ctx.beginPath();
        ctx.arc(pea.x - 2, pea.y - 2, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawSuns(s) {
    for (const sun of s.suns) {
      const pulse = 1 + 0.06 * Math.sin(clock * 4 + sun.x);
      const r = 22 * pulse;
      const g = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, r + 8);
      g.addColorStop(0, 'rgba(255,244,180,0.95)');
      g.addColorStop(0.6, 'rgba(250,214,80,0.9)');
      g.addColorStop(1, 'rgba(250,214,80,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sun.x, sun.y, r + 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f9d423';
      ctx.beginPath();
      ctx.arc(sun.x, sun.y, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawEffects(s) {
    for (const e of s.effects) {
      const k = e.t / e.dur;
      if (e.type === 'boom') {
        const rc = cellRect(e.r, e.c);
        const cx = rc.x + rc.w / 2, cy = rc.y + rc.h / 2;
        ctx.fillStyle = `rgba(255,${Math.floor(160 - 120 * k)},40,${1 - k})`;
        ctx.beginPath();
        ctx.arc(cx, cy, 30 + 90 * k, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'flame') {
        const y = GRID.fieldY + e.r * GRID.cellH;
        ctx.fillStyle = `rgba(255,${Math.floor(140 - 100 * k)},30,${0.8 * (1 - k)})`;
        ctx.fillRect(GRID.fieldX, y, GRID.cols * GRID.cellW, GRID.cellH);
      } else if (e.type === 'splat') {
        ctx.fillStyle = e.snow ? `rgba(174,226,255,${1 - k})` : `rgba(92,179,56,${1 - k})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, 6 + 10 * k, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawProgress(s) {
    const total = LEVELS[s.levelIdx].waves.length;
    const frac = total ? Math.min(1, s.waveIdx / total) : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(LAYOUT.progX, LAYOUT.progY, LAYOUT.progW, LAYOUT.progH);
    ctx.fillStyle = '#f7d954';
    ctx.fillRect(LAYOUT.progX, LAYOUT.progY, LAYOUT.progW * frac, LAYOUT.progH);
    // 旗帜波刻度
    LEVELS[s.levelIdx].waves.forEach((w, i) => {
      if (!w.flag) return;
      const x = LAYOUT.progX + LAYOUT.progW * ((i + 1) / total);
      emoji('🚩', x, LAYOUT.progY + 4, 14);
    });
    ctx.fillStyle = '#fff';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(`波次 ${s.waveIdx}/${total}`, LAYOUT.progX - 8, LAYOUT.progY + 6);
  }

  function drawBanners(dt) {
    banners = banners.filter((b) => (b.t += dt) < 2.2);
    banners.forEach((b, i) => {
      const a = b.t < 0.3 ? b.t / 0.3 : b.t > 1.7 ? (2.2 - b.t) / 0.5 : 1;
      ctx.fillStyle = `rgba(120,20,20,${0.85 * a})`;
      ctx.font = 'bold 30px system-ui, "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const y = CANVAS.h / 2 - 40 + i * 44;
      ctx.fillText(b.text, CANVAS.w / 2, y);
    });
  }

  function draw(state, dt) {
    clock += dt;
    if (shakeT > 0) shakeT -= dt;
    const s = state.engine?.s;
    ctx.clearRect(0, 0, CANVAS.w, CANVAS.h);
    ctx.save();
    if (shakeT > 0 && s) {
      ctx.translate((Math.random() - 0.5) * shakeMag, (Math.random() - 0.5) * shakeMag);
      if (shakeT <= 0) shakeMag = 0;
    }
    // 天空底色
    ctx.fillStyle = '#87ceeb';
    ctx.fillRect(0, LAYOUT.barY + LAYOUT.barH + 6, CANVAS.w, CANVAS.h);
    drawLawn();
    if (s) {
      drawMowers(s);
      drawPlants(s);
      drawZombies(s);
      drawPeas(s);
      drawSuns(s);
      drawEffects(s);
      // 种植高亮
      if (s.selected && s.hover) {
        const rc = cellRect(s.hover.r, s.hover.c);
        const ok = !s.plants.has(s.hover.r * GRID.cols + s.hover.c);
        ctx.fillStyle = ok ? 'rgba(255,255,255,0.18)' : 'rgba(255,80,80,0.22)';
        ctx.fillRect(rc.x, rc.y, rc.w, rc.h);
      }
    }
    ctx.restore();
    drawSeedBar(s || { sun: RULES.startSun, cards: {}, selected: null, shovel: false, levelIdx: 0 });
    if (s) {
      drawProgress(s);
      drawBanners(dt);
    }
  }

  return { draw, resize, banner, shake };
}