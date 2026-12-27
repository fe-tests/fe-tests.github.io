import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const ASSET_URL = (p) => `assets/${p}`;
let LAYOUT, W, WL, HALF, CEIL, HM;

const $ = (id) => document.getElementById(id);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function smoothstep(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ seasons
const C = (hex) => new THREE.Color(hex);
const SEASONS = [
  { name: '春', grass: 0x6fae4a, grass2: 0x8cc25c, rock: 0x84796c, sand: 0xd9c99b, bed: 0x5a6a52,
    snow: 0xf2f6f6, snowline: 245, water: 0x3f7fae, sky: 0xa4c8e6, top: 0x5f96cf, fog: 0xb9d4e8,
    sun: 0xfff0d4, sunI: 2.7, sunElev: 0.55, hemiSky: 0xbcd8ee, hemiGnd: 0x66785a, hemiI: 0.85,
    pine: 0x4d8a4a, broad: 0x7cb954, snowfall: 0, fogFar: 2900 },
  { name: '夏', grass: 0x4a923c, grass2: 0x3c8232, rock: 0x7a736a, sand: 0xd7c594, bed: 0x4a6248,
    snow: 0xecf2f3, snowline: 305, water: 0x2e7fa6, sky: 0x82b4e2, top: 0x3f7ec2, fog: 0xa9c9e2,
    sun: 0xfff6e2, sunI: 3.1, sunElev: 0.78, hemiSky: 0xa9c9e8, hemiGnd: 0x55684a, hemiI: 0.95,
    pine: 0x2e6d33, broad: 0x3f8a37, snowfall: 0, fogFar: 3200 },
  { name: '秋', grass: 0xa5803a, grass2: 0x8f6d2e, rock: 0x75675b, sand: 0xd3b989, bed: 0x6a6248,
    snow: 0xe9edee, snowline: 268, water: 0x4a7890, sky: 0xadbccb, top: 0x6f8fae, fog: 0xc6ced6,
    sun: 0xffe7bd, sunI: 2.35, sunElev: 0.45, hemiSky: 0xc2cad6, hemiGnd: 0x6a5c40, hemiI: 0.8,
    pine: 0x3c6a38, broad: 0xc2792a, snowfall: 0, fogFar: 2800 },
  { name: '冬', grass: 0xb9c5c3, grass2: 0xc6cfcd, rock: 0x8b9096, sand: 0xcbcabe, bed: 0x77828a,
    snow: 0xf7fafc, snowline: 16, water: 0x82a9bd, sky: 0xa3b3c2, top: 0x74899e, fog: 0xcbd5dd,
    sun: 0xe9eff8, sunI: 1.75, sunElev: 0.34, hemiSky: 0xc9d5df, hemiGnd: 0x8b959b, hemiI: 0.95,
    pine: 0x93a99c, broad: 0xd0d8da, snowfall: 1, fogFar: 2350 },
];
const COLOR_KEYS = ['grass', 'grass2', 'rock', 'sand', 'bed', 'snow', 'water', 'sky', 'top', 'fog', 'sun', 'hemiSky', 'hemiGnd', 'pine', 'broad'];
const NUM_KEYS = ['snowline', 'sunI', 'sunElev', 'hemiI', 'snowfall', 'fogFar'];
const SEASON_PARAMS = SEASONS.map((s) => {
  const p = { ...s };
  for (const k of COLOR_KEYS) p[k] = C(s[k]);
  return p;
});
function cloneParams(p) {
  const q = { ...p };
  for (const k of COLOR_KEYS) q[k] = p[k].clone();
  return q;
}
const _tmpC = new THREE.Color();
function lerpParams(a, b, t, out) {
  for (const k of COLOR_KEYS) out[k].copy(a[k]).lerp(b[k], t);
  for (const k of NUM_KEYS) out[k] = lerp(a[k], b[k], t);
  return out;
}

// ------------------------------------------------------------------ state
let renderer, scene, camera, sun, hemi, terrain, terrainGeo;
let waterMat, skyMat, snowPts, snowMat;
let hmData;                       // normalized heights, HM*HM
let cur = cloneParams(SEASON_PARAMS[0]);
let seasonIndex = 0, seasonFrom = cloneParams(SEASON_PARAMS[0]), seasonTo = SEASON_PARAMS[0], seasonT = 1;
let autoSeason = false, lastAutoSwitch = 0;
let pos = new THREE.Vector3(), vel = new THREE.Vector3();
let yaw = 0, pitch = -0.12;
let started = false, paused = false, finished = false, dragLook = false;
let timerStart = null, finalMs = 0;
const keys = new Set();
const UP = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------------------------ touch & gamepad
const isTouchDevice = () => matchMedia('(pointer: coarse)').matches || innerWidth <= 700;
const gamepadState = { connected: false, moveX: 0, moveY: 0, lookX: 0, lookY: 0, lift: 0, run: false };
let gamepadButtons = [];
const touchState = { moveX: 0, moveY: 0, liftUp: false, liftDown: false, run: false };
let joystickPointer = null, lookPointer = null, lastLook = null;

// terrain vertex caches
let vH, vSlope, vVar, vCount;

// ------------------------------------------------------------------ heightmap
function heightAt(x, z) {
  const gx = clamp((x + HALF) / W.size * (HM - 1), 0, HM - 1);
  const gz = clamp((z + HALF) / W.size * (HM - 1), 0, HM - 1);
  const x0 = Math.floor(gx), z0 = Math.floor(gz);
  const x1 = Math.min(x0 + 1, HM - 1), z1 = Math.min(z0 + 1, HM - 1);
  const fx = gx - x0, fz = gz - z0;
  const h00 = hmData[z0 * HM + x0], h10 = hmData[z0 * HM + x1];
  const h01 = hmData[z1 * HM + x0], h11 = hmData[z1 * HM + x1];
  return (lerp(h00, h10, fx) * (1 - fz) + lerp(h01, h11, fx) * fz) * W.heightMax;
}
function slopeAt(x, z) {
  const e = 14;
  const dx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
  const dz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
  return Math.hypot(dx, dz);
}
function riverDist(x, z) {
  let best = 1e9;
  const rv = LAYOUT.river;
  for (let i = 0; i < rv.length - 1; i++) {
    const [ax, az] = rv[i], [bx, bz] = rv[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(ax + t * dx - x, az + t * dz - z));
  }
  return best;
}
function insidePlate(x, z, pad) {
  for (const p of [...LAYOUT.cities, ...LAYOUT.towns]) {
    if (Math.hypot(x - p.x, z - p.z) < p.r + pad) return true;
  }
  if (Math.hypot(x - LAYOUT.lake.x, z - LAYOUT.lake.z) < LAYOUT.lake.r + pad) return true;
  return false;
}

// ------------------------------------------------------------------ terrain
function paintTerrain(p) {
  const col = terrainGeo.attributes.color;
  const arr = col.array;
  for (let i = 0; i < vCount; i++) {
    const h = vH[i], sl = vSlope[i], n = vVar[i];
    let r, g, b;
    if (h < WL + 1.2) {
      const t = smoothstep(WL - 12, WL + 1.2, h);
      r = lerp(p.bed.r, p.sand.r, t); g = lerp(p.bed.g, p.sand.g, t); b = lerp(p.bed.b, p.sand.b, t);
    } else {
      r = lerp(p.grass.r, p.grass2.r, n); g = lerp(p.grass.g, p.grass2.g, n); b = lerp(p.grass.b, p.grass2.b, n);
      const rk = smoothstep(0.5, 0.74, sl);
      r = lerp(r, p.rock.r, rk); g = lerp(g, p.rock.g, rk); b = lerp(b, p.rock.b, rk);
      const sn = smoothstep(p.snowline - 22, p.snowline + 26, h) * (1 - smoothstep(0.6, 0.8, sl) * 0.75);
      r = lerp(r, p.snow.r, sn); g = lerp(g, p.snow.g, sn); b = lerp(b, p.snow.b, sn);
    }
    arr[i * 3] = r; arr[i * 3 + 1] = g; arr[i * 3 + 2] = b;
  }
  col.needsUpdate = true;
}

function buildTerrain() {
  terrainGeo = new THREE.PlaneGeometry(W.size, W.size, W.segments, W.segments);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  vCount = posAttr.count;
  vH = new Float32Array(vCount); vSlope = new Float32Array(vCount); vVar = new Float32Array(vCount);
  for (let i = 0; i < vCount; i++) {
    const x = posAttr.getX(i), z = posAttr.getZ(i);
    const h = heightAt(x, z);
    vH[i] = h;
    posAttr.setY(i, h);
    vVar[i] = (Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
    vVar[i] = Math.abs(vVar[i]);
  }
  terrainGeo.computeVertexNormals();
  const nrm = terrainGeo.attributes.normal;
  for (let i = 0; i < vCount; i++) vSlope[i] = 1 - nrm.getY(i);
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(vCount * 3), 3));
  paintTerrain(cur);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  terrain = new THREE.Mesh(terrainGeo, mat);
  terrain.receiveShadow = true;
  scene.add(terrain);
}

// ------------------------------------------------------------------ sky & water
function buildSkyWater() {
  skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: cur.top.clone() }, uHorizon: { value: cur.fog.clone() },
                uSunDir: { value: new THREE.Vector3(-0.55, 0.55, -0.42).normalize() },
                uSunColor: { value: cur.sun.clone() } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec3 vDir; uniform vec3 uTop, uHorizon, uSunDir, uSunColor;
      void main(){
        vec3 d = normalize(vDir);
        vec3 col = mix(uHorizon, uTop, smoothstep(-0.02, 0.42, d.y));
        float s = max(dot(d, uSunDir), 0.0);
        col += uSunColor * (pow(s, 600.0) * 1.4 + pow(s, 10.0) * 0.18);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(4800, 24, 12), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  sky.name = 'sky';
  scene.add(sky);

  waterMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3() },
                uWater: { value: cur.water.clone() }, uSky: { value: cur.sky.clone() } },
    vertexShader: `varying vec3 vWorld; void main(){ vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec3 vWorld; uniform float uTime; uniform vec3 uSunDir, uWater, uSky;
      float wave(vec2 p){ return sin(p.x * 0.021 + uTime * 1.15) * 0.5 + sin(p.y * 0.027 - uTime * 0.85) * 0.5 + sin((p.x + p.y) * 0.013 + uTime * 0.55) * 0.4; }
      void main(){
        vec2 p = vWorld.xz; float e = 2.5;
        float h0 = wave(p), hx = wave(p + vec2(e, 0.0)), hz = wave(p + vec2(0.0, e));
        vec3 n = normalize(vec3(-(hx - h0) / e * 9.0, 1.0, -(hz - h0) / e * 9.0));
        vec3 v = normalize(cameraPosition - vWorld);
        vec3 sd = normalize(uSunDir);
        float diff = max(dot(n, sd), 0.0) * 0.4 + 0.6;
        vec3 col = uWater * diff;
        col += vec3(1.0, 0.98, 0.9) * pow(max(dot(reflect(-sd, n), v), 0.0), 90.0) * 0.85;
        col += uSky * pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.55;
        gl_FragColor = vec4(col, 0.86);
      }`,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(6600, 6600, 1, 1).rotateX(-Math.PI / 2), waterMat);
  water.position.y = WL;
  water.renderOrder = 1;
  scene.add(water);

  // winter snowfall
  const N = 1800;
  const sp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    sp[i * 3] = (Math.random() - 0.5) * 500;
    sp[i * 3 + 1] = Math.random() * 340 - 170;
    sp[i * 3 + 2] = (Math.random() - 0.5) * 500;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  snowMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.2, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true });
  snowPts = new THREE.Points(sg, snowMat);
  snowPts.frustumCulled = false;
  snowPts.visible = false;
  scene.add(snowPts);
}

// ------------------------------------------------------------------ props placement
// meshDefs[name] = [{geometry, material}, ...] — one entry per glTF primitive (multi-material props are Groups)
const meshDefs = {};
const placements = {};
function addP(name, x, y, z, ry, s) { (placements[name] ||= []).push({ x, y, z, ry, s }); }

function placeWorld() {
  const rand = mulberry32(987654321);
  // trees
  let trees = 0;
  for (let i = 0; i < 9500 && trees < 2700; i++) {
    const x = (rand() * 2 - 1) * 2900, z = (rand() * 2 - 1) * 2900;
    const h = heightAt(x, z);
    if (h < WL + 2.5 || h > 268 || slopeAt(x, z) > 0.52) continue;
    if (insidePlate(x, z, 40) || riverDist(x, z) < 34) continue;
    const pine = h > 140 ? rand() < 0.8 : rand() < 0.3;
    const name = pine ? (rand() < 0.5 ? 'nature_Pine_01' : 'nature_Pine_02')
                      : (rand() < 0.5 ? 'nature_Broad_01' : 'nature_Broad_02');
    addP(name, x, h - 0.3, z, rand() * Math.PI * 2, 0.75 + rand() * 0.75);
    trees++;
  }
  // rocks on steep or high ground
  let rocks = 0;
  for (let i = 0; i < 3200 && rocks < 420; i++) {
    const x = (rand() * 2 - 1) * 2900, z = (rand() * 2 - 1) * 2900;
    const h = heightAt(x, z);
    if (h < WL + 1) continue;
    if (slopeAt(x, z) < 0.42 && h < 190) continue;
    if (insidePlate(x, z, 20)) continue;
    addP('nature_Rock_0' + (1 + Math.floor(rand() * 3)), x, h - 0.4, z, rand() * 6.28, 0.7 + rand() * 1.3);
    rocks++;
  }
  // bushes
  let bushes = 0;
  for (let i = 0; i < 2600 && bushes < 620; i++) {
    const x = (rand() * 2 - 1) * 2900, z = (rand() * 2 - 1) * 2900;
    const h = heightAt(x, z);
    if (h < WL + 3 || h > 235 || slopeAt(x, z) > 0.45) continue;
    if (insidePlate(x, z, 25)) continue;
    addP('nature_Bush', x, h - 0.2, z, rand() * 6.28, 0.7 + rand() * 0.8);
    bushes++;
  }
  // city towers: tallest near the center
  const CENTER_FIRST = ['04', '01', '08', '02', '06', '03', '09', '05', '07', '10'];
  for (const c of LAYOUT.cities) {
    for (let gx = -c.r; gx <= c.r; gx += 88) {
      for (let gz = -c.r; gz <= c.r; gz += 88) {
        const jx = gx + (rand() - 0.5) * 26, jz = gz + (rand() - 0.5) * 26;
        const d = Math.hypot(jx, jz);
        if (d > c.r * 0.84 || slopeAt(c.x + jx, c.z + jz) > 0.1) continue;
        const idx = Math.min(9, Math.floor(Math.pow(d / c.r, 1.3) * 10));
        addP('city_Tower_' + CENTER_FIRST[idx], c.x + jx, c.h - 0.4, c.z + jz,
             (rand() < 0.5 ? 0 : Math.PI / 2) + (rand() - 0.5) * 0.08, 1);
      }
    }
  }
  // towns
  for (const t of LAYOUT.towns) {
    const placed = [];
    let n = 0;
    for (let i = 0; i < 420 && n < 34; i++) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * t.r * 0.8;
      const jx = Math.cos(a) * r, jz = Math.sin(a) * r;
      if (placed.some((p) => (p[0] - jx) ** 2 + (p[1] - jz) ** 2 < 440)) continue;
      if (slopeAt(t.x + jx, t.z + jz) > 0.15) continue;
      placed.push([jx, jz]);
      addP('town_House_0' + (1 + Math.floor(rand() * 6)), t.x + jx, t.h - 0.3, t.z + jz,
           rand() * Math.PI * 2, 0.9 + rand() * 0.35);
      n++;
    }
    addP('town_Church', t.x + t.r * 0.25, t.h - 0.3, t.z - t.r * 0.2, rand() * 0.6, 1);
    addP('town_Barn', t.x - t.r * 0.45, t.h - 0.3, t.z + t.r * 0.35, rand() * Math.PI, 1);
    addP('town_WaterTower', t.x + t.r * 0.5, t.h - 0.3, t.z + t.r * 0.4, 0, 1);
    addP('town_Shop', t.x - t.r * 0.15, t.h - 0.3, t.z + t.r * 0.5, rand() * 0.8, 1);
    for (let k = 0; k < 5; k++) {
      addP('town_Hay', t.x + (rand() - 0.5) * t.r * 1.2, t.h - 0.2, t.z + (rand() - 0.5) * t.r * 1.2, rand() * 3, 0.8 + rand() * 0.5);
    }
  }
  // bridges across the river at two bends
  const rv = LAYOUT.river;
  for (const i of [2, 4]) {
    const [ax, az] = rv[i - 1], [bx, bz] = rv[i + 1];
    let fx = bx - ax, fz = bz - az;
    const fl = Math.hypot(fx, fz); fx /= fl; fz /= fl;
    addP('props_Bridge', rv[i][0], WL - 1.6, rv[i][1], Math.atan2(-fx, -fz), 1);
  }
  // instantiate
  const dummy = new THREE.Object3D();
  let instances = 0;
  for (const [name, list] of Object.entries(placements)) {
    const parts = meshDefs[name];
    if (!parts) { console.warn('missing mesh', name); continue; }
    for (const part of parts) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, list.length);
      list.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.ry, 0);
        dummy.scale.setScalar(p.s);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = false; // instances span the whole world; geometry bounds would cull wrongly
      scene.add(im);
    }
    instances += list.length;
  }
  return { trees, rocks, bushes, instances };
}

// ------------------------------------------------------------------ rings
const rings = [];
let ringIndex = 0;
let ringMatActive, ringMatDim;
function buildRings() {
  const [city] = LAYOUT.cities;
  const [t1] = LAYOUT.towns;
  const rv = LAYOUT.river, pk = LAYOUT.peaks, lk = LAYOUT.lake;
  const ground = (x, z, off) => heightAt(x, z) + off;
  const overW = (x, z, off) => Math.max(heightAt(x, z), WL) + off;
  const pts = [
    { x: city.x, z: city.z, y: city.h + 125 },
    { x: lerp(city.x, t1.x, 0.55), z: lerp(city.z, t1.z, 0.55), y: ground(lerp(city.x, t1.x, 0.55), lerp(city.z, t1.z, 0.55), 95) },
    { x: t1.x, z: t1.z, y: t1.h + 78 },
    { x: rv[2][0], z: rv[2][1], y: overW(rv[2][0], rv[2][1], 52) },
    { x: rv[3][0], z: rv[3][1], y: overW(rv[3][0], rv[3][1], 44) },
    { x: rv[4][0], z: rv[4][1], y: overW(rv[4][0], rv[4][1], 46) },
    { x: (pk[0][0] + pk[1][0]) / 2, z: (pk[0][1] + pk[1][1]) / 2, y: ground((pk[0][0] + pk[1][0]) / 2, (pk[0][1] + pk[1][1]) / 2, 85) },
    { x: pk[0][0], z: pk[0][1], y: ground(pk[0][0], pk[0][1], 62) },
    { x: lerp(pk[0][0], lk.x, 0.45), z: lerp(pk[0][1], lk.z, 0.45), y: ground(lerp(pk[0][0], lk.x, 0.45), lerp(pk[0][1], lk.z, 0.45), 130) },
    { x: lk.x, z: lk.z, y: WL + 50 },
    { x: -450, z: 350, y: ground(-450, 350, 80) },
    { x: city.x, z: city.z + 380, y: city.h + 150 },
  ];
  const geo = new THREE.TorusGeometry(9, 0.7, 12, 48);
  ringMatActive = new THREE.MeshStandardMaterial({ color: 0x8a6a20, emissive: 0xffb63c, emissiveIntensity: 1.5, metalness: 0.6, roughness: 0.3 });
  ringMatDim = new THREE.MeshStandardMaterial({ color: 0x5a4a28, emissive: 0xffb63c, emissiveIntensity: 0.35, metalness: 0.6, roughness: 0.4 });
  pts.forEach((p, i) => {
    const m = new THREE.Mesh(geo, ringMatActive);
    m.position.set(p.x, p.y, p.z);
    const nxt = pts[Math.min(i + 1, pts.length - 1)];
    const prv = pts[Math.max(i - 1, 0)];
    m.lookAt(nxt.x + (nxt.x - prv.x), nxt.y + (nxt.y - prv.y), nxt.z + (nxt.z - prv.z));
    m.visible = i === 0;
    scene.add(m);
    rings.push(m);
  });
}
function collectRing() {
  if (ringIndex >= rings.length) return;
  rings[ringIndex].visible = false;
  rings[ringIndex].material = ringMatDim;
  ringIndex++;
  blip();
  $('rings').textContent = `光环 ${ringIndex}/${rings.length}`;
  if (ringIndex < rings.length) rings[ringIndex].visible = true;
  if (ringIndex === rings.length) finishRun();
}
function finishRun() {
  finished = true;
  finalMs = performance.now() - timerStart;
  resetTouchInputs();
  const best = Number(localStorage.getItem('skyflight_best_ms') || 0);
  const isBest = !best || finalMs < best;
  if (isBest) localStorage.setItem('skyflight_best_ms', String(Math.round(finalMs)));
  $('doneTime').textContent = fmtMs(finalMs);
  $('doneBest').textContent = fmtMs(isBest ? finalMs : best) + (isBest ? '（新纪录！）' : '');
  $('done').hidden = false;
}
function resetRun() {
  ringIndex = 0;
  rings.forEach((r, i) => { r.visible = i === 0; r.material = ringMatActive; });
  finished = false; timerStart = null; finalMs = 0;
  const c = LAYOUT.cities[0];
  pos.set(c.x, c.h + 230, c.z + 430); vel.set(0, 0, 0); yaw = 0; pitch = -0.12;
  $('rings').textContent = `光环 0/${rings.length}`;
  $('timer').textContent = '00:00.0';
  $('done').hidden = true;
  resetTouchInputs();
}

// ------------------------------------------------------------------ HUD & audio
function fmtMs(ms) {
  const m = Math.floor(ms / 60000), s = Math.floor(ms % 60000 / 1000), d = Math.floor(ms % 1000 / 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`;
}
function buildCompass() {
  const strip = $('compassStrip');
  const names = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
  for (let h = 0; h < 720; h += 15) {
    const major = h % 45 === 0;
    const t = document.createElement('div');
    t.className = 'tick' + (major ? ' major' : '');
    t.style.left = h * 2 + 'px';
    strip.appendChild(t);
    if (major) {
      const l = document.createElement('div');
      l.className = 'tick-label';
      l.style.left = h * 2 + 'px';
      l.textContent = names[(h / 45) % 8];
      strip.appendChild(l);
    }
  }
}
function updateCompass() {
  const heading = ((-yaw * 180 / Math.PI) % 360 + 360) % 360;
  const half = $('compass').clientWidth / 2;
  $('compassStrip').style.transform = `translateX(${half - (heading + 360) * 2}px)`;
}
let actx = null, windGain = null, windFilter = null;
function initAudio() {
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    const len = actx.sampleRate * 2;
    const buf = actx.createBuffer(1, len, actx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    const src = actx.createBufferSource(); src.buffer = buf; src.loop = true;
    windFilter = actx.createBiquadFilter(); windFilter.type = 'lowpass'; windFilter.frequency.value = 300;
    windGain = actx.createGain(); windGain.gain.value = 0;
    src.connect(windFilter); windFilter.connect(windGain); windGain.connect(actx.destination);
    src.start();
  } catch { actx = null; }
}
function blip() {
  if (!actx) return;
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(660, actx.currentTime);
  o.frequency.exponentialRampToValueAtTime(1180, actx.currentTime + 0.12);
  g.gain.setValueAtTime(0.22, actx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.25);
  o.connect(g); g.connect(actx.destination);
  o.start(); o.stop(actx.currentTime + 0.3);
}

// ------------------------------------------------------------------ seasons
function setSeason(i) {
  if (i === seasonIndex && seasonT >= 1) return;
  seasonIndex = i;
  seasonFrom = cloneParams(cur);
  seasonTo = SEASON_PARAMS[i];
  seasonT = 0;
  lastAutoSwitch = performance.now();
  $('seasonName').textContent = SEASONS[i].name;
}
function cycleSeason(dir) { setSeason((seasonIndex + dir + 4) % 4); }
function applySeason(p) {
  scene.fog.color.copy(p.fog);
  scene.fog.far = p.fogFar;
  skyMat.uniforms.uTop.value.copy(p.top);
  skyMat.uniforms.uHorizon.value.copy(p.fog);
  skyMat.uniforms.uSunColor.value.copy(p.sun);
  const sd = skyMat.uniforms.uSunDir.value.set(-0.55, p.sunElev, -0.42).normalize();
  sun.color.copy(p.sun);
  sun.intensity = p.sunI;
  sun.position.copy(pos).addScaledVector(sd, 1000);
  sun.target.position.copy(pos);
  hemi.color.copy(p.hemiSky);
  hemi.groundColor.copy(p.hemiGnd);
  hemi.intensity = p.hemiI;
  waterMat.uniforms.uWater.value.copy(p.water);
  waterMat.uniforms.uSky.value.copy(p.sky);
  waterMat.uniforms.uSunDir.value.copy(sd);
  if (pineMat) pineMat.color.copy(p.pine);
  if (broadMat) broadMat.color.copy(p.broad);
  snowMat.opacity = 0.85 * p.snowfall;
  snowPts.visible = p.snowfall > 0.03;
}
let pineMat = null, broadMat = null;

// ------------------------------------------------------------------ controls
function lockPointer() {
  const p = renderer.domElement.requestPointerLock?.();
  p?.catch?.(() => { dragLook = true; });
}
function beginFlight() {
  $('overlay').hidden = true;
  started = true;
  initAudio();
  actx?.resume?.();
  document.body.classList.add('walking');
  if (!isTouchDevice()) lockPointer();
}
function pauseFlight() {
  if (!started || finished) return;
  paused = true;
  $('pause').hidden = false;
  resetTouchInputs();
}
function resumeFlight() {
  paused = false;
  $('pause').hidden = true;
  if (!isTouchDevice() && !dragLook) lockPointer();
}
function resetTouchInputs() {
  touchState.moveX = touchState.moveY = 0;
  touchState.liftUp = touchState.liftDown = false;
  touchState.run = false;
  joystickPointer = null;
  $('joystick-knob').style.transform = 'translate(0, 0)';
  for (const b of document.querySelectorAll('#mobile-actions button')) b.classList.remove('active');
}
function readGamepad(delta) {
  const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
  const pad = Array.from(pads || []).find((item) => item?.connected);
  if (!pad) {
    gamepadState.connected = false;
    gamepadState.moveX = gamepadState.moveY = gamepadState.lookX = gamepadState.lookY = 0;
    gamepadState.lift = 0;
    gamepadState.run = false;
    gamepadButtons = [];
    return;
  }
  gamepadState.connected = true;
  const axis = (i) => (Number.isFinite(pad.axes?.[i]) ? pad.axes[i] : 0);
  const deadzone = (v) => (Math.abs(v) < 0.15 ? 0 : v);
  const pressed = (i) => Boolean(pad.buttons?.[i]?.pressed || pad.buttons?.[i]?.value > 0.5);
  const justPressed = (i) => pressed(i) && !gamepadButtons[i];
  gamepadState.moveX = deadzone(axis(0)) || Number(pressed(15)) - Number(pressed(14));
  gamepadState.moveY = deadzone(axis(1));
  gamepadState.lookX = deadzone(axis(2));
  gamepadState.lookY = deadzone(axis(3));
  gamepadState.lift = Number(pressed(12)) - Number(pressed(13));
  gamepadState.run = pressed(7);
  if (justPressed(5)) cycleSeason(1);
  if (justPressed(4)) cycleSeason(-1);
  if (justPressed(0)) { if (!started) beginFlight(); else if (paused) resumeFlight(); }
  else if (justPressed(9) || justPressed(1)) { if (!started) beginFlight(); else if (paused) resumeFlight(); else pauseFlight(); }
  if (started && !paused) {
    yaw -= gamepadState.lookX * delta * 2.2;
    pitch = clamp(pitch - gamepadState.lookY * delta * 1.8, -1.45, 1.45);
  }
  gamepadButtons = Array.from(pad.buttons || [], (b) => Boolean(b.pressed || b.value > 0.5));
}
function bindControls() {
  const cv = renderer.domElement;
  cv.addEventListener('click', () => {
    if (!started) return;
    if (paused) { resumeFlight(); return; }
    if (!isTouchDevice() && !dragLook) lockPointer();
  });
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === cv;
    if (!locked && started && !finished && !dragLook) pauseFlight();
    if (locked) { paused = false; $('pause').hidden = true; }
  });
  document.addEventListener('pointerlockerror', () => { dragLook = true; });
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === cv) {
      yaw -= e.movementX * 0.0021;
      pitch = clamp(pitch - e.movementY * 0.0021, -1.45, 1.45);
    }
  });
  // drag / touch look via pointer events (covers mouse-drag fallback and touch screens)
  cv.addEventListener('pointerdown', (e) => {
    if (!started || paused || document.pointerLockElement === cv) return;
    if (e.pointerType === 'mouse' && !dragLook) return;
    lookPointer = e.pointerId;
    lastLook = { x: e.clientX, y: e.clientY };
    try { cv.setPointerCapture?.(e.pointerId); } catch { /* synthetic pointer ids cannot be captured */ }
  });
  cv.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookPointer || !lastLook) return;
    const k = e.pointerType === 'mouse' ? 0.004 : 0.006;
    yaw -= (e.clientX - lastLook.x) * k;
    pitch = clamp(pitch - (e.clientY - lastLook.y) * k, -1.45, 1.45);
    lastLook = { x: e.clientX, y: e.clientY };
  });
  const endLook = (e) => { if (e.pointerId === lookPointer) { lookPointer = null; lastLook = null; } };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(type, endLook);
  addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'Digit1') setSeason(0);
    if (e.code === 'Digit2') setSeason(1);
    if (e.code === 'Digit3') setSeason(2);
    if (e.code === 'Digit4') setSeason(3);
    if (e.code === 'KeyT') { autoSeason = !autoSeason; lastAutoSwitch = performance.now(); }
    if (e.code === 'KeyH') $('help').hidden = !$('help').hidden;
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  $('startBtn').addEventListener('click', beginFlight);
  $('pause').addEventListener('click', resumeFlight);
  $('againBtn').addEventListener('click', resetRun);
  // mobile virtual joystick and action buttons
  const joystick = $('joystick');
  const updateJoystick = (event) => {
    const rect = joystick.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const distance = Math.hypot(dx, dy);
    const max = rect.width * 0.3;
    const magnitude = Math.min(distance / max, 1);
    touchState.moveX = distance ? (dx / distance) * magnitude : 0;
    touchState.moveY = distance ? (dy / distance) * magnitude : 0;
    const scale = distance > max ? max / distance : 1;
    $('joystick-knob').style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
  };
  joystick.addEventListener('pointerdown', (e) => {
    if (!started || paused || joystickPointer !== null) return;
    e.preventDefault();
    joystickPointer = e.pointerId;
    try { joystick.setPointerCapture?.(e.pointerId); } catch { /* synthetic pointer ids cannot be captured */ }
    updateJoystick(e);
  });
  joystick.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joystickPointer) return;
    e.preventDefault();
    updateJoystick(e);
  });
  const endJoystick = (e) => {
    if (e.pointerId !== joystickPointer) return;
    touchState.moveX = touchState.moveY = 0;
    joystickPointer = null;
    $('joystick-knob').style.transform = 'translate(0, 0)';
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) joystick.addEventListener(type, endJoystick);
  const bindHold = (id, prop) => {
    const el = $(id);
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      touchState[prop] = true;
      el.classList.add('active');
      try { el.setPointerCapture?.(e.pointerId); } catch { /* synthetic pointer ids cannot be captured */ }
    });
    const off = () => { touchState[prop] = false; el.classList.remove('active'); };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, off);
  };
  bindHold('btn-up', 'liftUp');
  bindHold('btn-down', 'liftDown');
  $('btn-run').addEventListener('click', () => {
    touchState.run = !touchState.run;
    $('btn-run').classList.toggle('active', touchState.run);
  });
  $('btn-season').addEventListener('click', () => cycleSeason(1));
  $('mobile-exit').addEventListener('click', pauseFlight);
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
}

// ------------------------------------------------------------------ loop
const clock = new THREE.Clock();
let hudTimer = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  readGamepad(dt);

  // season transition
  if (seasonT < 1) {
    seasonT = Math.min(1, seasonT + dt / 2.5);
    const e = smoothstep(0, 1, seasonT);
    lerpParams(seasonFrom, seasonTo, e, cur);
    paintTerrain(cur);
  }
  if (autoSeason && performance.now() - lastAutoSwitch > 45000) setSeason((seasonIndex + 1) % 4);
  applySeason(cur);

  // flight
  if (started && !paused && !finished) {
    camera.rotation.order = 'YXZ';
    camera.rotation.set(pitch, yaw, 0);
    const f = new THREE.Vector3();
    camera.getWorldDirection(f);
    const r = new THREE.Vector3().crossVectors(f, UP).normalize();
    const fwd = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0)
      - gamepadState.moveY - touchState.moveY;
    const strafe = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0)
      + gamepadState.moveX + touchState.moveX;
    const lift = (keys.has('Space') ? 1 : 0) - (keys.has('KeyC') || keys.has('ControlLeft') ? 1 : 0)
      + gamepadState.lift + (touchState.liftUp ? 1 : 0) - (touchState.liftDown ? 1 : 0);
    const boost = keys.has('ShiftLeft') || keys.has('ShiftRight') || gamepadState.run || touchState.run;
    const acc = new THREE.Vector3().addScaledVector(f, fwd).addScaledVector(r, strafe);
    acc.y += lift;
    if (acc.lengthSq() > 0) {
      acc.normalize().multiplyScalar(boost ? 150 : 62);
      if (timerStart === null) timerStart = performance.now();
    }
    vel.addScaledVector(acc, dt);
    vel.multiplyScalar(Math.exp(-1.15 * dt));
    const maxS = boost ? 265 : 125;
    if (vel.length() > maxS) vel.setLength(maxS);
    pos.addScaledVector(vel, dt);
    const gh = heightAt(pos.x, pos.z) + 2.4;
    if (pos.y < gh) { pos.y = gh; if (vel.y < 0) vel.y = 0; }
    if (pos.y > CEIL) { pos.y = CEIL; vel.y = Math.min(vel.y, 0); }
    const B = 2930;
    if (Math.abs(pos.x) > B) { pos.x = Math.sign(pos.x) * B; vel.x *= -0.25; }
    if (Math.abs(pos.z) > B) { pos.z = Math.sign(pos.z) * B; vel.z *= -0.25; }
    // ring collection
    if (ringIndex < rings.length && pos.distanceTo(rings[ringIndex].position) < 10.5) collectRing();
    // active ring pulse
    if (ringIndex < rings.length) {
      const s = 1 + 0.05 * Math.sin(t * 4);
      rings[ringIndex].scale.setScalar(s);
    }
  }
  camera.position.copy(pos);

  // sky follows camera
  scene.getObjectByName('sky')?.position.copy(pos);

  // wind audio
  if (windGain) {
    const sp = vel.length();
    windGain.gain.value = started && !paused && !finished ? Math.min(0.16, 0.012 + sp * 0.00075) : 0;
    windFilter.frequency.value = 260 + sp * 3.2;
  }

  // snowfall around camera
  if (snowPts.visible) {
    const p = snowPts.geometry.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      p[i + 1] -= (14 + (i % 7) * 3) * dt;
      p[i] += Math.sin(t * 0.8 + i) * dt * 3;
      if (p[i + 1] < pos.y - 170) p[i + 1] += 340;
      if (p[i + 1] > pos.y + 170) p[i + 1] -= 340;
      if (p[i] - pos.x > 250) p[i] -= 500; else if (p[i] - pos.x < -250) p[i] += 500;
      if (p[i + 2] - pos.z > 250) p[i + 2] -= 500; else if (p[i + 2] - pos.z < -250) p[i + 2] += 500;
    }
    snowPts.geometry.attributes.position.needsUpdate = true;
  }

  waterMat.uniforms.uTime.value = t;

  // HUD
  hudTimer += dt;
  if (hudTimer > 0.12) {
    hudTimer = 0;
    $('speed').textContent = Math.round(vel.length());
    $('alt').textContent = Math.round(pos.y - heightAt(pos.x, pos.z));
    updateCompass();
    if (timerStart !== null) $('timer').textContent = fmtMs(finished ? finalMs : performance.now() - timerStart);
  }

  renderer.render(scene, camera);
}

// ------------------------------------------------------------------ init
async function init() {
  LAYOUT = await (await fetch(ASSET_URL('layout.json'))).json();
  W = LAYOUT.world;
  WL = W.waterLevel;              // water level, meters
  HALF = W.size / 2;
  CEIL = W.ceiling;
  HM = W.heightmapSize;
  renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(cur.fog.getHex(), 320, cur.fogFar);
  camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.5, 6200);
  camera.rotation.order = 'YXZ';

  sun = new THREE.DirectionalLight(0xffffff, 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -520; sun.shadow.camera.right = 520;
  sun.shadow.camera.top = 520; sun.shadow.camera.bottom = -520;
  sun.shadow.camera.near = 50; sun.shadow.camera.far = 2200;
  sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target);
  hemi = new THREE.HemisphereLight(0xbcd8ee, 0x66785a, 0.85);
  scene.add(hemi);

  // heightmap
  const img = new Image();
  img.src = ASSET_URL('textures/heightmap.png');
  await img.decode();
  const cv = document.createElement('canvas');
  cv.width = cv.height = HM;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, HM, HM).data;
  hmData = new Float32Array(HM * HM);
  for (let i = 0; i < HM * HM; i++) hmData[i] = ((d[i * 4] << 8) | d[i * 4 + 1]) / 65535;

  buildTerrain();
  buildSkyWater();

  // asset kits
  const loader = new GLTFLoader();
  const kits = await Promise.all(['city', 'town', 'nature', 'props'].map((k) => loader.loadAsync(ASSET_URL(`models/${k}.glb`))));
  for (const g of kits) {
    g.scene.traverse((o) => {
      if (o.parent && o.parent.isGroup && o.parent !== g.scene) return; // primitive inside a prop group
      if (o.isGroup) {
        const parts = o.children.filter((c) => c.isMesh).map((c) => ({ geometry: c.geometry, material: c.material }));
        if (parts.length) meshDefs[o.name] = parts;
      } else if (o.isMesh) {
        meshDefs[o.name] = [{ geometry: o.geometry, material: o.material }];
      }
    });
  }
  window.__kitDump = kits.map((g) => { const n = []; g.scene.traverse((o) => n.push(o.type + ':' + o.name)); return n; });
  // foliage materials are found by name (shared across all tree instances)
  kits[2].scene.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (m.name === 'foliage_pine') pineMat = m;
      if (m.name === 'foliage_broad') broadMat = m;
    }
  });

  const stats = placeWorld();
  buildRings();
  buildCompass();
  bindControls();

  const c = LAYOUT.cities[0];
  pos.set(c.x, c.h + 230, c.z + 430);
  camera.position.copy(pos);

  const best = Number(localStorage.getItem('skyflight_best_ms') || 0);
  if (best) $('overlayBest').textContent = `最佳纪录 ${fmtMs(best)}`;
  $('overlayStats').textContent = `世界 ${W.size / 1000} km · 树木 ${stats.trees} · 实例 ${stats.instances}`;

  renderer.render(scene, camera);
  window.__flightReady = true;
  $('loading').hidden = true;
  frame();
}

window.__skyflight = {
  getState: () => ({
    pos: pos.toArray(), season: seasonIndex, seasonName: SEASONS[seasonIndex].name, rings: ringIndex, totalRings: rings.length,
    speed: vel.length(), altitude: pos.y - heightAt(pos.x, pos.z),
    started, paused, finished, dragLook,
    elapsedMs: timerStart === null ? 0 : (finished ? finalMs : performance.now() - timerStart),
    drawCalls: renderer ? renderer.info.render.calls : 0,
    triangles: renderer ? renderer.info.render.triangles : 0,
  }),
  setSeason, teleport: (x, y, z) => { pos.set(x, y, z); vel.set(0, 0, 0); },
  look: (y, p) => { yaw = y; pitch = p; },
  gamepad: gamepadState, touch: touchState,
  get camera() { return camera; }, get scene() { return scene; }, get renderer() { return renderer; },
};

if (location.protocol === 'file:') {
  $('loadingText').textContent = '需通过本地服务器打开：python -m http.server 8080（或 node server.js）';
}
init().catch((err) => {
  console.error(err);
  $('loadingText').textContent = '加载失败：' + (err?.message || err);
});
