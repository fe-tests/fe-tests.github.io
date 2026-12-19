/* 植物大战僵尸（pvz）· 引擎：纯逻辑模拟，不碰 DOM
 * ENGINE-START/END 之间为可抽离到 Node 自检的纯逻辑区（仿 battle-city 约定）。
 * 固定步长由调用方累加器驱动；step(dt) 内 dt 为常数。
 * RNG：mulberry32 定种子，天空落点/波次行号可复现（selftest 依赖）。 */

/* ENGINE-START */
import { GRID, RULES, PLANTS, ZOMBIES, LEVELS, CARDS } from './config.js';

const FIELD_R = GRID.fieldX + GRID.cols * GRID.cellW; // 草坪右边界 x
const HOUSE_X = 34;                                  // 僵尸进屋线

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createEngine(levelIdx = 0, seed = 20261219) {
  const rnd = mulberry32(seed);
  const level = LEVELS[levelIdx];

  const s = {
    phase: 'playing',            // playing | paused | won | lost
    levelIdx, levelName: level.name,
    time: 0, sun: RULES.startSun,
    plants: new Map(),           // key r*cols+c → plant
    zombies: [], peas: [], suns: [], effects: [], mowers: [],
    cards: {},                   // type → 剩余冷却
    selected: null, shovel: false,
    waveIdx: 0, waveAt: RULES.waveFirst, spawnQueue: [], spawnedAll: false,
    skySunT: RULES.skySunFirst,
    stats: { killed: 0, planted: 0 },
    events: [],                  // 表现层消费：{kind:'sfx'|'banner'|'shake', ...}
    nextId: 1,
  };
  for (const t of CARDS) s.cards[t] = 0;
  for (let r = 0; r < GRID.rows; r++) s.mowers.push({ r, x: GRID.fieldX - 46, phase: 'idle' });

  // 波次表预展开成绝对时间：第 i 波在 waveAt + i*waveGap 开始（首波 RULES.waveFirst）
  const waveTimes = level.waves.map((_, i) => RULES.waveFirst + i * RULES.waveGap);

  function emit(ev) { s.events.push(ev); }
  function drainEvents() { const e = s.events; s.events = []; return e; }

  function cellKey(r, c) { return r * GRID.cols + c; }
  function plantAt(r, c) { return s.plants.get(cellKey(r, c)) || null; }
  function colOf(x) { return Math.floor((x - GRID.fieldX) / GRID.cellW); }

  function spawnZombie(type, r) {
    const def = ZOMBIES[type];
    s.zombies.push({
      id: s.nextId++, type, r,
      x: CANVAS_W() + 20 + rnd() * 30,
      hp: def.hp, armor: def.armor || 0, maxArmor: def.armor || 0,
      speed: def.speed, state: 'walk', slowT: 0, eatT: 0, deadT: 0, enraged: false,
    });
  }
  function CANVAS_W() { return GRID.fieldX + GRID.cols * GRID.cellW + 60; }

  function spawnSun(x, y, targetY) {
    s.suns.push({ x, y, targetY, value: RULES.sunValue, t: 0, state: 'fall' });
  }

  function damageZombie(z, dmg, snow) {
    if (snow) { z.slowT = Math.max(z.slowT, RULES.slowTime); }
    if (z.armor > 0) {
      z.armor -= dmg;
      if (z.armor <= 0) {
        z.armor = 0;
        if (z.type === 'newspaper' && !z.enraged) { z.enraged = true; z.speed = ZOMBIES.newspaper.rageSpeed; emit({ kind: 'banner', text: '报纸僵尸被激怒了！' }); }
      }
      return;
    }
    z.hp -= dmg;
    if (z.hp <= 0 && z.state !== 'dying') {
      z.state = 'dying'; z.deadT = 0; s.stats.killed++;
      emit({ kind: 'sfx', name: 'groan' });
    }
  }

  function explode(r, c, radiusRows, radiusCols, dmg) {
    for (const z of s.zombies) {
      if (z.state === 'dying') continue;
      const zc = colOf(z.x);
      if (Math.abs(z.r - r) <= radiusRows && Math.abs(zc - c) <= radiusCols) damageZombie(z, dmg, false);
    }
    s.effects.push({ type: 'boom', r, c, t: 0, dur: 0.6 });
    emit({ kind: 'sfx', name: 'explosion' });
    emit({ kind: 'shake', mag: 6 });
  }

  function rowBlast(r, dmg) {
    for (const z of s.zombies) if (z.r === r && z.state !== 'dying') damageZombie(z, dmg, false);
    s.effects.push({ type: 'flame', r, t: 0, dur: 0.7 });
    emit({ kind: 'sfx', name: 'explosion' });
    emit({ kind: 'shake', mag: 5 });
  }

  function firePea(p, rows) {
    for (const r of rows) {
      if (r < 0 || r >= GRID.rows) continue;
      s.peas.push({ r, x: GRID.fieldX + (p.c + 0.72) * GRID.cellW, y: GRID.fieldY + (p.r + 0.38) * GRID.cellH, dmg: PLANTS[p.type].dmg, snow: p.type === 'snowpea' });
    }
    emit({ kind: 'sfx', name: 'shoot' });
  }

  /* ---------- 每帧推进 ---------- */
  function step(dt) {
    if (s.phase !== 'playing') return;
    s.time += dt;

    // 天空阳光
    s.skySunT -= dt;
    if (s.skySunT <= 0) {
      s.skySunT = RULES.skySunPeriod;
      spawnSun(GRID.fieldX + 30 + rnd() * (GRID.cols * GRID.cellW - 60), -20, GRID.fieldY + 40 + rnd() * (GRID.rows * GRID.cellH - 80));
    }

    // 卡片冷却
    for (const t of CARDS) if (s.cards[t] > 0) s.cards[t] = Math.max(0, s.cards[t] - dt);

    // 波次出怪：波次表展开进队列；队列排空与「是否还有新波」无关（末波入队后仍要放完）
    if (!s.spawnedAll) {
      while (s.waveIdx < level.waves.length && s.time >= waveTimes[s.waveIdx]) {
        const w = level.waves[s.waveIdx];
        let at = s.time;
        for (const [type, n] of w.types) {
          for (let i = 0; i < n; i++) { s.spawnQueue.push({ type, at: at + i * w.gap, r: Math.floor(rnd() * GRID.rows) }); }
          at += n * w.gap * 0.4;
        }
        if (w.flag) emit({ kind: 'banner', text: '一大波僵尸正在接近！' });
        s.waveIdx++;
        if (s.waveIdx >= level.waves.length) s.spawnedAll = true;
      }
    }
    for (let i = s.spawnQueue.length - 1; i >= 0; i--) {
      if (s.time >= s.spawnQueue[i].at) { spawnZombie(s.spawnQueue[i].type, s.spawnQueue[i].r); s.spawnQueue.splice(i, 1); }
    }

    // 植物行为
    for (const [key, p] of s.plants) {
      const def = PLANTS[p.type];
      const px = GRID.fieldX + (p.c + 0.5) * GRID.cellW;
      if (p.type === 'sunflower') {
        p.prodT += dt;
        const first = p.prodCount === 0 ? def.firstAt : def.period;
        if (p.prodT >= first) { p.prodT = 0; p.prodCount++; spawnSun(px + (rnd() - 0.5) * 30, GRID.fieldY + (p.r + 0.45) * GRID.cellH, GRID.fieldY + (p.r + 0.55) * GRID.cellH); }
      } else if (p.type === 'peashooter' || p.type === 'snowpea' || p.type === 'repeater' || p.type === 'threepeater') {
        const target = s.zombies.some((z) => z.r === p.r && z.state !== 'dying' && z.x > px - 10 && z.x < CANVAS_W() + 40);
        p.shootT += dt;
        if (target && p.shootT >= def.period) {
          p.shootT = 0;
          if (p.type === 'repeater') { p.shotsLeft = (p.shotsLeft || 0) + 1; if (p.shotsLeft < def.shots) { /* 第二发延迟 */ p.secondT = 0.16; } else p.shotsLeft = 0; }
          const rows = p.type === 'threepeater' ? [p.r - 1, p.r, p.r + 1] : [p.r];
          firePea(p, rows);
        }
        if (p.secondT > 0) { p.secondT -= dt; if (p.secondT <= 0) firePea(p, [p.r]); }
      } else if (p.type === 'chomper') {
        if (p.digestT > 0) { p.digestT -= dt; continue; }
        const prey = s.zombies.find((z) => z.r === p.r && z.state !== 'dying' && z.x > px - 20 && z.x < px + def.range * GRID.cellW);
        if (prey) { prey.state = 'dying'; prey.deadT = 0.4; s.stats.killed++; p.digestT = def.digest; emit({ kind: 'sfx', name: 'chomp' }); }
      } else if (p.type === 'potatomine') {
        if (p.armT > 0) { p.armT -= dt; continue; }
        const z = s.zombies.find((z) => z.r === p.r && z.state !== 'dying' && Math.abs(z.x - px) < GRID.cellW * 0.7);
        if (z) { explode(p.r, p.c, 0, 1, def.dmg); s.plants.delete(key); }
      } else if (p.type === 'cherrybomb' || p.type === 'jalapeno') {
        p.fuseT -= dt;
        if (p.fuseT <= 0) {
          s.plants.delete(key);
          if (p.type === 'cherrybomb') explode(p.r, p.c, 1, 1, def.dmg); else rowBlast(p.r, def.dmg);
        }
      }
    }

    // 豌豆飞行与命中
    for (let i = s.peas.length - 1; i >= 0; i--) {
      const pea = s.peas[i];
      pea.x += RULES.peaSpeed * dt;
      if (pea.x > CANVAS_W() + 20) { s.peas.splice(i, 1); continue; }
      let hit = null;
      for (const z of s.zombies) {
        if (z.r !== pea.r || z.state === 'dying') continue;
        if (pea.x >= z.x - 10 && pea.x <= z.x + 30 && (!hit || z.x < hit.x)) hit = z;
      }
      if (hit) { damageZombie(hit, pea.dmg, pea.snow); s.effects.push({ type: 'splat', x: pea.x, y: pea.y, snow: pea.snow, t: 0, dur: 0.25 }); s.peas.splice(i, 1); }
    }

    // 僵尸移动 / 啃食 / 死亡
    for (let i = s.zombies.length - 1; i >= 0; i--) {
      const z = s.zombies[i];
      if (z.state === 'dying') { z.deadT -= dt; if (z.deadT <= 0) s.zombies.splice(i, 1); continue; }
      if (z.slowT > 0) z.slowT -= dt;
      const speed = z.speed * (z.slowT > 0 ? RULES.slowFactor : 1);
      // 啃食：嘴部所在格若有植物
      const mouthX = z.x - 26;
      const c = colOf(mouthX);
      const plant = c >= 0 && c < GRID.cols ? plantAt(z.r, c) : null;
      if (plant) {
        z.state = 'eat'; z.eatT += dt;
        plant.hp -= RULES.eatDps * dt;
        if (plant.hp <= 0) { s.plants.delete(cellKey(z.r, c)); z.state = 'walk'; emit({ kind: 'sfx', name: 'chomp' }); }
      } else {
        z.state = 'walk';
        z.x -= speed * dt;
      }
      // 小推车 / 进屋
      const mower = s.mowers[z.r];
      if (z.x < GRID.fieldX + 8 && mower.phase === 'idle') {
        mower.phase = 'run'; emit({ kind: 'sfx', name: 'mower' });
      }
      if (z.x < HOUSE_X && mower.phase === 'gone') { s.phase = 'lost'; emit({ kind: 'sfx', name: 'lose' }); }
    }

    // 小推车
    for (const m of s.mowers) {
      if (m.phase !== 'run') continue;
      m.x += RULES.mowerSpeed * dt;
      for (const z of s.zombies) if (z.r === m.r && z.state !== 'dying' && z.x < m.x + 34) damageZombie(z, 99999, false);
      if (m.x > CANVAS_W() + 40) m.phase = 'gone';
    }

    // 阳光落地与存活
    for (let i = s.suns.length - 1; i >= 0; i--) {
      const sun = s.suns[i];
      if (sun.state === 'fall') {
        sun.y += 60 * dt;
        if (sun.y >= sun.targetY) { sun.y = sun.targetY; sun.state = 'idle'; sun.t = 0; }
      } else {
        sun.t += dt;
        if (sun.t > RULES.sunLife) s.suns.splice(i, 1);
      }
    }

    // 特效计时
    for (let i = s.effects.length - 1; i >= 0; i--) {
      const e = s.effects[i];
      e.t += dt;
      if (e.t > e.dur) s.effects.splice(i, 1);
    }

    // 胜利判定
    if (s.spawnedAll && s.spawnQueue.length === 0 && s.zombies.length === 0 && s.phase === 'playing') {
      s.phase = 'won'; emit({ kind: 'sfx', name: 'win' });
    }
  }

  /* ---------- 玩家操作 ---------- */
  function selectCard(type) {
    if (s.phase !== 'playing') return;
    s.shovel = false;
    s.selected = s.selected === type ? null : type;
  }
  function toggleShovel() {
    if (s.phase !== 'playing') return;
    s.selected = null;
    s.shovel = !s.shovel;
  }
  function plantAtCell(r, c) {
    if (s.phase !== 'playing' || !s.selected) return false;
    const type = s.selected;
    const def = PLANTS[type];
    if (plantAt(r, c) || s.sun < def.cost || s.cards[type] > 0) return false;
    s.sun -= def.cost;
    s.cards[type] = def.cd;
    s.stats.planted++;
    const p = { type, r, c, hp: def.hp, shootT: def.period || 0, prodT: 0, prodCount: 0, secondT: 0, shotsLeft: 0, digestT: 0, armT: def.armTime || 0, fuseT: def.fuse || 0 };
    s.plants.set(cellKey(r, c), p);
    s.selected = null;
    emit({ kind: 'sfx', name: 'plant' });
    return true;
  }
  function shovelAt(r, c) {
    if (s.phase !== 'playing' || !s.shovel) return false;
    const p = plantAt(r, c);
    if (!p) return false;
    s.plants.delete(cellKey(r, c));
    s.shovel = false;
    emit({ kind: 'sfx', name: 'chomp' });
    return true;
  }
  function collectSunAt(x, y) {
    if (s.phase !== 'playing') return false;
    for (let i = s.suns.length - 1; i >= 0; i--) {
      const sun = s.suns[i];
      if (sun.state !== 'idle') continue;
      const dx = sun.x - x, dy = sun.y - y;
      if (dx * dx + dy * dy <= RULES.sunRadius * RULES.sunRadius) {
        s.sun += sun.value;
        s.suns.splice(i, 1);
        emit({ kind: 'sfx', name: 'collect' });
        return true;
      }
    }
    return false;
  }

  return { s, step, drainEvents, selectCard, toggleShovel, plantAtCell, shovelAt, collectSunAt, waveTimes };
}
/* ENGINE-END */