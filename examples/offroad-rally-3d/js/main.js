/* 3D 四驱越野拉力（offroad-rally-3d）· js/main.js —— 入口装配
 * 流程：依赖/WebGL 探测 → renderer（sRGB + ACES + PCFSoft）→ PMREM 环境 → 输入/音频/HUD
 *       → 场景生命周期（菜单 ↔ 比赛）→ 主循环（物理 → 车 → 相机 → 太阳跟随 → HUD）→ 画质哨兵。
 * 接续开发：素材台账 ../docs/assets.md；设计 ../docs/design.md。 */

import { BIOMES, QUALITY, QUALITY_ORDER, FPS_DROP, PHYS, TERRAIN, SAVE_KEY } from './config.js';
import { createTrack } from './track.js';
import { createRace, startRace, stepRace, resetToGate } from './physics.js';
import { buildKit } from './textures.js';
import { buildScene } from './scenes.js';
import { buildCar } from './car.js';
import { createAudio } from './audio.js';
import { bindInput } from './input.js';
import { createHUD } from './hud.js';

const VENDOR_THREE = '../../assets/vendor/three/r128/three.min.js';
const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---- 最佳圈速存档（localStorage 不可用 → 内存兜底） ---- */
let best = {};
try { best = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') || {}; } catch (e) { best = {}; }
function persistBest() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(best)); } catch (e) { /* 隐私模式等 */ } }

/* ---- 运行时状态 ---- */
let renderer, scene, camera, pmrem, envTex = null;
// 桌面默认档：高 DPI 屏直接给 high（dpr 2，避免 1.5 欠采样发糊）；触屏给 low
let qualityLevel = isTouch ? 'low' : ((window.devicePixelRatio || 1) >= 2 ? 'high' : 'mid');
let cur = null;          // { biome, track, kit, scene3, car, race }
let paused = false;
let hud, input, audio;
let goTimer = 0;
let ctxLostAt = 0;       // 上下文丢失时刻（探针用）
let frames = 0;          // 渲染帧计数（探针用）

hud = createHUD({
  onStart: (id) => { audio.ensure(); startScene(id); },
  onMenu: () => toMenu(),
  onRetry: () => startScene(cur ? cur.biome.id : BIOMES[0].id),
  onQuality: (q) => setQuality(q),
  onQualityCycle: () => {
    const i = QUALITY_ORDER.indexOf(qualityLevel);
    setQuality(QUALITY_ORDER[(i + 1) % QUALITY_ORDER.length]);
  },
  onPauseResume: () => togglePause(),
});
input = bindInput(() => audio && audio.ensure(), () => togglePause());
audio = createAudio();

/* ---- 探测：不得白屏 ---- */
function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
  } catch (e) { return false; }
}

if (typeof THREE === 'undefined') {
  hud.failPanel({
    title: '缺少 Three.js r128（本地依赖未加载）',
    lines: [
      '本页面的运行时依赖已随仓库提供，路径：' + VENDOR_THREE,
      '请确认该文件存在；若是 git 拉取后缺失，执行 git checkout -- assets/vendor/three/。',
      '不要改用外部 CDN —— 本页面按站内规范离线加载本地 vendor 资源。',
      '并用 node server.js 以 HTTP 打开（ES module 在 file:// 下受限）。',
    ],
  });
} else if (!hasWebGL()) {
  hud.failPanel({
    title: '这台设备上的浏览器拿不到 WebGL',
    lines: [
      '可尝试：更新浏览器 / 开启「硬件加速」/ 关闭省电模式后重试。',
      '手机用户建议 Chrome / Edge / Safari 最新版。',
      '3D 驾驶是核心玩法，本页不提供 2D 简版。',
    ],
  });
} else {
  boot();
}

function boot() {
  renderer = new THREE.WebGLRenderer({ antialias: !isTouch, powerPreference: 'high-performance', stencil: false });
  renderer.outputEncoding = THREE.sRGBEncoding;          // r128 色彩口径（r15x 才改名 outputColorSpace）
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);
  renderer.domElement.id = 'gl';

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 900);
  pmrem = new THREE.PMREMGenerator(renderer);

  applyDpr();
  onResize();   // boot 必须 setSize 一次：否则缓冲停在默认 300×150，被 CSS 拉伸全屏 = 整幅糊化
  hud.setQuality(qualityLevel);
  hud.showMenu(best);
  hud.loaded();   // 菜单态收起 loading（progress 会在进场景时重新展开）

  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (cur && cur.race.phase === 'racing') { paused = true; hud.pausePanel(true); } audio.mute(true); }
    else audio.mute(false);
  });
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();   // 允许浏览器恢复（swiftshader/驱动回收时常见）
    ctxLostAt = performance.now();
    hud.failPanel({ title: 'WebGL 上下文丢失', lines: ['显卡驱动或浏览器回收了上下文，正在自动恢复…', '若长期停在此页，点重试或关闭其它占用 GPU 的页面。'] });
  });
  // 恢复后 three 会重建 GL 状态，但 PMREM 环境贴图需重烘（渲染目标恢复后是空的）；
  // 覆盖层也要按当前阶段回位（丢失时 failPanel 收起过菜单/ HUD）
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    ctxLostAt = 0;
    hud.hideFail();
    if (cur && cur.race.phase !== 'menu') hud.showHud(true);
    else hud.showMenu(best);
    if (cur) scene.environment = bakeEnv(cur.biome, cur.kit);
    console.info('[offroad-rally] WebGL 上下文已恢复');
  });

  // ?scene=desert 直达（headless/分享链接用）
  const q = new URLSearchParams(location.search).get('scene');
  if (q && BIOMES.some((b) => b.id === q)) startScene(q);

  let last = performance.now();
  let fpsAcc = 0, fpsN = 0, fpsT = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);   // 固定上限：切后台回来不爆步长
    last = now;
    if (!cur) { renderer.render(scene, camera); frames++; return; }

    const race = cur.race;
    if (input.consumeReset() && race.phase === 'racing' && !paused) resetToGate(race, cur.track);

    if (!paused) {
      const inp = input.sample();
      const evs = stepRace(race, cur.track, inp, dt);
      for (const e of evs) handleEvent(e);
      cur.scene3.setNextGate(race.cp);
      audio.setEngine(race.phase === 'racing' ? Math.abs(race.v) / PHYS.vMax : 0, inp.throttle);
      if (race.phase === 'countdown') hud.countdown(Math.max(1, Math.ceil(race.cd)));
      if (goTimer > 0) { goTimer -= dt; if (goTimer <= 0) hud.hideCount(); }
    }

    cur.car.update(race, cur.track, dt, { dustK: QUALITY[qualityLevel].dustK, reducedMotion });
    updateCamera(race, dt);

    // 太阳与阴影相机跟随车
    const gy = cur.track.heightAt(race.x, race.z);
    cur.scene3.sun.position.set(race.x + cur.scene3.sunDir.x * 180, gy + cur.scene3.sunDir.y * 180, race.z + cur.scene3.sunDir.z * 180);
    cur.scene3.sun.target.position.set(race.x, gy, race.z);

    hud.setHud({
      sceneEmoji: cur.biome.emoji, sceneName: cur.biome.name,
      lap: race.lap, cp: race.cp, gateTotal: cur.track.gates.length,
      speed: race.v, tLap: race.tLap, tLast: race.tLast, tBest: best[cur.biome.id],
    });

    renderer.render(scene, camera);
    frames++;

    // fps 哨兵：3 s 均值低于阈值自动降一档
    fpsAcc += dt; fpsN++; fpsT += dt;
    if (fpsT >= 3) {
      const avg = fpsN / fpsAcc;
      fpsAcc = 0; fpsN = 0; fpsT = 0;
      const i = QUALITY_ORDER.indexOf(qualityLevel);
      if (avg < FPS_DROP && i > 0) setQuality(QUALITY_ORDER[i - 1]);
    }
  }
  requestAnimationFrame(frame);
}

/* ------------------------------ 事件 ------------------------------ */
function handleEvent(e) {
  if (!cur) return;
  if (e.type === 'beep') { audio.beep(e.n); hud.countdown(e.n); }
  if (e.type === 'go') { audio.go(); hud.countdown('GO'); goTimer = 0.8; }
  if (e.type === 'gate') audio.gate();
  if (e.type === 'lap') audio.lap();
  if (e.type === 'finish') {
    audio.finish();
    hud.hideCount();
    const id = cur.biome.id;
    const lapBest = Math.min.apply(null, e.laps);
    const newRecord = best[id] == null || lapBest < best[id];
    if (newRecord) { best[id] = lapBest; persistBest(); }
    hud.finishPanel({
      sceneEmoji: cur.biome.emoji, sceneName: cur.biome.name,
      tTotal: e.tTotal * 1000, laps: e.laps.map((t) => t * 1000),
      best: best[id] * 1000, newRecord,
    });
    hud.showHud(false);
  }
}

function togglePause() {
  if (!cur || cur.race.phase === 'menu' || cur.race.phase === 'finished') return;
  paused = !paused;
  hud.pausePanel(paused);
  audio.mute(paused);
}

/* ------------------------------ 场景生命周期 ------------------------------ */

/** 用本场景天空烘 PMREM 环境贴图（startScene 与上下文恢复后共用） */
function bakeEnv(biome, kit) {
  const envScene = new THREE.Scene();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(60, 24, 16),
    new THREE.MeshBasicMaterial({ map: kit.sky, side: THREE.BackSide })
  );
  envScene.add(dome);
  const tex = pmrem.fromScene(envScene, 0.04).texture;
  dome.geometry.dispose();
  dome.material.dispose();
  return tex;
}

async function startScene(id) {
  const biome = BIOMES.find((b) => b.id === id) || BIOMES[0];
  hud.hideMenu();
  hud.finishPanel && document.body.contains(hud.finish) && hud.finish.classList.add('hidden');
  hud.showHud(true);
  await disposeCur();

  hud.progress(0.06, '生成赛道…');
  const track = createTrack(biome);
  hud.progress(0.12, '加载贴图…');
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const kit = await buildKit(THREE, biome, aniso, (p, m) => hud.progress(0.12 + p * 0.62, m));
  hud.progress(0.82, '装配场景…');
  const quality = QUALITY[qualityLevel];
  const scene3 = buildScene(THREE, biome, track, kit, quality);
  scene.add(scene3.group);
  scene.fog = new THREE.Fog(new THREE.Color(biome.sky.fog), biome.sky.fogNear, biome.sky.fogFar);

  // PMREM 环境反射（车漆/玻璃/镀铬的反射来源 = 本场景天空）
  envTex = bakeEnv(biome, kit);
  scene.environment = envTex;

  const car = buildCar(THREE, kit, biome);
  car.setPxScale(renderer.getPixelRatio());
  scene.add(car.root);
  scene.add(car.dustPoints);

  const race = createRace(track, biome);
  startRace(race);
  cur = { biome, track, kit, scene3, car, race };
  paused = false;
  hud.pausePanel(false);
  hud.loaded();
  if (isTouch) input.setTouchUI(true);

  // 相机直接落到车后，避免首帧闪
  const h = race.heading;
  camera.position.set(race.x - Math.sin(h) * 7.5, track.heightAt(race.x, race.z) + 3.4, race.z - Math.cos(h) * 7.5);
  camera.lookAt(race.x, track.heightAt(race.x, race.z) + 1.2, race.z);
}

async function disposeCur() {
  if (!cur) return;
  scene.remove(cur.scene3.group);
  scene.remove(cur.car.root);
  scene.remove(cur.car.dustPoints);
  cur.scene3.dispose();
  cur.car.dispose();
  cur.kit.dispose();
  if (envTex) { envTex.dispose(); envTex = null; }
  scene.environment = null;
  scene.fog = null;
  cur = null;
}

function toMenu() {
  disposeCur();
  paused = false;
  hud.pausePanel(false);
  hud.hideCount();
  if (isTouch) input.setTouchUI(false);
  hud.showMenu(best);
}

/* ------------------------------ 相机 / 画质 / 生命周期 ------------------------------ */
const camPos = { x: 0, y: 3, z: 0 };
function updateCamera(race, dt) {
  const h = race.heading;
  const sr = Math.min(1, Math.abs(race.v) / PHYS.vMax);
  const gy = cur.track.heightAt(race.x, race.z);
  const back = 7.5 + sr * 1.6, up = 3.4;
  const tx = race.x - Math.sin(h) * back, tz = race.z - Math.cos(h) * back, ty = gy + up;
  const k = 1 - Math.exp(-dt * 4.5);
  camPos.x += (tx - camPos.x) * k;
  camPos.y += (ty - camPos.y) * k;
  camPos.z += (tz - camPos.z) * k;
  camera.position.set(camPos.x, camPos.y, camPos.z);
  camera.lookAt(race.x + Math.sin(h) * 4, gy + 1.3, race.z + Math.cos(h) * 4);
  const fovT = reducedMotion ? 70 : 68 + sr * 10;
  if (Math.abs(camera.fov - fovT) > 0.05) {
    camera.fov += (fovT - camera.fov) * Math.min(1, 6 * dt);
    camera.updateProjectionMatrix();
  }
}

function applyDpr() {
  if (!renderer) return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALITY[qualityLevel].dprMax));
  if (cur) cur.car.setPxScale(renderer.getPixelRatio());
}

function setQuality(q) {
  if (!QUALITY[q] || q === qualityLevel) return;
  qualityLevel = q;
  hud.setQuality(q);
  applyDpr();
  if (cur) {
    const sun = cur.scene3.sun;
    sun.castShadow = QUALITY[q].shadow;
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    sun.shadow.mapSize.set(QUALITY[q].shadowSize, QUALITY[q].shadowSize);
    // shortcut: 道具密度 propK 只在装配时生效，改档后下次进场景才变；升级路径 = 整场景重建
  }
}

function onResize() {
  if (!renderer) return;
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}

/* headless/截图探针入口 */
window.__rally = () => ({
  phase: cur ? cur.race.phase : 'boot',
  speed: cur ? cur.race.v : 0,
  x: cur ? cur.race.x : 0,
  z: cur ? cur.race.z : 0,
  lap: cur ? cur.race.lap : 0,
  cp: cur ? cur.race.cp : 0,
  biome: cur ? cur.biome.id : null,
  quality: qualityLevel,
  drawCalls: renderer ? renderer.info.render.calls : 0,
  frames,
  ctxLostAt,
  tex: cur ? { ground: cur.kit.ground.fallback, track: cur.kit.track.fallback, rock: cur.kit.rock ? cur.kit.rock.fallback : null } : null,
  gl: renderer ? { w: renderer.domElement.width, h: renderer.domElement.height, cw: renderer.domElement.clientWidth, ch: renderer.domElement.clientHeight, ratio: renderer.getPixelRatio() } : null,
});
window.__rallyStart = (id) => startScene(id);