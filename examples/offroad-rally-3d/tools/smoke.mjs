/* 3D 四驱越野拉力 · 纯逻辑冒烟测试（不启动浏览器）
 * 用法（站点根目录）：node examples/offroad-rally-3d/tools/smoke.mjs
 * 覆盖：模块图 / 赛道确定性与几何 / 物理状态机与手感 / 源码口径钉测 / 素材预算
 *
 * 约定：只 import「顶层不碰 DOM / three」的纯逻辑模块（config/track/physics）；
 *      渲染层模块（scenes/car/textures…）用源码正则钉测，不在 Node 里执行。
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGE = path.resolve(HERE, '..');
const read = (rel) => readFileSync(path.join(PAGE, rel), 'utf8');
const readSafe = (rel) => (existsSync(path.join(PAGE, rel)) ? read(rel) : null);

let fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) console.log(`  ✓ ${name}${extra ? ' — ' + extra : ''}`);
  else { fail++; console.error(`  ✗ ${name}${extra ? ' — ' + extra : ''}`); }
};

console.log('3D 四驱越野拉力 · 纯逻辑冒烟');

/* ============ 0) 模块图：纯逻辑模块必须能在无浏览器环境里 import ============ */
const cfg = await import('../js/config.js');
const trk = await import('../js/track.js');
const phy = await import('../js/physics.js');

let missing = [];
const need = [
  ['config.js', cfg, ['TERRAIN', 'PHYS', 'QUALITY', 'QUALITY_ORDER', 'BUDGET', 'SAVE_KEY', 'BIOMES']],
  ['track.js', trk, ['mulberry32', 'createTrack']],
  ['physics.js', phy, ['createRace', 'startRace', 'stepRace', 'resetToGate']],
];
for (const [name, mod, keys] of need) for (const k of keys) if (mod[k] === undefined) missing.push(`${name}.${k}`);
ok('模块图：config/track/physics 可在 Node import，关键导出齐全', missing.length === 0, missing.join(' | '));

/* ============ 1) config 合理性 ============ */
ok('PHYS：极速 25~40 m/s、圈数 ≥1、门半径 6~12 m',
  cfg.PHYS.vMax > 25 && cfg.PHYS.vMax < 40 && cfg.PHYS.laps >= 1 && cfg.PHYS.gateR >= 6 && cfg.PHYS.gateR <= 12);
ok('SAVE_KEY 带版本号', /^offroad4x4\.best\.v\d+$/.test(cfg.SAVE_KEY));
ok('BIOMES 三场景，id/seed 不重复',
  cfg.BIOMES.length === 3 && new Set(cfg.BIOMES.map((b) => b.id)).size === 3 && new Set(cfg.BIOMES.map((b) => b.seed)).size === 3);
ok('QUALITY 三档 dpr 递增、低档关阴影',
  cfg.QUALITY_ORDER.length === 3 && cfg.QUALITY_ORDER.every((k) => cfg.QUALITY[k])
  && cfg.QUALITY.low.dprMax < cfg.QUALITY.mid.dprMax && cfg.QUALITY.mid.dprMax < cfg.QUALITY.high.dprMax
  && cfg.QUALITY.low.shadow === false && cfg.QUALITY.mid.shadow === true);

/* ============ 2) 赛道：门在样条上 / 闭环长度 / 高度场 / 压平 / 地表 / 确定性 ============ */
for (const b of cfg.BIOMES) {
  const t = trk.createTrack(b);
  let onCurve = true;
  for (const g of t.gates) {
    let dmin = Infinity;
    for (const p of t.pts) dmin = Math.min(dmin, Math.hypot(p.x - g.x, p.z - g.z));
    if (dmin > 1.5) onCurve = false;
  }
  ok(`${b.id}：${t.gates.length} 个检查点全在样条上（≤1.5 m）`, onCurve && t.gates.length === b.track.gates);
  ok(`${b.id}：闭环长度 500~1400 m`, t.len > 500 && t.len < 1400, `len=${t.len.toFixed(0)}`);

  let finite = true, maxJump = 0, prevH = null;
  for (let i = 0; i <= 40; i++) {
    const x = -240 + i * 12, z = -240 + (i % 7) * 31;
    const h = t.heightAt(x, z);
    if (!Number.isFinite(h)) finite = false;
    if (prevH !== null) maxJump = Math.max(maxJump, Math.abs(h - prevH));
    prevH = h;
  }
  ok(`${b.id}：heightAt 41 点采样有限、相邻差 ≤16 m（脊状噪声尺度合理）`, finite && maxJump <= 16, `maxJump=${maxJump.toFixed(2)}`);

  let bedMax = 0;
  for (let i = 0; i < t.pts.length; i += 13) {
    const p = t.pts[i];
    bedMax = Math.max(bedMax, Math.abs(t.heightAt(p.x, p.z)), Math.abs(t.heightAt(p.x + p.tz * 2, p.z - p.tx * 2)));
  }
  ok(`${b.id}：赛道走廊压平 |h| < 0.4 m`, bedMax < 0.4, `bedMax=${bedMax.toFixed(3)}`);

  const g0 = t.gates[0];
  const sIn = t.surfaceAt(g0.x, g0.z);
  const sOut = t.surfaceAt(g0.x + g0.tz * (b.track.halfW + 8), g0.z - g0.tx * (b.track.halfW + 8));
  ok(`${b.id}：surfaceAt 门上=赛道带、外 8 m=离路且 k 递减`,
    (sIn.kind === 'track' || sIn.kind === 'road') && sOut.kind === 'off' && sOut.k < sIn.k,
    `${sIn.kind}(k=${sIn.k}) → ${sOut.kind}(k=${sOut.k})`);

  const t2 = trk.createTrack(b);
  ok(`${b.id}：同种子 → 同赛道`, t2.gates.every((g, i) => g.x === t.gates[i].x && g.z === t.gates[i].z));
}

/* ============ 3) 物理：合成直/环赛道上的确定手感 ============ */
const mk = (o = {}) => ({ throttle: o.throttle || 0, brake: o.brake || 0, steer: o.steer || 0, hand: !!o.hand });
const DT = 1 / 60;
function toRacing(s, t) {
  if (s.phase === 'menu') phy.startRace(s);
  for (let i = 0; i < 300 && s.phase === 'countdown'; i++) phy.stepRace(s, t, mk(), DT);
  return s;
}

// 直线假赛道：0 号门在原点作出生点（cp 从 1 起算故不计），其余门放 5000 m 外（车永远到不了），地表恒 k
const straight = (k) => ({
  gates: [{ x: 0, z: 0, tx: 1, tz: 0, s: 0 }, ...Array.from({ length: 3 }, () => ({ x: 5000, z: 0, tx: 1, tz: 0, s: 0 }))],
  surfaceAt: () => ({ kind: 'track', k }), gradAlong: () => 0, heightAt: () => 0,
});
{
  const b = cfg.BIOMES[0];
  const t = trk.createTrack(b);
  let s = phy.createRace(t, b);
  ok('createRace：menu 起手、出生点=0 号门、cp 从 1 起算', s.phase === 'menu' && s.cp === 1 && Math.hypot(s.x - t.gates[0].x, s.z - t.gates[0].z) < 0.01);
  phy.startRace(s);
  let beeps = 0, go = false;
  for (let i = 0; i < 260; i++) for (const e of phy.stepRace(s, t, mk(), DT)) { if (e.type === 'beep') beeps++; if (e.type === 'go') go = true; }
  ok('倒计时：3 声 beep + GO 后进入 racing', beeps === 3 && go && s.phase === 'racing', `beeps=${beeps}`);
}
{
  const t = straight(1);
  let s = toRacing(phy.createRace({ gates: t.gates }, cfg.BIOMES[0]), t);
  for (let i = 0; i < 360; i++) phy.stepRace(s, t, mk({ throttle: 1 }), DT);
  ok('直线全油门 6 s 逼近极速（k=1 → >30 m/s）', s.v > 30, `v=${s.v.toFixed(1)}`);

  s = toRacing(phy.createRace({ gates: t.gates }, cfg.BIOMES[0]), t);
  for (let i = 0; i < 120; i++) phy.stepRace(s, t, mk({ throttle: 1 }), DT);
  const h0 = s.heading;
  for (let i = 0; i < 60; i++) phy.stepRace(s, t, mk({ throttle: 1, steer: 1 }), DT);
  ok('转向：1 s 满舵航向变化 >0.5 rad', Math.abs(s.heading - h0) > 0.5, `Δ=${Math.abs(s.heading - h0).toFixed(2)}`);

  // 漂移 vs 抓地：同速同舵，手刹滑移角显著更大
  const slip = (hand) => {
    const st = toRacing(phy.createRace({ gates: t.gates }, cfg.BIOMES[0]), t);
    for (let i = 0; i < 120; i++) phy.stepRace(st, t, mk({ throttle: 1 }), DT);
    for (let i = 0; i < 48; i++) phy.stepRace(st, t, mk({ throttle: 1, steer: 1, hand }), DT);
    let d = st.heading - st.velH;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d);
  };
  const sh = slip(true), sg = slip(false);
  ok('手刹漂移：滑移角显著大于抓地', sh > 0.3 && sg < 0.25, `hand=${sh.toFixed(2)} grip=${sg.toFixed(2)}`);

  const vRoad = (() => { const st = toRacing(phy.createRace({ gates: t.gates }, cfg.BIOMES[0]), t); for (let i = 0; i < 300; i++) phy.stepRace(st, t, mk({ throttle: 1 }), DT); return st.v; })();
  const vOff = (() => { const t2 = straight(0.72); const st = toRacing(phy.createRace({ gates: t2.gates }, cfg.BIOMES[0]), t2); for (let i = 0; i < 300; i++) phy.stepRace(st, t2, mk({ throttle: 1 }), DT); return st.v; })();
  ok('离路降速：k=0.72 极速明显低于路面', vOff < vRoad - 5, `road=${vRoad.toFixed(1)} off=${vOff.toFixed(1)}`);
}
{
  // 检查点按序 + 计圈 + 完赛：4 门环形假赛道，2 圈
  const R = 100;
  const gates = [0, 1, 2, 3].map((i) => {
    const a = (i / 4) * Math.PI * 2;
    return { x: Math.cos(a) * R, z: Math.sin(a) * R, tx: -Math.sin(a), tz: Math.cos(a), s: i * R };
  });
  const t = { gates, surfaceAt: () => ({ kind: 'track', k: 1 }), gradAlong: () => 0, heightAt: () => 0 };
  const b = cfg.BIOMES[0];
  const s = toRacing(phy.createRace(t, b), t);
  let gateEv = 0, lapEv = 0, fin = null;
  // 2 圈 = g1,g2,g3(圈1 wrap) → g0,g1,g2,g3(圈2 wrap → finish)，共 7 次过门
  const seq = [1, 2, 3, 0, 1, 2, 3];
  for (const gi of seq) {
    s.x = gates[gi].x; s.z = gates[gi].z; s.v = 5;
    for (const e of phy.stepRace(s, t, mk(), DT)) {
      if (e.type === 'gate') gateEv++;
      if (e.type === 'lap') lapEv++;
      if (e.type === 'finish') fin = e;
    }
  }
  ok('检查点按序：2 圈顺序通过 7 次 = 7 个 gate 事件', gateEv === 7, `gateEv=${gateEv}`);
  ok('计圈与完赛：2 圈后 finish，laps 记录 2 个圈时', lapEv === 1 && fin && s.phase === 'finished' && fin.laps.length === 2, `lapEv=${lapEv} fin=${!!fin}`);

  // 乱序：cp=1 时直接站到 2 号门不计数
  const s2 = toRacing(phy.createRace(t, b), t);
  s2.x = gates[2].x; s2.z = gates[2].z;
  let ev2 = phy.stepRace(s2, t, mk(), DT);
  ok('乱序过门不计数', !ev2.some((e) => e.type === 'gate'));

  // 出界软夹回 + NaN 守卫
  const s3 = toRacing(phy.createRace(t, b), t);
  s3.x = 1e5; s3.z = 0; s3.v = 20;
  phy.stepRace(s3, t, mk(), DT);
  ok('出界软夹回地形边', Math.abs(s3.x) <= cfg.TERRAIN.size / 2 - cfg.PHYS.boundPad + 0.01, `x=${s3.x.toFixed(1)}`);
  const s4 = toRacing(phy.createRace(t, b), t);
  s4.v = NaN; s4.heading = NaN;
  phy.stepRace(s4, t, mk({ throttle: 1 }), DT);
  ok('NaN 守卫：数值爆炸后复位且有限', Number.isFinite(s4.x) && Number.isFinite(s4.v) && Number.isFinite(s4.heading));
}

/* ============ 4) 源码口径钉测（渲染层不在 Node 执行，只钉字符串） ============ */
{
  const idx = read('index.html');
  ok('index.html 引用本地 vendor three（相对路径）', idx.includes('../../assets/vendor/three/r128/three.min.js'));
  ok('index.html 无外部 CDN src', !/src\s*=\s*["']https?:\/\//.test(idx));
  ok('index.html 模块入口 ./js/main.js', idx.includes('./js/main.js'));
  const trkSrc = read('js/track.js'), phySrc = read('js/physics.js');
  ok('track/physics 标出 ENGINE-START/END（可抽离 Node 校验）',
    trkSrc.includes('/* ENGINE-START */') && trkSrc.includes('/* ENGINE-END */')
    && phySrc.includes('/* ENGINE-START */') && phySrc.includes('/* ENGINE-END */'));
  const mainSrc = readSafe('js/main.js');
  ok('main.js：sRGBEncoding 口径 + PMREM 环境反射 + THREE 探测',
    !!mainSrc && mainSrc.includes('sRGBEncoding') && mainSrc.includes('PMREMGenerator') && mainSrc.includes("typeof THREE === 'undefined'"));
  const hudSrc = readSafe('js/hud.js');
  ok('返回门户 href="/" 在入口页（相对形式，兼容子路径部署）', idx.includes('href="/"') && !!hudSrc);
  const inSrc = readSafe('js/input.js');
  ok('input.js 手柄支持（Gamepad API + 非安全上下文守卫 + 连接事件）',
    !!inSrc && inSrc.includes('getGamepads') && inSrc.includes('gamepadconnected') && inSrc.includes('if (!navigator.getGamepads) return null'));
  ok('hud 菜单含手柄操作提示', !!hudSrc && hudSrc.includes('手柄'));
  const texSrc = readSafe('js/textures.js');
  ok('textures.js TEX_BASE 为一级路径（js/ → 页面根 data/tex/）', !!texSrc && texSrc.includes("new URL('../data/tex/'"));
}

/* ============ 5) 素材预算 ============ */
{
  const TEX = path.join(PAGE, 'data', 'tex');
  let bytes = 0, maxOne = 0, packs = new Set();
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = path.join(dir, name);
      if (statSync(p).isDirectory()) { packs.add(name); walk(p); }
      else { const s = statSync(p).size; bytes += s; maxOne = Math.max(maxOne, s); }
    }
  };
  walk(TEX);
  ok(`贴图入库总量 ≤ ${cfg.BUDGET.texDiskMb} MB、单张 ≤ 6 MB、6 个包`,
    bytes <= cfg.BUDGET.texDiskMb * 1024 * 1024 && maxOne <= 6 * 1024 * 1024 && packs.size === 6,
    `${(bytes / 1048576).toFixed(1)} MB / max ${(maxOne / 1048576).toFixed(1)} MB / ${packs.size} packs`);
  for (const b of cfg.BIOMES) {
    const sum = Object.values(b.props).reduce((a, c) => a + c, 0);
    ok(`${b.id}：道具实例总数 ≤ 400（高画质档）`, sum <= 400, `sum=${sum}`);
  }
  const used = new Set();
  for (const b of cfg.BIOMES) for (const v of Object.values(b.tex)) used.add(v);
  ok('贴图包引用与入库一致（6 包）', used.size === 6 && [...used].every((u) => packs.has(u)), [...used].join(','));
}

console.log(fail === 0 ? '\n全部通过 ✓' : `\n${fail} 项未通过 ✗`);
process.exit(fail === 0 ? 0 : 1);
