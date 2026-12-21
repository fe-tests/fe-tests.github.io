#!/usr/bin/env node
/**
 * selftest.mjs —— 天龙八部 · 像素江湖 纯逻辑自检（Node 直跑，无需浏览器）
 * 用法：node examples/tianlong-rpg/tools/selftest.mjs
 * 断言：数值曲线 / 伤害与战斗结算（定种子复现）/ 地图数据完整性 + BFS 连通 / 存档往返 / 剧情数据引用。
 */
import {
  CHARS, CHAR_IDS, MAX_LV, SKILLS, ITEMS, EQUIP, SLOTS, ENEMIES, WILD,
  expNeed, calcDamage,
} from '../js/data.js';
import { MAPS, TILES } from '../js/maps.js';
import { NPCS, STORY } from '../js/story.js';
import { createState } from '../js/state.js';

let failures = 0;
function ok(cond, name) {
  if (cond) console.log(`  ✓ ${name}`);
  else { failures++; console.error(`  ✗ ${name}`); }
}

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

console.log('tianlong-rpg selftest');

/* 1) 数值与数据表 */
{
  ok(CHAR_IDS.length === 3 && CHAR_IDS.every((id) => CHARS[id]), '三角色齐备');
  ok(CHAR_IDS.every((id) => CHARS[id].skills.every((sid) => SKILLS[sid])), '角色招式引用合法');
  ok(Object.values(SKILLS).every((sk) => sk.mp > 0 && sk.power > 0 && sk.lv >= 3 && sk.lv <= 12), '招式字段合法（mp/power/lv）');
  let mono = true;
  for (let lv = 1; lv < MAX_LV; lv++) if (expNeed(lv + 1) <= expNeed(lv)) mono = false;
  ok(mono && expNeed(1) === 5, '升级曲线单调递增（need(1)=5）');
  ok(Object.values(ITEMS).every((it) => it.price > 0), '物品价格合法');
  ok(SLOTS.every((sl) => EQUIP[sl].length === 3), '装备三槽各三阶');
  ok(WILD.length === MAPS.length && WILD.length === 5, '遇敌表与地图数一致（5 章）');
  ok(WILD.every((w) => w.pool.every((id) => ENEMIES[id] && !ENEMIES[id].boss)), '野怪池引用合法且非 Boss');
  ok(Object.values(ENEMIES).filter((e) => e.boss).length === 5, 'Boss 恰 5 个');
  const d = calcDamage(10, 0, 1, mulberry32(1));
  ok(d >= 9 && d <= 11, `伤害公式区间（10 攻 vs 0 防 → ${d}）`);
  ok(calcDamage(1, 100, 1, mulberry32(1)) === 1, '伤害下限为 1');
}

/* 2) 地图数据 + BFS 连通 */
{
  let shapeOk = true, tileOk = true;
  for (const m of MAPS) {
    if (m.rows.length !== 17) shapeOk = false;
    for (const row of m.rows) {
      if (row.length !== 26) shapeOk = false;
      for (const ch of row) if (!TILES[ch]) tileOk = false;
    }
  }
  ok(shapeOk, '每图 26×17 矩形');
  ok(tileOk, '瓦片字符全部有定义');

  const walk = (m, x, y) => y >= 0 && y < m.rows.length && x >= 0 && x < m.rows[0].length && !TILES[m.rows[y][x]].solid;
  let entOk = true, unique = true;
  const chestIds = new Set();
  for (const m of MAPS) {
    if (!walk(m, m.spawn.x, m.spawn.y)) entOk = false;
    for (const e of m.entities) {
      if (!walk(m, e.x, e.y)) entOk = false;
      if (e.type === 'chest') {
        if (chestIds.has(m === MAPS[0] ? e.id : m.name + e.id)) unique = false;
        chestIds.add(m.name + e.id);
        if (e.loot.item && !ITEMS[e.loot.item]) entOk = false;
      }
      if (e.type === 'npc' && !NPCS[e.id]) entOk = false;
      if (e.type === 'boss' && !ENEMIES[e.eid]) entOk = false;
    }
    const bosses = m.entities.filter((e) => e.type === 'boss');
    const exits = m.entities.filter((e) => e.type === 'exit');
    if (bosses.length !== 1 || exits.length !== 1) entOk = false;
  }
  ok(entOk, '实体落点可走 / 引用合法 / 每图恰一 Boss 一出口');
  ok(unique, '宝箱 id 不重复');

  // BFS：出生点 → Boss / 出口 / 其余实体
  let reachOk = true;
  for (const m of MAPS) {
    const seen = new Set([m.spawn.y * 26 + m.spawn.x]);
    const q = [m.spawn];
    while (q.length) {
      const { x, y } = q.pop();
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const nx = x + dx, ny = y + dy, k = ny * 26 + nx;
        if (walk(m, nx, ny) && !seen.has(k)) { seen.add(k); q.push({ x: nx, y: ny }); }
      }
    }
    for (const e of m.entities) if (!seen.has(e.y * 26 + e.x)) reachOk = false;
  }
  ok(reachOk, 'BFS：出生点可达全部实体（含 Boss 与出口）');
}

/* 3) 剧情数据 */
{
  ok(STORY.length === 5, '五章剧情');
  let linesOk = true;
  const lastCi = STORY.length - 1;
  for (let ci = 0; ci < STORY.length; ci++) {
    const ch = STORY[ci];
    for (const key of ['intro', 'bossPre', 'bossPost']) {
      if (!Array.isArray(ch[key]) || !ch[key].length) linesOk = false;
    }
    if (!ch.exitHint) linesOk = false;
    // 终章无 outro（出口直接进结局），其余章必须有
    if (ci < lastCi && (!Array.isArray(ch.outro) || !ch.outro.length)) linesOk = false;
    const lines = ci < lastCi
      ? [...ch.intro, ...ch.bossPre, ...ch.bossPost, ...ch.outro]
      : [...ch.intro, ...ch.bossPre, ...ch.bossPost, ...ch.ending.common];
    for (const line of lines) {
      if (!line.text && !line.byChar) linesOk = false;
      if (line.byChar) {
        for (const id of CHAR_IDS) if (!line.byChar[id]) linesOk = false;
      }
    }
  }
  ok(linesOk, '每章 intro/bossPre/bossPost/exitHint 齐备（终章 ending 代 outro），byChar 三角色全覆盖');
  const last = STORY[4];
  ok(CHAR_IDS.every((id) => last.ending[id]) && last.ending.common, '结局含三角色 + 共通段');
}

/* 4) 状态机：开局 / 成长 / 招式解锁 */
{
  const s = createState({ rng: mulberry32(42) });
  ok(s.newGame('duanyu'), 'newGame 成功');
  let st = s.maxStats();
  ok(s.hp === st.hpMax && s.mp === st.mpMax, '开局满血满蓝');
  ok(s.skills().length === 0, '1 级尚无招式');
  s.lv = 3;
  ok(s.skills().includes('bmsg'), '3 级解锁北冥神功');
  s.lv = 2;
  ok(!s.skills().includes('bmsg'), '招式随等级回退（派生）');
  s.lv = 1;
  s.exp = expNeed(1) + expNeed(2);
  // 借一场战斗吃满经验：直接模拟升级循环
  let guard = 0;
  while (s.lv < 3 && guard++ < 10) {
    s.exp -= expNeed(s.lv); s.lv++;
  }
  st = s.maxStats();
  ok(s.lv === 3 && st.hpMax > CHARS.duanyu.base.hp, '升级后属性成长');
}

/* 5) 战斗：定种子复现 / 胜 / 逃 / 败 / 物品 / 内力不足 */
{
  const mk = (seed) => createState({ rng: mulberry32(seed) });
  // 胜：山贼
  let s = mk(7);
  s.newGame('qiaofeng');
  s.startBattle('shanzel');
  let ev = [], rounds = 0;
  while (!s.battle.over && rounds++ < 40) ev = s.battleAction({ kind: 'attack' });
  ok(s.battle && s.battle.over === 'win', `攻击至胜（${rounds} 回合）`);
  ok(s.won === 1 && s.gold > 60 && s.exp > 0, '胜场/金币/经验入账');
  const r = s.endBattle();
  ok(r.result === 'win' && s.scene === 'map', 'endBattle 回地图');
  // 逃：rng 恒 0.05 < 0.6 必成；恒 0.95 必败
  s = mk(1); s.rngForce = null;
  const s2 = createState({ rng: () => 0.05 });
  s2.newGame('duanyu');
  s2.startBattle('epu');
  s2.battleAction({ kind: 'flee' });
  ok(s2.battle.over === 'flee', '逃跑成功（低 rng）');
  const s3 = createState({ rng: () => 0.95 });
  s3.newGame('duanyu');
  s3.startBattle('epu');
  s3.battleAction({ kind: 'flee' });
  ok(s3.battle.over === null, '逃跑失败（高 rng）——回合继续');
  // Boss 不可逃
  const s4 = mk(3);
  s4.newGame('xuzhu');
  s4.startBattle('dyq');
  const evF = s4.battleAction({ kind: 'flee' });
  ok(s4.battle.over === null && evF.some((e) => e.text && e.text.includes('退无可退')), 'Boss 战逃跑被挡');
  // 物品
  const s5 = mk(5);
  s5.newGame('duanyu');
  s5.startBattle('shanzel');
  s5.hp = 1;
  const before = s5.items.jinc;
  s5.battleAction({ kind: 'item', id: 'jinc' });
  ok(s5.items.jinc === before - 1 && s5.hp > 1, '金创散：消耗并回血');
  // 内力不足
  const s6 = mk(6);
  s6.newGame('duanyu');
  s6.lv = 3; s6.mp = 0;
  s6.startBattle('shanzel');
  const round0 = s6.battle.round;
  s6.battleAction({ kind: 'skill', id: 'bmsg' });
  ok(s6.battle.round === round0 && s6.hp > 0, '内力不足：招式未施、回合未耗');
  // 败 → 复活
  const s7 = createState({ rng: () => 0.5 });
  s7.newGame('duanyu');
  s7.startBattle('liaobing'); // 越级怪
  s7.hp = 1;
  let g = 0;
  while (!s7.battle.over && g++ < 60) s7.battleAction({ kind: 'attack' });
  ok(s7.battle && s7.battle.over === 'lose', '越级挑战致败');
  s7.endBattle();
  const st7 = s7.maxStats();
  ok(s7.hp === st7.hpMax && s7.pos.x === MAPS[0].spawn.x && s7.pos.y === MAPS[0].spawn.y, '败北：本章起点满血复活');
}

/* 6) 铺子 / 客栈 / 章节推进 */
{
  const s = createState({ rng: mulberry32(9) });
  s.newGame('qiaofeng');
  let r = s.buy('weapon', 0);
  ok(r.ok && s.gold === 0 && s.equip.weapon === 0, '买朴刀：扣钱生效');
  r = s.buy('weapon', 0);
  ok(!r.ok && r.why.includes('更精良'), '重复买同阶被挡');
  r = s.buy('weapon', 1);
  ok(!r.ok && r.why.includes('钱不够'), '钱不够被挡');
  s.hp = 1; s.rest();
  ok(s.hp === s.maxStats().hpMax, '客栈休息满血');
  ok(s.nextChapter() === false && s.chapter === 1, '推进到第二章');
  ok(s.pos.x === MAPS[1].spawn.x && s.pos.y === MAPS[1].spawn.y, '第二章出生点正确');
  s.chapter = 4;
  ok(s.nextChapter() === true, '终章后返回 true（结局）');
}

/* 7) 存档往返 */
{
  const s = createState({ rng: mulberry32(11) });
  s.newGame('xuzhu');
  s.lv = 5; s.gold = 321; s.equip.weapon = 1; s.items.jinc = 3;
  s.flags.boss_0 = 1; s.pos = { x: 8, y: 9 };
  const blob = JSON.parse(JSON.stringify(s.serialize()));
  const s2 = createState();
  ok(s2.deserialize(blob), 'deserialize 成功');
  ok(s2.charId === 'xuzhu' && s2.lv === 5 && s2.gold === 321 && s2.equip.weapon === 1
    && s2.items.jinc === 3 && s2.flags.boss_0 === 1 && s2.pos.x === 8 && s2.pos.y === 9,
    '存档字段往返一致');
  ok(s2.hp === s2.maxStats().hpMax || s2.hp >= 1, '读档血量合法');
  ok(!s2.deserialize({ v: 2 }), '坏版本拒绝');
  ok(!s2.deserialize({ v: 1, charId: 'nobody', chapter: 0 }), '坏角色拒绝');
}

/* 8) 移动 / 遇敌 / 头目触发 */
{
  const s = createState({ rng: mulberry32(13) });
  s.newGame('duanyu');
  const before = { ...s.pos };
  // 向上：村中屋墙（r12 左段 '..WWDW.....' x=12 是路，改测右侧墙）
  s.pos = { x: 3, y: 13 };
  s.facing = 'left';
  let r = s.move(-1, 0); // (2,13) 草地可走
  ok(r.moved && s.pos.x === 2, '可走格移动成功');
  s.pos = { x: 3, y: 14 };
  r = s.move(0, 1); // (3,15) 栅栏 'f' 实墙（r15 左段 '..f........' idx2）
  ok(!r.moved, '实墙阻挡');
  // 遇敌：少室山 road (12,9)→(12,8)，gap=1
  const s2 = createState({ rng: mulberry32(17) });
  s2.newGame('qiaofeng');
  s2.pos = { x: 12, y: 9 };
  s2.nextEncGap = 1; s2.stepsSinceBattle = 5;
  r = s2.move(0, -1);
  ok(r.moved && r.trigger && r.trigger.kind === 'wild', '野外步数到 → 随机遇敌');
  // 头目触发：第五章 road 接近 (12,12) 的慕容博
  const s3 = createState({ rng: mulberry32(19) });
  s3.newGame('xuzhu');
  s3.chapter = 4;
  s3.pos = { x: 12, y: 13 };
  s3.nextEncGap = 99;
  r = s3.move(0, -1); // (12,12) 同格 Boss
  ok(r.moved && r.trigger && r.trigger.kind === 'boss' && r.trigger.eid === 'murongbo', '临近头目 → 强制开战');
}

console.log(failures === 0 ? '\n全部通过 ✅' : `\n${failures} 项失败 ❌`);
process.exit(failures === 0 ? 0 : 1);