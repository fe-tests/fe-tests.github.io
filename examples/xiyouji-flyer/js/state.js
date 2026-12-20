/* 西游记·筋斗云飞行器（xiyouji-flyer）· 数据与状态机：回合、骰子、八十一难效果、问答、胜负
 * 纯逻辑，不碰 DOM（Node 可直跑自检，见 tools/selftest.mjs）。 */

import { NODES } from './nodes.js';

/* ENGINE-START —— 以下纯逻辑可被 Node 自检抽离校验 */

export const EFFECT_INFO = {
  gain: { icon: '✨', label: '功德 +1' },
  boost: { icon: '💨', label: '顺风 · 前进 2' },
  drag: { icon: '🌀', label: '受阻 · 后退 1' },
  quiz: { icon: '❓', label: '问答 · 对 +2 / 错 −1' },
  rest: { icon: '🍵', label: '休整 · 功德 +1' },
  plain: { icon: '☁️', label: '剧情节点' },
};

export const PLAYERS = [
  { name: '孙悟空', emoji: '🐵', color: '#E8A93C', cloud: '#F7CE6B' },
  { name: '猪八戒', emoji: '🐷', color: '#D9788F', cloud: '#F3AFC0' },
];

export function createState(opts = {}) {
  const rng = opts.rng || Math.random; // 注入点：自检传定种子随机数复现整局
  const clamp = (v) => Math.max(1, Math.min(100, v));
  const nodeAt = (pos) => NODES[pos - 1];

  const s = {
    phase: 'idle', // idle | rolling | moving | event | quiz | over
    t: 0,
    turn: 0,
    dice: 0,
    winner: -1,
    lastNode: null, // 本次落点节点（结算卡用）
    lastResult: '', // 效果结果文案
    quiz: null, // 待判定的问答节点
    players: PLAYERS.map((p) => ({ ...p, pos: 1, merit: 0 })),
    view: PLAYERS.map(() => ({ pos: 1 })), // 显示位置（动画插值），与逻辑 pos 分离
    log: [],
  };

  function note(msg) {
    s.log.push(msg);
    if (s.log.length > 40) s.log.shift();
  }

  function moveTo(pi, delta) {
    const p = s.players[pi];
    p.pos = clamp(p.pos + delta);
    if (p.pos >= 100) {
      s.phase = 'over';
      s.winner = pi;
      s.lastNode = nodeAt(100);
      note(`${p.name} 到达灵山·节点 100，取经圆满！`);
    }
  }

  /* 掷骰：idle → rolling，返回骰值（非 idle 返回 null） */
  s.roll = function () {
    if (s.phase !== 'idle') return null;
    s.dice = 1 + Math.floor(rng() * 6);
    s.phase = 'rolling';
    note(`${s.players[s.turn].name} 掷出 ${s.dice} 点`);
    return s.dice;
  };

  /* 骰子动画结束：逻辑位置立即前进，进入 moving（逐格动画由 UI 驱动，动画完调 settle） */
  s.beginMove = function () {
    if (s.phase !== 'rolling') return;
    s.phase = 'moving';
    moveTo(s.turn, s.dice);
    if (s.phase === 'over') return;
    resolveLanding();
  };

  /* 落点结算：普通节点出剧情卡；特殊节点按固定效果结算；问答节点等判定 */
  function resolveLanding() {
    const p = s.players[s.turn];
    const node = nodeAt(p.pos);
    s.lastNode = node;
    if (node.kind === 'plain') {
      s.lastResult = '';
      s.phase = 'event';
      return;
    }
    const e = node.effect;
    if (e.type === 'gain' || e.type === 'rest') {
      p.merit += 1;
      s.lastResult = `${EFFECT_INFO[e.type].icon} ${EFFECT_INFO[e.type].label}${e.label ? ` · ${e.label}` : ''}`;
      s.phase = 'event';
    } else if (e.type === 'boost' || e.type === 'drag') {
      s.lastResult = `${EFFECT_INFO[e.type].icon} ${EFFECT_INFO[e.type].label}`;
      moveTo(s.turn, e.move); // 顺风/受阻的二次落点不再触发效果（design.md §7）
      if (s.phase !== 'over') s.phase = 'event';
    } else if (e.type === 'quiz') {
      s.quiz = node;
      s.phase = 'quiz';
    }
    note(`${p.name} 来到 ${node.id}·${node.title}`);
  }

  /* 问答判定（家长按键）：对 +2 / 错 −1 */
  s.answer = function (correct) {
    if (s.phase !== 'quiz') return;
    const e = s.quiz.effect;
    s.lastResult = correct
      ? `❓ 答对啦！${EFFECT_INFO.quiz.icon} 前进 2 格`
      : `❓ 答错了，${EFFECT_INFO.drag.icon} 后退 1 格`;
    s.quiz = null;
    moveTo(s.turn, correct ? e.okMove : e.badMove);
    if (s.phase !== 'over') s.phase = 'event';
  };

  /* 继续 → 换下一位 */
  s.next = function () {
    if (s.phase === 'over' || s.phase !== 'event') return;
    s.turn = 1 - s.turn;
    s.phase = 'idle';
    s.dice = 0;
    s.lastNode = null;
    s.lastResult = '';
  };

  s.restart = function () {
    s.phase = 'idle';
    s.turn = 0;
    s.dice = 0;
    s.winner = -1;
    s.lastNode = null;
    s.lastResult = '';
    s.quiz = null;
    s.log = [];
    for (const p of s.players) { p.pos = 1; p.merit = 0; }
    for (const v of s.view) v.pos = 1;
  };

  s.update = function (dt) { s.t += dt; };

  return s;
}

/* ENGINE-END */