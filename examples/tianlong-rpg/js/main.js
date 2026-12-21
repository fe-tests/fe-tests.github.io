/**
 * 天龙八部 · 像素江湖（tianlong-rpg）· 入口装配
 * 场景状态机 title→select→map↔battle/dialogue/shop/inn/pause→ending；rAF 主循环；
 * 对话与战斗事件的逐条播放（DOM 浮标/日志）；存档编排（localStorage，自动存）。
 * 数值与规则全在 state.js / data.js，本层只播事件与摆 DOM。
 */
import { createState } from './state.js';
import { CHARS, CHAR_IDS, SKILLS, ITEMS, ITEM_IDS, EQUIP, SLOTS, SLOT_NAMES, ENEMIES } from './data.js';
import { MAPS } from './maps.js';
import { STORY, NPCS } from './story.js';
import { bakeAll } from './sprites.js';
import { createRenderer } from './render.js';
import { bindInput } from './input.js';
import { createAudio } from './audio.js';

const SAVE_KEY = 'tianlongRpg.v1';
const MUTE_KEY = 'tianlongRpg.mute';
const $ = (id) => document.getElementById(id);

const canvas = $('cv');
if (!canvas.getContext || !canvas.getContext('2d')) {
  $('nocs').hidden = false;
} else {
  boot();
}

function boot() {
  // 触控探测：显示虚拟方向盘（CDP 触控模拟 / 真机触屏都命中 maxTouchPoints / ontouchstart）
  const applyTouchClass = () => {
    const touchy = (window.matchMedia && matchMedia('(pointer: coarse)').matches)
      || navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
    document.body.classList.toggle('touch', touchy);
  };
  applyTouchClass();

  const state = createState();
  const assets = bakeAll();
  const renderer = createRenderer(canvas);
  renderer.setAssets(assets);
  let muted0 = false;
  try { muted0 = localStorage.getItem(MUTE_KEY) === '1'; } catch { /* 隐私模式 */ }
  const audio = createAudio(muted0);
  const input = bindInput(
    { dpad: $('dpad'), btnA: $('btnA'), btnB: $('btnB'), canvas },
    {
      onA: () => { audio.unlock(); handleA(); },
      onB: () => { audio.unlock(); handleB(); },
      onMenu: () => { audio.unlock(); togglePause(); },
      onTap: () => { audio.unlock(); handleA(); },
    }
  );

  /* ------------------------------ 场景 / DOM 同步 ------------------------------ */
  function syncSceneDom() {
    const sc = state.scene;
    $('title').hidden = sc !== 'title';
    $('select').hidden = sc !== 'select';
    $('shop').hidden = sc !== 'shop';
    $('inn').hidden = sc !== 'inn';
    $('pause').hidden = sc !== 'pause';
    $('ending').hidden = sc !== 'ending';
    $('hud').hidden = !['map', 'dialogue', 'battle', 'shop', 'inn', 'pause'].includes(sc);
    $('controls').hidden = !(sc === 'map' || sc === 'dialogue');
    $('battleui').hidden = sc !== 'battle';
    $('dialog').hidden = sc !== 'dialogue';
  }

  function toast(text, dur = 2) {
    $('toast').textContent = text;
    $('toast').hidden = false;
    toastT = dur;
  }
  let toastT = 0;

  /* ------------------------------ 存档 ------------------------------ */
  function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; } }
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state.serialize())); } catch { /* 隐私模式：无存档游玩 */ } }
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      return state.deserialize(JSON.parse(raw));
    } catch { return false; }
  }

  /* ------------------------------ 对话 ------------------------------ */
  let dlg = null; // {lines, i, onDone, ctx}
  function resolveLine(line) {
    let who = line.who || '旁白';
    if (who === '你') who = state.charId ? CHARS[state.charId].name : '你';
    else if (who === '@boss') who = (dlg && dlg.ctx) || '???';
    let text = line.text || '';
    if (line.byChar && state.charId && line.byChar[state.charId]) text = line.byChar[state.charId];
    return { who, text };
  }
  function playLines(lines, onDone, ctx) {
    dlg = { lines, i: 0, onDone, ctx };
    state.scene = 'dialogue';
    syncSceneDom();
    renderLine();
  }
  function renderLine() {
    const { who, text } = resolveLine(dlg.lines[dlg.i]);
    $('dlgWho').textContent = who;
    $('dlgText').textContent = text;
    audio.play('talk');
  }
  function advanceDlg() {
    dlg.i++;
    if (dlg.i >= dlg.lines.length) {
      const cb = dlg.onDone;
      dlg = null;
      state.scene = 'map';
      syncSceneDom();
      if (cb) cb();
    } else renderLine();
  }
  $('dialog').addEventListener('pointerdown', (e) => { e.preventDefault(); audio.unlock(); if (dlg) advanceDlg(); });

  /* ------------------------------ 战斗事件回放 ------------------------------ */
  const evQ = [];
  let evT = 0, pendingEnd = null;
  const evDelay = (ev) =>
    ev.t === 'end' ? 0.5 : ev.t === 'log' ? 0.28 : ev.t === 'hit' ? 0.34 : ev.t === 'lvl' ? 0.2 : 0.15;

  function playEvents(evs) { evQ.push(...evs); }

  function floater(text, cls, anchor) {
    const rect = canvas.getBoundingClientRect();
    const p = renderer.battleAnchor(anchor, rect);
    const el = document.createElement('div');
    el.className = 'floater ' + cls;
    el.textContent = text;
    el.style.left = p.x + 'px';
    el.style.top = (p.y - 12) + 'px';
    $('floaters').appendChild(el);
    el.addEventListener('animationend', () => el.remove());
  }

  function applyEvent(ev) {
    switch (ev.t) {
      case 'log': pushLog(ev.text); break;
      case 'hit':
        if (ev.target === 'e') {
          renderer.fx.flashE = 1;
          renderer.fx.shake = Math.max(renderer.fx.shake, ev.crit ? 0.6 : 0.25);
          floater((ev.crit ? '会心 ' : '') + '-' + ev.val, ev.crit ? 'crit' : 'dmg', 'e');
          audio.play(ev.crit ? 'crit' : 'hit');
        } else {
          renderer.fx.flashP = 1;
          renderer.fx.shake = Math.max(renderer.fx.shake, 0.35);
          floater('-' + ev.val, 'dmgP', 'p');
          audio.play('hurt');
        }
        break;
      case 'miss': floater('闪避', 'miss', 'p'); audio.play('cancel'); break;
      case 'heal': if (ev.val > 0) { floater('+' + ev.val, 'heal', 'p'); audio.play('heal'); } break;
      case 'mp': if (ev.val > 0) { floater('内力+' + ev.val, 'mp', 'p'); audio.play('mp'); } break;
      case 'gold': audio.play('coin'); break;
      case 'exp': break;
      case 'lvl': showLevelUp(ev); audio.play('lvl'); break;
      case 'end': pendingEnd = ev.result; break;
    }
  }

  function onBattleEnd(result) {
    const r = state.endBattle();
    clearLog();
    if (r.result === 'win') {
      if (r.boss) {
        const ch = STORY[state.chapter];
        playLines(ch.bossPost, () => {
          save();
          if (state.chapter === STORY.length - 1) toast('山巅已清——去牌坊处了结此局', 3);
        }, ENEMIES[r.eid].name);
      } else save();
    } else if (r.result === 'lose') {
      audio.play('lose');
      toast('力竭而败——回到本章起点养精蓄锐', 2.6);
    } else audio.play('flee');
    syncSceneDom();
  }

  function pushLog(text) {
    const el = $('battleLog');
    const p = document.createElement('div');
    p.textContent = text;
    el.appendChild(p);
    while (el.children.length > 3) el.removeChild(el.firstChild);
  }
  function clearLog() { $('battleLog').innerHTML = ''; }

  /* ------------------------------ 战斗 UI ------------------------------ */
  function startBattle(eid) {
    playEvents(state.startBattle(eid));
    $('battleMenu').hidden = false;
    $('battleSub').hidden = true;
    $('battleMenu').querySelector('[data-act="flee"]').hidden = !!ENEMIES[eid].boss;
    clearLog();
    syncSceneDom();
  }

  function doBattleAction(action) {
    if (state.scene !== 'battle' || evQ.length || pendingEnd || dlg) return;
    $('battleSub').hidden = true;
    playEvents(state.battleAction(action));
  }

  $('battleMenu').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.hidden) return;
    audio.unlock();
    const act = btn.dataset.act;
    if (act === 'attack' || act === 'flee') { audio.play('confirm'); doBattleAction({ kind: act }); }
    else if (act === 'skill') { audio.play('confirm'); openSkillMenu(); }
    else if (act === 'item') { audio.play('confirm'); openItemMenu(); }
  });

  function openSkillMenu() {
    const sub = $('battleSub');
    sub.innerHTML = '';
    const st = state.maxStats();
    for (const id of state.skills()) {
      const sk = SKILLS[id];
      const btn = document.createElement('button');
      btn.className = 'subItem';
      btn.innerHTML = `<span>${sk.name} <em>内力${sk.mp}</em></span><small>${sk.desc}</small>`;
      if (state.mp < sk.mp) { btn.disabled = true; btn.classList.add('poor'); }
      btn.addEventListener('click', () => { audio.play('confirm'); doBattleAction({ kind: 'skill', id }); });
      sub.appendChild(btn);
    }
    addSubBack(sub);
    sub.hidden = false;
    $('battleMenu').hidden = true;
  }

  function openItemMenu() {
    const sub = $('battleSub');
    sub.innerHTML = '';
    let any = false;
    for (const id of ITEM_IDS) {
      const n = state.items[id] || 0;
      if (n <= 0) continue;
      any = true;
      const it = ITEMS[id];
      const btn = document.createElement('button');
      btn.className = 'subItem';
      btn.innerHTML = `<span>${it.name} ×${n}</span><small>${it.desc}</small>`;
      btn.addEventListener('click', () => { audio.play('confirm'); doBattleAction({ kind: 'item', id }); });
      sub.appendChild(btn);
    }
    if (!any) {
      const p = document.createElement('p');
      p.className = 'empty';
      p.textContent = '背包空空——客栈或铺子补给吧。';
      sub.appendChild(p);
    }
    addSubBack(sub);
    sub.hidden = false;
    $('battleMenu').hidden = true;
  }

  function addSubBack(sub) {
    const btn = document.createElement('button');
    btn.className = 'subBack';
    btn.textContent = '← 返回';
    btn.addEventListener('click', () => {
      audio.play('cancel');
      sub.hidden = true;
      $('battleMenu').hidden = false;
    });
    sub.appendChild(btn);
  }

  // 战斗键盘快捷键 1~4
  window.addEventListener('keydown', (e) => {
    if (state.scene !== 'battle' || $('battleui').hidden || dlg || !$('levelup').hidden) return;
    const act = { Digit1: 'attack', Digit2: 'skill', Digit3: 'item', Digit4: 'flee' }[e.code];
    if (!act || !$('battleSub').hidden) return;
    const btn = $('battleMenu').querySelector(`[data-act="${act}"]`);
    if (btn && !btn.hidden) btn.click();
  });

  /* ------------------------------ 地图交互 ------------------------------ */
  function startBoss(ent) {
    playLines(STORY[state.chapter].bossPre, () => startBattle(ent.eid), ENEMIES[ent.eid].name);
  }

  function handleTrigger(tr) {
    if (tr.kind === 'chest') {
      audio.play('chest');
      const parts = [];
      if (tr.loot.gold) parts.push('金币 ' + tr.loot.gold);
      if (tr.loot.item) parts.push(ITEMS[tr.loot.item].name + ' ×' + (tr.loot.n || 1));
      toast('打开宝箱：' + parts.join('、'));
      save();
    } else if (tr.kind === 'wild') {
      startBattle(tr.eid);
    } else if (tr.kind === 'boss') {
      startBoss(tr.ent);
    } else if (tr.kind === 'exit') {
      if (!state.flags['boss_' + state.chapter]) {
        audio.play('cancel');
        playLines([{ who: '旁白', text: STORY[state.chapter].exitHint }]);
      } else if (state.chapter === STORY.length - 1) {
        showEnding();
      } else {
        playLines(STORY[state.chapter].outro, () => {
          state.nextChapter();
          save();
          toast(MAPS[state.chapter].name, 2.4);
          audio.play('gate');
        });
      }
    }
  }

  function handleA() {
    if (dlg) { advanceDlg(); return; }
    if (!$('levelup').hidden) { $('levelup').hidden = true; audio.play('confirm'); return; }
    if (!$('help').hidden) { $('help').hidden = true; return; }
    if (state.scene === 'map') {
      const ent = state.interact();
      if (!ent) { audio.play('cancel'); return; }
      if (ent.type === 'npc' && NPCS[ent.id]) {
        const n = NPCS[ent.id];
        playLines(n.lines.map((t) => ({ who: n.name, text: t })));
      } else if (ent.type === 'shop') openShop();
      else if (ent.type === 'inn') openInn();
      else if (ent.type === 'boss' && !state.flags['boss_' + state.chapter]) startBoss(ent);
      else audio.play('cancel');
    }
  }

  function handleB() {
    if (dlg) return;
    if (!$('levelup').hidden) { $('levelup').hidden = true; return; }
    if (!$('help').hidden) { $('help').hidden = true; return; }
    if (!$('battleSub').hidden) {
      $('battleSub').hidden = true;
      $('battleMenu').hidden = false;
      audio.play('cancel');
      return;
    }
    for (const id of ['shop', 'inn', 'pause']) {
      if (!$(id).hidden) { $(id).hidden = true; state.scene = 'map'; syncSceneDom(); audio.play('cancel'); return; }
    }
    if (state.scene === 'map') togglePause();
  }

  /* ------------------------------ 铺子 / 客栈 ------------------------------ */
  function openShop() {
    state.scene = 'shop';
    renderShop();
    syncSceneDom();
    audio.play('confirm');
  }

  function renderShop() {
    $('shopGold').textContent = '💰 ' + state.gold + ' 文';
    const list = $('shopList');
    list.innerHTML = '';
    for (const slot of SLOTS) {
      const cur = state.equip[slot];
      const h = document.createElement('div');
      h.className = 'shopHead';
      h.textContent = SLOT_NAMES[slot] + (cur >= 0 ? `（${EQUIP[slot][cur].name}）` : '');
      list.appendChild(h);
      EQUIP[slot].forEach((eq, tier) => {
        const stat = slot === 'weapon' ? `攻+${eq.atk}` : slot === 'armor' ? `防+${eq.def}` : `血+${eq.hp}`;
        const btn = document.createElement('button');
        btn.className = 'shopItem';
        btn.innerHTML = `<span>${eq.name} <em>${stat}</em></span><span>${eq.price} 文${tier <= cur ? ' · 已有' : ''}</span>`;
        if (tier <= cur) btn.disabled = true;
        else if (state.gold < eq.price) btn.classList.add('poor');
        btn.addEventListener('click', () => {
          audio.unlock();
          const r = state.buy(slot, tier);
          audio.play(r.ok ? 'coin' : 'cancel');
          if (!r.ok) toast(r.why);
          else { save(); renderShop(); }
        });
        list.appendChild(btn);
      });
    }
    const h2 = document.createElement('div');
    h2.className = 'shopHead';
    h2.textContent = '药品';
    list.appendChild(h2);
    for (const id of ITEM_IDS) {
      const it = ITEMS[id];
      const btn = document.createElement('button');
      btn.className = 'shopItem';
      btn.innerHTML = `<span>${it.name} <em>×${state.items[id] || 0}</em></span><span>${it.price} 文</span>`;
      if (state.gold < it.price) btn.classList.add('poor');
      btn.addEventListener('click', () => {
        audio.unlock();
        if (state.gold < it.price) { audio.play('cancel'); toast('钱不够——回去练几拳吧。'); return; }
        state.gold -= it.price;
        state.items[id] = (state.items[id] || 0) + 1;
        audio.play('coin');
        save();
        renderShop();
      });
      list.appendChild(btn);
    }
  }

  function openInn() {
    state.scene = 'inn';
    syncSceneDom();
    audio.play('confirm');
  }
  $('innRest').addEventListener('click', () => {
    audio.unlock();
    state.rest();
    save();
    audio.play('heal');
    $('inn').hidden = true;
    state.scene = 'map';
    syncSceneDom();
    toast('气血内力已回满——歇好了再上路');
  });
  $('innClose').addEventListener('click', () => {
    audio.play('cancel');
    $('inn').hidden = true;
    state.scene = 'map';
    syncSceneDom();
  });

  /* ------------------------------ 暂停 / 说明 ------------------------------ */
  function togglePause() {
    if (state.scene === 'pause') { state.scene = 'map'; audio.play('cancel'); }
    else if (state.scene === 'map') { state.scene = 'pause'; audio.play('confirm'); }
    else return;
    syncSceneDom();
  }
  $('btnResume').addEventListener('click', () => togglePause());
  $('btnHelp2').addEventListener('click', () => { $('help').hidden = false; audio.play('confirm'); });
  $('btnToTitle').addEventListener('click', () => {
    save();
    state.scene = 'title';
    $('btnContinue').hidden = !hasSave();
    syncSceneDom();
    audio.play('confirm');
  });
  $('btnHelp').addEventListener('click', () => { audio.unlock(); $('help').hidden = false; audio.play('confirm'); });
  $('helpClose').addEventListener('click', () => { $('help').hidden = true; audio.play('cancel'); });

  /* ------------------------------ 标题 / 选人 ------------------------------ */
  $('btnNew').addEventListener('click', () => {
    audio.unlock();
    if (hasSave() && !confirm('已有存档——开始新游戏将覆盖旧进度，继续？')) return;
    state.scene = 'select';
    syncSceneDom();
    audio.play('confirm');
  });
  $('btnContinue').addEventListener('click', () => {
    audio.unlock();
    if (loadSave()) {
      state.scene = 'map';
      syncSceneDom();
      toast(MAPS[state.chapter].name, 2.4);
      audio.play('confirm');
    } else {
      try { localStorage.removeItem(SAVE_KEY); } catch { /* noop */ }
      $('btnContinue').hidden = true;
      toast('存档读取失败，已清除');
    }
  });
  $('btnSelBack').addEventListener('click', () => { state.scene = 'title'; syncSceneDom(); audio.play('cancel'); });

  function buildSelect() {
    const wrap = $('selectCards');
    wrap.innerHTML = '';
    for (const id of CHAR_IDS) {
      const c = CHARS[id];
      const card = document.createElement('button');
      card.className = 'charCard';
      card.innerHTML =
        `<b style="color:${c.color}">${c.name}</b><em>${c.title}</em>` +
        `<p>${c.desc}</p><small>${c.skills.map((s) => SKILLS[s].name).join(' · ')}</small>`;
      card.addEventListener('click', () => {
        audio.unlock();
        state.newGame(id);
        save();
        syncSceneDom();
        playLines(STORY[0].intro, () => {
          toast(MAPS[0].name, 2.4);
          audio.play('gate');
        });
      });
      wrap.appendChild(card);
    }
  }

  /* ------------------------------ 升级 / 结局 ------------------------------ */
  function showLevelUp(ev) {
    $('luTitle').textContent = '升级！Lv.' + ev.lv;
    $('luSkills').textContent = ev.skills.length
      ? '新招式：' + ev.skills.join('、')
      : '气血内力回满，属性见长';
    $('levelup').hidden = false;
  }
  $('luOk').addEventListener('click', () => { $('levelup').hidden = true; audio.play('confirm'); });

  function showEnding() {
    state.scene = 'ending';
    const ch = STORY[STORY.length - 1];
    const lines = [...ch.ending[state.charId], ...ch.ending.common];
    $('endBody').innerHTML = lines.map((l) => {
      const { who, text } = resolveLine(l);
      return who === '旁白' ? `<p class="narr">${text}</p>` : `<p><b>${who}</b>：${text}</p>`;
    }).join('');
    $('endStats').textContent =
      `${CHARS[state.charId].name} · Lv.${state.lv} · 胜 ${state.won} 场 · 余钱 ${state.gold} 文`;
    syncSceneDom();
    audio.play('gate');
  }
  $('endAgain').addEventListener('click', () => {
    state.scene = 'title';
    $('btnContinue').hidden = !hasSave();
    syncSceneDom();
    audio.play('confirm');
  });

  /* ------------------------------ HUD ------------------------------ */
  function syncHUD() {
    if (state.charId) {
      const st = state.maxStats();
      $('hudChapter').textContent = MAPS[state.chapter].name;
      $('hudChar').textContent = `${CHARS[state.charId].name} Lv.${state.lv}`;
      $('hpFill').style.width = (100 * state.hp / st.hpMax) + '%';
      $('hpText').textContent = `${state.hp}/${st.hpMax}`;
      $('mpFill').style.width = (100 * state.mp / Math.max(1, st.mpMax)) + '%';
      $('mpText').textContent = `${state.mp}/${st.mpMax}`;
      $('hudGold').textContent = '💰 ' + state.gold;
    }
    $('btnMute').textContent = audio.muted ? '🔇' : '🔊';
  }

  $('btnMenu').addEventListener('click', () => { audio.unlock(); togglePause(); });
  $('btnMute').addEventListener('click', () => {
    audio.unlock();
    const m = audio.toggle();
    try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* noop */ }
    syncHUD();
  });

  /* ------------------------------ 主循环 ------------------------------ */
  let time = 0, last = performance.now(), moveCd = 0, movingT = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;

    // 事件队列
    if (evQ.length) {
      evT -= dt;
      if (evT <= 0) { const ev = evQ.shift(); applyEvent(ev); evT = evDelay(ev); }
    } else if (pendingEnd) {
      const r = pendingEnd;
      pendingEnd = null;
      onBattleEnd(r);
    }

    // 地图移动
    if (state.scene === 'map' && !dlg && $('levelup').hidden && $('help').hidden) {
      moveCd -= dt;
      movingT -= dt;
      if (moveCd <= 0) {
        const { dx, dy } = input.poll();
        let mx = dx, my = dy;
        if (dx && dy) { mx = 0; my = dy; } // 纵向优先
        if (mx || my) {
          const r = state.move(mx, my);
          if (r.moved) {
            moveCd = 0.16;
            movingT = 0.2;
            if (r.trigger) handleTrigger(r.trigger);
          }
        }
      }
    }

    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').hidden = true; }

    syncHUD();
    renderer.draw(state, state.scene, time, dt, movingT > 0);
    requestAnimationFrame(frame);
  }

  /* ------------------------------ 适配 ------------------------------ */
  function fit() {
    const r = $('stage').getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    const scale = Math.min(r.width / renderer.W, r.height / renderer.H);
    canvas.style.width = Math.floor(renderer.W * scale) + 'px';
    canvas.style.height = Math.floor(renderer.H * scale) + 'px';
  }
  window.addEventListener('resize', () => { applyTouchClass(); fit(); });
  window.addEventListener('orientationchange', () => setTimeout(() => { applyTouchClass(); fit(); }, 150));

  /* ------------------------------ 启动 ------------------------------ */
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
  window.addEventListener('keydown', () => audio.unlock(), { once: true });
  buildSelect();
  $('btnContinue').hidden = !hasSave();
  state.scene = 'title';
  syncSceneDom();
  syncHUD();
  fit();
  requestAnimationFrame(frame);
}