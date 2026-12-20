/* 西游记·筋斗云飞行器（xiyouji-flyer）· UI 层：HUD、骰子与逐格动画、节点卡、猜拳、结算、规则
 * 状态机在 state.js（纯逻辑），这里只管 DOM 与动画编排：动画完才把结算卡/弹窗亮出来。 */

import { rpsWinner } from './state.js';

const FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

export function createUI(state) {
  const $ = (id) => document.getElementById(id);
  const els = {
    pp: [$('pp0'), $('pp1')], ps: [$('ps0'), $('ps1')], pm: [$('pm0'), $('pm1')],
    turnLabel: $('turnLabel'), logLine: $('logLine'),
    diceBtn: $('diceBtn'), diceFace: $('diceFace'),
    nodecard: $('nodecard'), ncBadge: $('ncBadge'), ncTitle: $('ncTitle'),
    ncText: $('ncText'), ncResult: $('ncResult'), ncNext: $('ncNext'),
    rps: $('rpsmodal'), rpsBadge: $('rpsBadge'), rpsTitle: $('rpsTitle'),
    rpsText: $('rpsText'), rpsPrompt: $('rpsPrompt'), rpsRow: $('rpsRow'),
    over: $('overmodal'), ovTitle: $('ovTitle'), ovText: $('ovText'), ovAgain: $('ovAgain'),
    rules: $('rulesmodal'), rulesBtn: $('rulesBtn'), rulesClose: $('rulesClose'),
    printBtn: $('printBtn'), restartBtn: $('restartBtn'),
  };
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let timers = [];
  let hands = []; // 猜拳已收手势（至多两只）
  const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

  function updateHud() {
    for (let i = 0; i < 2; i++) {
      const p = state.players[i];
      els.ps[i].textContent = `第 ${p.pos} / 100 格`;
      els.pm[i].textContent = `✨ ${p.merit}`;
      els.pp[i].classList.toggle('active', state.turn === i && state.phase !== 'over');
    }
    els.turnLabel.textContent = state.phase === 'over'
      ? '对局结束'
      : `轮到：${state.players[state.turn].emoji} ${state.players[state.turn].name}`;
    els.diceBtn.disabled = state.phase !== 'idle';
    els.diceFace.textContent = state.dice && state.phase !== 'rolling' ? FACES[state.dice - 1] : '🎲';
    els.logLine.textContent = state.log.length ? state.log[state.log.length - 1] : '';
  }

  function show(el, on) { el.hidden = !on; }

  /* 逐格动画：view.pos 追上逻辑位置后揭示结算 */
  function stepAnim(done) {
    const pi = state.turn;
    const target = state.players[pi].pos;
    if (reduced || target <= state.view[pi].pos) {
      state.view[pi].pos = target;
      done();
      return;
    }
    const iv = setInterval(() => {
      const v = state.view[pi];
      v.pos = Math.min(target, v.pos + 1);
      if (v.pos >= target) {
        clearInterval(iv);
        done();
      }
    }, 210);
    timers.push(iv);
  }

  function showPhase() {
    updateHud();
    if (state.phase === 'event') {
      const n = state.lastNode;
      els.ncBadge.textContent = n.kind === 'special' ? `#${n.id} · 八十一难` : `#${n.id} · 剧情`;
      els.ncBadge.className = n.kind === 'special' ? `badge kind-${n.effect.type}` : 'badge';
      els.ncTitle.textContent = n.title;
      els.ncText.textContent = n.text;
      els.ncResult.textContent = state.lastResult;
      els.ncResult.hidden = !state.lastResult;
      show(els.nodecard, true);
      els.ncNext.focus();
    } else if (state.phase === 'rps') {
      const q = state.duel;
      els.rpsBadge.textContent = `#${q.id} · 降妖猜拳`;
      els.rpsTitle.textContent = q.title;
      els.rpsText.textContent = q.text;
      hands = [];
      promptPicker(state.turn);
      show(els.rps, true);
      els.rpsRow.querySelector('button').focus();
    } else if (state.phase === 'over') {
      const w = state.players[state.winner];
      els.ovTitle.textContent = `${w.emoji} ${w.name} 取经圆满！`;
      els.ovText.textContent =
        `行至 ${state.lastNode ? state.lastNode.title : '灵山'} · 功德：` +
        `孙悟空 ✨${state.players[0].merit} ／ 猪八戒 ✨${state.players[1].merit}`;
      show(els.over, true);
      els.ovAgain.focus();
    }
  }

  function rollDice() {
    if (state.phase !== 'idle') return;
    const v = state.roll();
    if (v == null) return;
    updateHud();
    if (reduced) {
      state.beginMove();
      stepAnim(showPhase);
      return;
    }
    let n = 0;
    const iv = setInterval(() => {
      els.diceFace.textContent = FACES[Math.floor(Math.random() * 6)];
      if (++n >= 9) {
        clearInterval(iv);
        els.diceFace.textContent = FACES[v - 1];
        state.beginMove();
        stepAnim(showPhase);
      }
    }, 75);
    timers.push(iv);
  }

  function continueTurn() {
    if (state.phase !== 'event') return;
    show(els.nodecard, false);
    state.next();
    updateHud();
  }

  function promptPicker(pi) {
    const p = state.players[pi];
    els.rpsPrompt.textContent = `${p.emoji} ${p.name} 出手：1 拳 / 2 剪 / 3 布`;
  }

  /* 收双方手势 → rpsWinner 判胜者下标（0=先出手者）→ 映射回玩家下标 */
  function pick(hand) {
    if (state.phase !== 'rps' || hands.length > 1) return;
    hands.push(hand);
    if (hands.length === 1) { promptPicker(1 - state.turn); return; }
    show(els.rps, false);
    const w = rpsWinner(hands[0], hands[1]);
    state.rps(w == null ? null : w === 0 ? state.turn : 1 - state.turn);
    showPhase();
  }

  function restart() {
    clearTimers();
    show(els.nodecard, false);
    show(els.rps, false);
    show(els.over, false);
    show(els.rules, false);
    state.restart();
    updateHud();
  }

  els.diceBtn.addEventListener('click', rollDice);
  els.ncNext.addEventListener('click', continueTurn);
  els.rpsRow.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => pick(+b.dataset.hand)));
  els.ovAgain.addEventListener('click', restart);
  els.restartBtn.addEventListener('click', restart);
  els.rulesBtn.addEventListener('click', () => { show(els.rules, true); els.rulesClose.focus(); });
  els.rulesClose.addEventListener('click', () => show(els.rules, false));
  els.printBtn.addEventListener('click', () => window.print());

  // 规则单一来源：template#rulesTpl → 屏幕弹窗 + 打印第 2 页说明
  const rulesTpl = $('rulesTpl').content;
  $('rulesBody').append(rulesTpl.cloneNode(true));
  const rulesPrint = $('rulesprint');
  const rulesHead = document.createElement('h2');
  rulesHead.textContent = '📖 玩法规则与说明（打印第 2 页）';
  rulesPrint.append(rulesHead, rulesTpl.cloneNode(true));

  updateHud();
  return { rollDice, continueTurn, pick, restart, updateHud, closeTop: () => show(els.rules, false) };
}
