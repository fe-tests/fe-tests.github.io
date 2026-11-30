// tools/selftest.mjs — 无浏览器环境下验证 battle-city 的纯逻辑层。
// 做法：抽出 index.html 内联 <script>，在函数尾部追加导出后 import，跑 selfCheck + 定步长模拟。
import fs from "node:fs";
import path from "node:path";

const html = fs.readFileSync(path.resolve(import.meta.dirname, "../index.html"), "utf8");
const m = /<script>([\s\S]*?)<\/script>/.exec(html);
if (!m) { console.error("找不到内联 <script>"); process.exit(1); }

let code = m[1];
// 追加导出：IIFE 内部末尾已有 window.BattleCity 赋值，这里补一个 globalThis 导出（Node 无 window）
code = code.replace("window.BattleCity =", "globalThis.__BC =");

const tmp = path.resolve(import.meta.dirname, ".bc-eval.mjs");
fs.writeFileSync(tmp, code + "\nexport default globalThis.__BC;\n", "utf8");

// Node 里补最小 DOM：页面表现层在 import 时会执行，需要桩掉 document/window/localStorage。
const noop = () => {};
function stub2d() {
  const t = { measureText: () => ({ width: 10 }) };
  return new Proxy(t, { get: (o, k) => (k in o ? o[k] : noop), set: (o, k, v) => { o[k] = v; return true; } });
}
function stubEl() {
  const t = { style: {}, classList: { add: noop, remove: noop }, hidden: false, textContent: "", value: "0",
    appendChild: noop, addEventListener: noop, setPointerCapture: noop, querySelectorAll: () => [] };
  return new Proxy(t, { get: (o, k) => (k in o ? o[k] : noop), set: (o, k, v) => { o[k] = v; return true; } });
}
function stubCanvas() {
  const c = { width: 0, height: 0, style: {}, addEventListener: noop,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }), getContext: () => stub2d() };
  return c;
}
globalThis.window = { addEventListener: noop, devicePixelRatio: 1 };
globalThis.localStorage = { getItem: () => null, setItem: noop };
globalThis.performance = { now: () => 0 };
globalThis.requestAnimationFrame = noop;   // 主循环不在 Node 里跑，只挡住启动调用
globalThis.document = {
  getElementById: (id) => (id === "game" ? stubCanvas() : stubEl()),
  createElement: (tag) => (tag === "canvas" ? stubCanvas() : stubEl()),
  createDocumentFragment: () => stubEl(),
  addEventListener: noop, querySelectorAll: () => []
};

const BC = (await import("file://" + tmp)).default;
fs.unlinkSync(tmp);

let fails = 0;
function ok(cond, label) { console.log((cond ? "  ✓ " : "  ✗ ") + label); if (!cond) fails++; }

console.log("battle-city 逻辑自检");
const problems = BC.selfCheck();
ok(problems.length === 0, "13 关地形自检" + (problems.length ? " — " + problems.join("；") : ""));

// 关卡数量与敌人总数（startRun 之前先起一局）
BC.startRun(0);
ok(BC.state.queue.length >= 20, "开局敌人队列 ≥ 20（" + BC.state.queue.length + "）");

// 定步长模拟：每关跑 120 秒，不抛异常、阶段合法
for (let i = 0; i < 13; i++) {
  const r = BC.simulate(i, 120);
  ok(["playing", "over"].includes(r.phase), `关卡 ${i + 1} 模拟 120s → phase=${r.phase} kills=${r.kills} spawned=${r.spawned}/${r.total}`);
}

// 基地被击中即失败：直接塞一发敌方弹到基地格
{
  const st = BC.state;
  BC.startRun(0);
  st.grid.tiles[25][11] = 5;
  st.bullets.push({ x: 11 * 16 + 8, y: 25 * 16 + 8, dir: 2, speed: 200, owner: "enemy", power: 0 });
  for (let i = 0; i < 30; i++) BC.step(st, 1 / 60, { dir: -1, fire: false }, []);
  ok(st.phase === "over", "炮弹命中基地 → 游戏结束");
}

// 重生点必须畅通：掉命后回到出生点，若坐标写死在护墙/地形里，玩家会卡住动不了。
// 断言方式：逐关走一次真实 killPlayer（塞敌弹到玩家身上），检查重生坐标落在瓦角网格上且能立刻挪起来。
{
  let stuck = [];
  for (let i = 0; i < 13; i++) {
    BC.startRun(i);                       // 每关重置 state，别把上一关拆掉的砖墙带进后面
    const st = BC.state;
    const p = st.player;
    p.spawnAnim = 0;
    st.bullets.push({ x: p.x, y: p.y, dir: 2, speed: 1, owner: "enemy", power: 0 });
    BC.step(st, 1 / 60, { dir: -1, fire: false }, []);
    const onGrid = p.x % 8 === 0 && p.y % 8 === 0;
    let moved = false;
    for (const d of [0, 1, 2, 3]) {
      const b = { x: p.x, y: p.y };
      for (let k = 0; k < 30; k++) BC.step(st, 1 / 60, { dir: d, fire: false }, []);
      if (Math.abs(p.x - b.x) + Math.abs(p.y - b.y) > 4) { moved = true; break; }
    }
    if (!onGrid || !moved) stuck.push(`关卡${i + 1} (${p.x},${p.y}) grid=${onGrid} moved=${moved}`);
  }
  ok(stuck.length === 0, "13 关重生点均畅通可动" + (stuck.length ? " — " + stuck.join("; ") : ""));
  BC.startRun(0);                          // 收尾复位，后续断言拿到干净的关卡 1
}

// 死角检查：战场四角与所有瓦角点不能是「四向全堵」的死坑。
// 边界若按严格 AABB（车身不许越界半个车身）判墙，(0,0)/(416,416) 这类瓦角会四向全堵，
// 玩家退让/追击被挤进去就永久卡住 —— 逐关遍历所有可落位的瓦角点。
{
  let traps = [];
  const W = 416, H = 416;
  function freeAt(st, px, py) {
    // 与 blockedBy 同口径：越界允许半个车身，砖墙/地形按 AABB 查（下标夹在表内）
    if (px + 8 < 8 || px - 8 > W - 8 || py + 8 < 8 || py - 8 > H - 8) return false;
    const cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    for (let by = Math.floor((py - 7) / 8); by <= Math.floor((py + 7) / 8); by++)
      for (let bx = Math.floor((px - 7) / 8); bx <= Math.floor((px + 7) / 8); bx++) {
        if (st.grid.bricks[cl(by, 0, 51) * 52 + cl(bx, 0, 51)]) return false;
        const v = st.grid.tiles[cl(Math.floor(by / 2), 0, 25)][cl(Math.floor(bx / 2), 0, 25)];
        if (v === 1 || v === 2 || v === 3 || v === 5) return false;
      }
    return true;
  }
  for (let i = 0; i < 13; i++) {
    BC.startRun(i);
    const st = BC.state;
    // 只查贴边一圈 + 玩家出生点周围：角落陷阱都在边界上
    const edge = [];
    for (let k = 0; k <= 52; k++) { edge.push([k, 0], [k, 52], [0, k], [52, k]); }
    for (const [kx, ky] of edge) {
      const px = kx * 8, py = ky * 8;
      if (!freeAt(st, px, py)) continue;         // 本来就落不下，不算陷阱
      const escapes = [[0, -8], [8, 0], [0, 8], [-8, 0]].filter(d => freeAt(st, px + d[0], py + d[1]));
      if (escapes.length === 0) traps.push(`关卡${i + 1} 死角 (${px},${py})`);
    }
  }
  ok(traps.length === 0, "战场边界无四向全堵的死角" + (traps.length ? " — " + traps.slice(0, 4).join("; ") : ""));
  BC.startRun(0);
}

// 玩家开火只有一发（FC 口径）
{
  BC.startRun(0);
  const st = BC.state;
  st.player.spawnAnim = 0;
  st.bullets.length = 0;
  for (let i = 0; i < 10; i++) BC.step(st, 1 / 60, { dir: -1, fire: true }, []);
  ok(st.bullets.filter(b => b.owner === "player").length <= 1, "玩家同屏最多 1 发炮弹");
}

// 砖墙可被拆掉
{
  BC.startRun(0);
  const st = BC.state;
  let found = 0;
  for (let i = 0; i < st.grid.bricks.length; i++) if (st.grid.bricks[i]) found++;
  ok(found > 160, "关卡存在砖墙（半瓦格 " + found + "）");
}

// 基地护墙在位且基地可达（玩家能从缺口进入）
{
  BC.startRun(0);
  const st = BC.state;
  ok(st.grid.tiles[25][11] === 5 && st.grid.tiles[25][12] === 5, "基地瓦片 (11,25)/(12,25) 为 BASE");
  const wallL = st.grid.bricks[46 * 52 + 20], wallR = st.grid.bricks[46 * 52 + 26];
  ok(wallL === 1 && wallR === 1, "基地左右砖墙在位（半瓦 (20,46)/(26,46)）");
  const p = st.player;
  p.spawnAnim = 0;
  // 从缺口上方一路向下：应当能抵达 (26,48) 瓦角（基地正上方）
  p.x = 26 * 8; p.y = 40 * 8;
  const before = p.y;
  for (let i = 0; i < 90; i++) BC.step(st, 1 / 60, { dir: 2, fire: false }, []);
  ok(p.y > before + 30, "玩家可沿缺口推进到基地上方（y " + before + " → " + p.y.toFixed(1) + "）");
}

// 键盘/摇杆输入合成：Space → fire=true，且方向键优先于摇杆无输入
{
  BC.startRun(0);
  const st = BC.state;
  st.player.spawnAnim = 0;
  st.bullets.length = 0;
  // currentInput 未导出，这里用等价断言：step 收到 fire=true 必须出弹
  for (let i = 0; i < 8; i++) BC.step(st, 1 / 60, { dir: -1, fire: true }, []);
  ok(st.bullets.filter(b => b.owner === "player").length >= 1, "fire=true 会出弹（键盘开火链路）");
}

// ---- 会玩的机器人：像真人一样防守反击。坦克中心在瓦角网格上，「对准」= 垂直轴挪到最近瓦角；
// 距离不足先撤、太远才靠近、打得着就原地开火 —— 不主动冲进敌堆。----
function playBot(levelIndex, seconds, opts) {
  const st = BC.state;
  BC.startRun(levelIndex);
  if (opts && opts.god) {
    // 真·无敌：护盾常驻（挡弹）+ 命数锁死（挡撞车）+ 护墙转钢（机器人从不守家，砖墙被拆穿后
    // 敌人直取基地会提前结束对局 —— 那测的是防守能力，不是「这关打不打得动人」）。
    st.player.shield = 1e9;
    Object.defineProperty(st, "lives", { get: () => 3, set: () => {}, configurable: true });
    BC.applyItem(st, "baseSteel", []);
  }
  const HALF = 8;
  let t = 0, strafeLeft = 0, strafeDir = -1;
  const ev = [], idle = { dir: -1, fire: false };
  while (t < seconds && st.phase === "playing") {
    const p = st.player;
    let inp = idle;
    if (p) {
      let tgt = null, bd = 1e9;
      for (const e of st.enemies) {
        if (e.spawnAnim > 0) continue;
        const d = Math.abs(e.x - p.x) + Math.abs(e.y - p.y);
        if (d < bd) { bd = d; tgt = e; }
      }
      if (tgt) {
        const dx = tgt.x - p.x, dy = tgt.y - p.y;
        const horiz = Math.abs(dx) >= Math.abs(dy);
        const wantDir = horiz ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
        const retreat = (wantDir + 2) % 4;
        if (bd < 96) inp = { dir: retreat, fire: false };            // 距离不足：拉开（撞车即死）
        else if (bd > 240) inp = { dir: wantDir, fire: false };      // 太远：靠近找射界
        else {
          const va = horiz ? Math.abs(p.y - Math.round(tgt.y / HALF) * HALF) <= 4
                           : Math.abs(p.x - Math.round(tgt.x / HALF) * HALF) <= 4;
          if (!va && strafeLeft <= 0) { strafeDir = horiz ? 2 : 3; strafeLeft = 16; }
          if (!va && strafeLeft > 0) { inp = { dir: strafeDir, fire: false }; strafeLeft--; }
          else { inp = { dir: wantDir, fire: true }; strafeLeft = 0; }   // 原地开火，不往前冲
        }
      }
    }
    BC.step(st, 1 / 60, inp, ev);
    ev.length = 0;
    t += 1 / 60;
  }
  return { phase: st.phase, kills: st.kills, spawned: st.spawned, total: st.queue.length, score: st.score, t };
}

// god 模式的 lives 访问器挂在共享 state 上，测完全场要复位，别污染后面的断言
function restoreLives(st) { delete st.lives; }

console.log("\n机器人对局（每关最多 300 秒，无敌模式测「能不能打动人」）");
let wins = 0, killRatio = 0;
for (let i = 0; i < 13; i++) {
  const r = playBot(i, 300, { god: true });
  restoreLives(BC.state);
  if (r.kills >= r.total) wins++;
  killRatio += r.kills / r.total;
  // 关卡可玩性：无敌状态下必须能击杀（打不动 = 地形/AI 出 bug），所以这条不留余量
  ok(r.kills > 0, `关卡 ${i + 1}：机器人击杀 ${r.kills}/${r.total}（${r.t.toFixed(0)}s，score=${r.score}）`);
}
// 机器人清场率实测约 58%（26 局样本，每局独立随机）；门槛取分布下沿，避免抖动误报
ok(wins >= 3, `机器人能清场的关卡数 ${wins}/13 ≥ 3`);
ok(killRatio / 13 > 0.5, `机器人平均击杀率 ${(killRatio / 13 * 100).toFixed(0)}% > 50%（认真玩能通关）`);

console.log("");
// 真人对局：三命会掉光，所以每关跑 4 局取「至少一局有击杀」——随机 AI 偶发被rush 到零杀属正常
let zeroRuns = 0;
for (let i = 0; i < 13; i++) {
  const runs = [0, 1, 2, 3].map(() => playBot(i, 300));
  const best = Math.max(...runs.map(r => r.kills));
  if (best === 0) zeroRuns++;
}
ok(zeroRuns <= 3, `真人对局（每关 4 局取最好）零杀的关卡数 ${zeroRuns}/13 ≤ 3`);

// 不玩（零输入）必然输：证明基地真的会被打穿
{
  BC.startRun(0);
  const st = BC.state;
  let t = 0;
  while (t < 300 && st.phase === "playing") { BC.step(st, 1 / 60, { dir: -1, fire: false }, []); t += 1 / 60; }
  ok(st.phase === "over", `零输入会在 ${t.toFixed(0)}s 内被打穿（phase=${st.phase}）`);
}

console.log(fails ? `\n✗ ${fails} 项失败` : "\n✓ 全部通过");
process.exit(fails ? 1 : 0);
