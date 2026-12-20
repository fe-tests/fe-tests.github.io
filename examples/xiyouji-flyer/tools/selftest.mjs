#!/usr/bin/env node
/**
 * selftest.mjs —— 西游记·筋斗云飞行器 纯逻辑自检（Node 直跑，无需浏览器）
 * 用法：node examples/xiyouji-flyer/tools/selftest.mjs
 * 断言：节点数据 19+81=100 / 效果结算（功德·顺风·受阻·猜拳·封顶·越线判胜）/ 换人与重开 / 定种子整局复现。
 */
import { createState, rpsWinner } from '../js/state.js';
import { NODES, META } from '../js/nodes.js';

let failures = 0;
function ok(cond, name) {
  if (cond) console.log(`  ✓ ${name}`);
  else { failures++; console.error(`  ✗ ${name}`); }
}

/* 定骰子随机源：roll() = 1+floor(rng()*6)，令 rng ≡ (d-0.5)/6 即恒得 d 点 */
const diceRng = (d) => () => (d - 0.5) / 6;

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

console.log('xiyouji-flyer selftest');

// 1) 节点数据：100 = 19 剧情 + 81 特殊（八十一难），效果齐备且幅度随剧情
{
  ok(NODES.length === 100, '节点共 100 个');
  ok(NODES.every((n, i) => n.id === i + 1), 'id 1..100 连续');
  const special = NODES.filter((n) => n.kind === 'special');
  const plain = NODES.filter((n) => n.kind === 'plain');
  ok(special.length === 81 && META.special === 81 && META.total === 100, '特殊节点 81 个（八十一难）');
  ok(plain.length === 19, '剧情节点 19 个');
  ok(special.every((n) => n.effect && ['gain', 'boost', 'drag', 'rps', 'again', 'rest'].includes(n.effect.type)),
    '特殊节点效果类型合法');
  const rpsNodes = special.filter((n) => n.effect.type === 'rps');
  ok(rpsNodes.length === 20, `降妖猜拳 20 处（实际 ${rpsNodes.length}）`);
  ok(special.filter((n) => n.effect.type === 'again').length === 9, '再掷 9 处（自猜拳分出）');
  ok(special.filter((n) => n.effect.type === 'boost').every((n) => n.effect.move >= 2 && n.effect.move <= 4),
    '顺风幅度 2~4 格');
  ok(special.filter((n) => n.effect.type === 'drag').every((n) => n.effect.move >= -3 && n.effect.move <= -1),
    '受阻幅度 1~3 格');
  ok(NODES[69].effect.move === 4 && NODES[50].effect.move === -3, '幅度随剧情：70 顺风 4 格 / 51 受阻 3 格');
  ok(special.every((n) => n.title && n.text), '每个节点都有标题与文案');
}

// 2) 功德节点：落到 ✨ 得宝 → 功德 +1，出剧情卡
{
  const s = createState({ rng: diceRng(1) });
  s.players[0].pos = 10;
  ok(s.roll() === 1, '定种子掷出 1 点');
  s.beginMove();
  ok(s.players[0].pos === 11, '前进到节点 11');
  ok(s.phase === 'event' && s.players[0].merit === 1, '得宝节点功德 +1 并出结算卡');
  ok(s.lastNode && s.lastNode.id === 11, '落点节点已记录');
}

// 3) 顺风节点：💨 再前进 2 格，二次落点不重复触发效果
{
  const s = createState({ rng: diceRng(5) });
  s.players[0].pos = 12; // 12+5=17（顺风）→ 19（得宝节点，若误触发功德会变 1）
  s.roll(); s.beginMove();
  ok(s.players[0].pos === 19, '顺风 17 → 19');
  ok(s.players[0].merit === 0, '顺风二次落点不触发效果');
}

// 3b) 顺风幅度随剧情：43 号 B(3)，二次落点 46 虽是猜拳节点也不再触发
{
  const s = createState({ rng: diceRng(3) });
  s.players[0].pos = 40; // 40+3=43（顺风+3）→ 46
  s.roll(); s.beginMove();
  ok(s.players[0].pos === 46, '顺风 43 +3 → 46');
  ok(s.phase === 'event' && s.duel === null, '二次落点不触发猜拳');
}

// 4) 受阻节点：🌀 后退 1 格
{
  const s = createState({ rng: diceRng(6) });
  s.players[0].pos = 2; // 2+6=8（受阻）→ 7
  s.roll(); s.beginMove();
  ok(s.players[0].pos === 7, '受阻 8 → 7');
  ok(s.phase === 'event', '受阻后出结算卡');
}

// 5) 猜拳节点：✊ 等双方出手，胜 +1 / 负 −1（功德不低于 0）/ 平局不变
{
  ok(rpsWinner(0, 1) === 0 && rpsWinner(1, 2) === 0 && rpsWinner(2, 0) === 0, '拳赢剪 / 剪赢布 / 布赢拳');
  ok(rpsWinner(1, 0) === 1 && rpsWinner(2, 1) === 1 && rpsWinner(0, 2) === 1, '反向同理');
  ok(rpsWinner(1, 1) === null && rpsWinner(2, 2) === null, '同手势平局');
  const s = createState({ rng: diceRng(3) });
  s.players[0].pos = 12; // 12+3=15（猜拳）
  s.roll(); s.beginMove();
  ok(s.phase === 'rps' && s.duel && s.duel.id === 15, '落到猜拳节点等待出手');
  s.rps(0);
  ok(s.players[0].merit === 1 && s.players[1].merit === 0, '胜 +1，负方 −1 但不低于 0');
  ok(s.phase === 'event' && s.duel === null && s.players[0].pos === 15, '判定后出结算卡，位置不变');
  const t = createState({ rng: diceRng(3) });
  t.players[0].pos = 12;
  t.roll(); t.beginMove(); t.rps(null);
  ok(t.players[0].merit === 0 && t.players[1].merit === 0, '平局功德不变');
}

// 5b) 再掷节点：🎲 继续后同一玩家再掷，不换人
{
  const s = createState({ rng: diceRng(3) });
  s.players[0].pos = 18; // 18+3=21（再掷）
  s.roll(); s.beginMove();
  ok(s.phase === 'event' && s.extraRoll === true, '再掷节点出结果卡');
  s.next();
  ok(s.turn === 0 && s.phase === 'idle' && s.extraRoll === false, '再掷：同一玩家继续掷，不换人');
}

// 6) 胜负：越过 100 按到达算胜，结束后 next 无效
{
  const s = createState({ rng: diceRng(6) });
  s.players[0].pos = 96; // 96+6=102 → 封顶 100
  s.roll(); s.beginMove();
  ok(s.phase === 'over' && s.winner === 0, '越线判胜，回合结束');
  ok(s.players[0].pos === 100, '位置封顶 100');
  ok(s.lastNode && s.lastNode.id === 100, '结算展示终点节点');
  s.next();
  ok(s.phase === 'over', '结束后 next 为空操作');
}

// 7) 换人与重开
{
  const s = createState({ rng: diceRng(2) });
  s.roll(); s.beginMove(); // P0 → 节点 3（剧情）
  s.next();
  ok(s.turn === 1 && s.phase === 'idle', '继续后换猪八戒');
  s.roll(); s.beginMove();
  s.next();
  ok(s.turn === 0, '再换回孙悟空');
  s.restart();
  ok(s.phase === 'idle' && s.turn === 0 && s.dice === 0
    && s.players.every((p) => p.pos === 1 && p.merit === 0)
    && s.view.every((v) => v.pos === 1), '重开重置全部状态');
}

// 8) 定种子整局：200 局全部有胜者、边界合法、同种子可复现
{
  const play = (seed) => {
    const rnd = mulberry32(seed);
    const s = createState({ rng: rnd });
    let steps = 0;
    while (s.phase !== 'over' && steps++ < 3000) {
      if (s.phase === 'idle') { s.roll(); s.beginMove(); }
      else if (s.phase === 'rps') { const w = rnd(); s.rps(w < 0.34 ? null : (w < 0.67 ? 0 : 1)); }
      else if (s.phase === 'event') s.next();
    }
    return s;
  };
  let sane = true, repro = true;
  for (let seed = 1; seed <= 200; seed++) {
    const a = play(seed), b = play(seed);
    if (a.phase !== 'over' || a.winner < 0 || a.winner > 1) sane = false;
    for (const p of a.players) {
      if (!(p.pos >= 1 && p.pos <= 100) || !(p.merit >= 0)) sane = false;
    }
    if (a.winner !== b.winner || a.players[0].merit !== b.players[0].merit
      || a.players[1].merit !== b.players[1].merit) repro = false;
  }
  ok(sane, '200 局定种子对局全部正常结束且边界合法');
  ok(repro, '同种子复现同一局（胜者与功德一致）');
}

// 9) view 与逻辑位置分离（动画层）
{
  const s = createState();
  s.roll(); s.beginMove();
  ok(s.view.every((v) => v.pos === 1), 'beginMove 后 view 仍为 1（由 UI 动画追赶）');
}

console.log(failures ? `\n✗ ${failures} 项失败` : '\n✓ 全部通过');
process.exit(failures ? 1 : 0);
