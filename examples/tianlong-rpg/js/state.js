/**
 * 天龙八部 · 像素江湖（tianlong-rpg）· 数据与状态：规则、生成、求解（纯逻辑，不碰 DOM）
 *
 * ENGINE 锚点之间为纯函数式状态机，Node 可 import（tools/selftest.mjs 直接跑）。
 * rng 可注入（定种子复现整局）；UI 只播事件与重绘，不改这里的数值。
 *
 * 公开方法（main.js 调用）：
 *   maxStats() / skills() / map() / tileAt() / solid() / interact()
 *   newGame(charId) / move(dx,dy) → {moved, trigger?}
 *   startBattle(eid) / battleAction({kind,id?}) → events[] / endBattle() → {result,...}
 *   buy(slot,tier) / rest() / nextChapter() → bool(是否终章后)
 *   serialize() / deserialize(obj)
 * 事件（battleAction / move 返回值里）：
 *   {t:'log'|'hit'|'miss'|'heal'|'mp'|'gold'|'exp'|'lvl'|'end', ...}
 */
import {
  CHARS, CHAR_IDS, MAX_LV, SKILLS, ITEMS, ITEM_IDS, EQUIP, SLOTS, ENEMIES, WILD,
  expNeed, calcDamage, CRIT_CHANCE, CRIT_MULT, FLEE_CHANCE,
} from './data.js';
import { MAPS, TILES } from './maps.js';

export const DIR_DELTA = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createState(opts = {}) {
  const rng = opts.rng || Math.random;

  const s = {
    scene: 'title', // title | select | map | dialogue | battle | shop | inn | pause | ending
    charId: null,
    lv: 1, exp: 0, hp: 1, mp: 1, gold: 0,
    equip: { weapon: -1, armor: -1, boots: -1 },
    items: { jinc: 0, ningqi: 0, huihun: 0 },
    chapter: 0,
    pos: { x: 12, y: 14 },
    facing: 'down',
    stepsSinceBattle: 0,
    nextEncGap: 6,
    flags: {}, // boss_0..4 / chest_<id> / talk_<id>
    battle: null,
    won: 0, // 胜场（结局战报）
  };

  /* ------------------------------ 派生值 ------------------------------ */

  s.maxStats = function maxStats() {
    const c = CHARS[s.charId];
    if (!c) return { hpMax: 1, mpMax: 1, atk: 1, def: 1 };
    const n = s.lv - 1;
    let hpMax = Math.round(c.base.hp + c.growth.hp * n);
    let mpMax = Math.round(c.base.mp + c.growth.mp * n);
    let atk = Math.round(c.base.atk + c.growth.atk * n);
    let def = Math.round(c.base.def + c.growth.def * n);
    if (s.equip.weapon >= 0) atk += EQUIP.weapon[s.equip.weapon].atk;
    if (s.equip.armor >= 0) def += EQUIP.armor[s.equip.armor].def;
    if (s.equip.boots >= 0) hpMax += EQUIP.boots[s.equip.boots].hp;
    return { hpMax, mpMax, atk, def };
  };

  s.skills = function skills() {
    const c = CHARS[s.charId];
    return c ? c.skills.filter((id) => SKILLS[id].lv <= s.lv) : [];
  };

  s.map = () => MAPS[s.chapter];

  s.tileAt = function tileAt(x, y) {
    const m = s.map();
    if (y < 0 || y >= m.rows.length || x < 0 || x >= m.rows[0].length) return 'M';
    return m.rows[y][x];
  };

  s.solid = (x, y) => TILES[s.tileAt(x, y)].solid;

  /* ------------------------------ 流程 ------------------------------ */

  const gap = () => {
    const w = WILD[s.chapter];
    return w.min + Math.floor(rng() * (w.max - w.min + 1));
  };

  const dirOf = (dx, dy) => (dy < 0 ? 'up' : dy > 0 ? 'down' : dx < 0 ? 'left' : 'right');

  // 实体（含出生点）周围 5×5 内不遇敌——村落/关口气氛安全
  const nearEntity = (x, y) => {
    const pts = [s.map().spawn, ...s.map().entities];
    return pts.some((p) => Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= 2);
  };

  s.newGame = function newGame(charId) {
    if (!CHARS[charId]) return false;
    s.charId = charId;
    s.lv = 1; s.exp = 0; s.gold = 60;
    s.equip = { weapon: -1, armor: -1, boots: -1 };
    s.items = { jinc: 2, ningqi: 1, huihun: 0 };
    s.chapter = 0;
    s.pos = { ...MAPS[0].spawn };
    s.facing = 'up';
    s.stepsSinceBattle = 0; s.nextEncGap = gap();
    s.flags = {}; s.battle = null; s.won = 0;
    const st = s.maxStats();
    s.hp = st.hpMax; s.mp = st.mpMax;
    s.scene = 'map';
    return true;
  };

  s.move = function move(dx, dy) {
    if (s.scene !== 'map' || (dx === 0 && dy === 0)) return { moved: false };
    const nx = s.pos.x + dx, ny = s.pos.y + dy;
    s.facing = dirOf(dx, dy);
    if (s.solid(nx, ny)) return { moved: false };
    s.pos = { x: nx, y: ny };
    s.stepsSinceBattle++;

    let trigger = null;
    const ent = s.map().entities.find((e) => e.x === nx && e.y === ny);
    if (ent) {
      if (ent.type === 'chest' && !s.flags['chest_' + ent.id]) {
        s.flags['chest_' + ent.id] = 1;
        if (ent.loot.gold) s.gold += ent.loot.gold;
        if (ent.loot.item) s.items[ent.loot.item] = (s.items[ent.loot.item] || 0) + (ent.loot.n || 1);
        trigger = { kind: 'chest', ent, loot: ent.loot };
      } else if (ent.type === 'exit') {
        trigger = { kind: 'exit', ent };
      }
    }

    // 头目临近（正交相邻或同格）且未败 → 强制开战
    if (!trigger && !s.flags['boss_' + s.chapter]) {
      const bossEnt = s.map().entities.find(
        (e) => e.type === 'boss' && Math.abs(e.x - nx) + Math.abs(e.y - ny) <= 1
      );
      if (bossEnt) trigger = { kind: 'boss', ent: bossEnt, eid: bossEnt.eid };
    }

    // 随机遇敌
    if (!trigger && s.stepsSinceBattle >= s.nextEncGap && !nearEntity(nx, ny)) {
      s.stepsSinceBattle = 0; s.nextEncGap = gap();
      const w = WILD[s.chapter];
      trigger = { kind: 'wild', eid: w.pool[Math.floor(rng() * w.pool.length)] };
    }
    return { moved: true, trigger };
  };

  // 面向格或脚下格的实体（npc/shop/inn/boss）
  s.interact = function interact() {
    const d = DIR_DELTA[s.facing] || [0, 0];
    const fx = s.pos.x + d[0], fy = s.pos.y + d[1];
    return s.map().entities.find(
      (e) => (e.x === fx && e.y === fy) || (e.x === s.pos.x && e.y === s.pos.y)
    ) || null;
  };

  /* ------------------------------ 战斗 ------------------------------ */

  s.startBattle = function startBattle(eid) {
    const def = ENEMIES[eid];
    if (!def) return [];
    s.battle = {
      eid, def,
      ehp: def.hp, emax: def.hp,
      round: 1,
      buffs: { dodge: 0, atk: 0, atkMult: 1 },
      over: null,
      boss: !!def.boss,
    };
    s.scene = 'battle';
    return [{ t: 'log', text: (def.boss ? 'BOSS · ' : '') + def.name + ' 拦住了去路！' }];
  };

  s.battleAction = function battleAction(action) {
    const b = s.battle;
    if (!b || b.over) return [];
    const st = s.maxStats();
    const ev = [];
    const log = (text) => ev.push({ t: 'log', text });
    const patk = st.atk * (b.buffs.atk > 0 ? b.buffs.atkMult : 1);

    const hit = (atk, defv, mult) => {
      const crit = rng() < CRIT_CHANCE;
      let v = calcDamage(atk, defv, mult, rng);
      if (crit) v = Math.max(1, Math.round(v * CRIT_MULT));
      return { v, crit };
    };

    const applySkill = (sk) => {
      if (sk.kind === 'dmg' || sk.kind === 'drain') {
        const { v, crit } = hit(patk, b.def.def, sk.power);
        b.ehp -= v;
        ev.push({ t: 'hit', target: 'e', val: v, crit });
        log(`「${sk.name}」——${b.def.name} 受 ${v} 点伤害${crit ? '（会心）' : ''}`);
        if (sk.kind === 'drain') {
          const back = Math.min(st.mpMax - s.mp, Math.max(1, Math.round(v * 0.5)));
          s.mp += back;
          ev.push({ t: 'mp', val: back });
          log(`北冥行功，夺 ${back} 点内力补己`);
        }
      } else if (sk.kind === 'multi') {
        let total = 0;
        for (let i = 0; i < sk.hits && b.ehp > 0; i++) {
          const { v } = hit(patk, b.def.def, sk.power);
          total += v; b.ehp -= v;
          ev.push({ t: 'hit', target: 'e', val: v });
        }
        log(`「${sk.name}」连击数式，共 ${total} 点伤害`);
      } else if (sk.kind === 'heal') {
        const v = Math.min(st.hpMax - s.hp, Math.round(st.hpMax * sk.power));
        s.hp += v;
        ev.push({ t: 'heal', target: 'p', val: v });
        log(`「${sk.name}」调息疗伤，回复 ${v} 点气血`);
      } else if (sk.kind === 'buffAtk') {
        b.buffs.atk = sk.turns; b.buffs.atkMult = 1 + sk.power;
        log(`「${sk.name}」——攻势大增 ${Math.round(sk.power * 100)}%，持续 ${sk.turns} 回合`);
      } else if (sk.kind === 'dodge') {
        b.buffs.dodge = sk.turns;
        log(`「${sk.name}」——身法迷幻，${sk.turns} 回合内可闪避攻势`);
      }
    };

    let acted = true;
    if (action.kind === 'attack') {
      const { v, crit } = hit(patk, b.def.def, 1.0);
      b.ehp -= v;
      ev.push({ t: 'hit', target: 'e', val: v, crit });
      log(crit ? `会心一击！对 ${b.def.name} 造成 ${v} 点伤害` : `你出手，对 ${b.def.name} 造成 ${v} 点伤害`);
    } else if (action.kind === 'skill') {
      const sk = SKILLS[action.id];
      if (!sk || sk.lv > s.lv || !s.skills().includes(action.id)) {
        log('尚未学会这一招。');
        acted = false;
      } else if (s.mp < sk.mp) {
        log('内力不足——招式未施。');
        acted = false;
      } else {
        s.mp -= sk.mp;
        applySkill(sk);
      }
    } else if (action.kind === 'item') {
      const it = ITEMS[action.id];
      if (!it || !(s.items[action.id] > 0)) {
        acted = false;
      } else {
        s.items[action.id]--;
        if (it.hp) {
          const v = Math.min(st.hpMax - s.hp, it.hp);
          s.hp += v;
          ev.push({ t: 'heal', target: 'p', val: v });
        }
        if (it.mp) {
          const v = Math.min(st.mpMax - s.mp, it.mp);
          s.mp += v;
          ev.push({ t: 'mp', val: v });
        }
        log(`用了「${it.name}」——药力化开。`);
      }
    } else if (action.kind === 'flee') {
      if (b.boss) {
        log('头目当前，退无可退！');
        acted = false;
      } else if (rng() < FLEE_CHANCE) {
        b.over = 'flee';
        ev.push({ t: 'end', result: 'flee' });
        log('趁隙脱身！');
      } else {
        log('逃跑未成——被截住了！');
      }
    } else {
      acted = false;
    }

    // 胜
    if (acted && b.ehp <= 0) {
      b.over = 'win';
      s.won++;
      s.gold += b.def.gold; s.exp += b.def.exp;
      ev.push(
        { t: 'gold', n: b.def.gold },
        { t: 'exp', n: b.def.exp },
        { t: 'log', text: `${b.def.name} 倒下——得 ${b.def.exp} 经验、${b.def.gold} 文钱` }
      );
      let up;
      while (s.lv < MAX_LV && s.exp >= expNeed(s.lv)) {
        s.exp -= expNeed(s.lv);
        s.lv++;
        const st2 = s.maxStats();
        s.hp = st2.hpMax; s.mp = st2.mpMax;
        const news = CHARS[s.charId].skills.filter((id) => SKILLS[id].lv === s.lv);
        ev.push({ t: 'lvl', lv: s.lv, skills: news.map((id) => SKILLS[id].name) });
      }
      ev.push({ t: 'end', result: 'win' });
      return ev;
    }

    // 敌方回合
    if (acted && b.ehp > 0) {
      if (b.buffs.dodge > 0 && rng() < 0.4) {
        ev.push({ t: 'miss', target: 'p' });
        log('身法一晃——避过了攻势！');
      } else {
        const useSkill = b.def.skill && rng() < 0.3;
        const mult = useSkill ? b.def.skill.power : 1.0;
        const { v } = hit(b.def.atk, st.def, mult);
        s.hp -= v;
        ev.push({ t: 'hit', target: 'p', val: v });
        log(useSkill
          ? `${b.def.name} 使出「${b.def.skill.name}」——造成 ${v} 点伤害`
          : `${b.def.name} 攻来——造成 ${v} 点伤害`);
        if (s.hp <= 0) {
          s.hp = 0;
          b.over = 'lose';
          ev.push({ t: 'end', result: 'lose' });
        }
      }
      if (b.buffs.dodge > 0) b.buffs.dodge--;
      if (b.buffs.atk > 0) b.buffs.atk--;
      b.round++;
    }
    return ev;
  };

  s.endBattle = function endBattle() {
    const b = s.battle;
    if (!b) return { result: null };
    const result = b.over || 'flee';
    const boss = b.boss;
    s.battle = null;
    if (result === 'win' && boss) s.flags['boss_' + s.chapter] = 1;
    s.stepsSinceBattle = 0;
    s.nextEncGap = gap() + 2;
    if (result === 'lose') {
      // 本章起点满血复活，不掉级不扣钱
      s.pos = { ...s.map().spawn };
      const st = s.maxStats();
      s.hp = st.hpMax; s.mp = st.mpMax;
    }
    s.scene = 'map';
    return { result, boss, eid: b.eid };
  };

  /* ------------------------------ 铺子 / 客栈 / 章节 ------------------------------ */

  s.buy = function buy(slot, tier) {
    const eq = EQUIP[slot] && EQUIP[slot][tier];
    if (!eq) return { ok: false, why: '没有这件装备。' };
    if (tier <= s.equip[slot]) return { ok: false, why: '已是更精良的了。' };
    if (s.gold < eq.price) return { ok: false, why: '钱不够——回去练几拳吧。' };
    s.gold -= eq.price;
    s.equip[slot] = tier;
    return { ok: true };
  };

  s.rest = function rest() {
    const st = s.maxStats();
    s.hp = st.hpMax; s.mp = st.mpMax;
  };

  s.nextChapter = function nextChapter() {
    s.chapter++;
    if (s.chapter >= MAPS.length) return true; // 终章之后 → 结局
    s.pos = { ...MAPS[s.chapter].spawn };
    s.facing = 'up';
    s.stepsSinceBattle = 0; s.nextEncGap = gap();
    return false;
  };

  /* ------------------------------ 存档 ------------------------------ */

  s.serialize = function serialize() {
    return {
      v: 1, charId: s.charId, lv: s.lv, exp: s.exp, hp: s.hp, mp: s.mp, gold: s.gold,
      equip: { ...s.equip }, items: { ...s.items }, chapter: s.chapter,
      pos: { ...s.pos }, facing: s.facing, flags: { ...s.flags }, won: s.won,
      stepsSinceBattle: s.stepsSinceBattle, nextEncGap: s.nextEncGap,
    };
  };

  s.deserialize = function deserialize(o) {
    if (!o || o.v !== 1 || !CHARS[o.charId] || !MAPS[o.chapter]) return false;
    s.charId = o.charId;
    s.lv = clamp(o.lv | 0, 1, MAX_LV);
    s.exp = Math.max(0, o.exp | 0);
    s.gold = Math.max(0, o.gold | 0);
    for (const k of SLOTS) {
      const t = o.equip && o.equip[k];
      s.equip[k] = [0, 1, 2].includes(t) ? t : -1;
    }
    for (const id of ITEM_IDS) s.items[id] = Math.max(0, (o.items && o.items[id]) | 0);
    s.chapter = o.chapter | 0;
    s.pos = { x: o.pos.x | 0, y: o.pos.y | 0 };
    s.facing = DIR_DELTA[o.facing] ? o.facing : 'down';
    s.flags = o.flags && typeof o.flags === 'object' ? o.flags : {};
    s.won = Math.max(0, o.won | 0);
    s.stepsSinceBattle = Math.max(0, o.stepsSinceBattle | 0);
    s.nextEncGap = clamp(o.nextEncGap | 0, 2, 20);
    const st = s.maxStats();
    s.hp = clamp(o.hp == null ? st.hpMax : o.hp | 0, 1, st.hpMax);
    s.mp = clamp(o.mp == null ? st.mpMax : o.mp | 0, 0, st.mpMax);
    if (s.solid(s.pos.x, s.pos.y)) s.pos = { ...MAPS[s.chapter].spawn };
    s.battle = null;
    s.scene = 'map';
    return true;
  };

  return s;
}