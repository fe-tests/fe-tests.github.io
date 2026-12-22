/* 3D 四驱越野拉力（offroad-rally-3d）· js/scenes.js —— 三场景装配
 * 地形网格、赛道条带、检查点门架、道具（InstancedMesh）、天空穹顶、太阳/半球光。
 * UV 约定（全站统一）：所有贴图 repeat = (R, R)，R = TERRAIN.size / TILE_M；
 * 几何 UV 一律「米 / TILE_M」，于是同一张贴图在地形与条带上密度一致、单变换即可。
 * 高度场全部来自 track.heightAt / surfaceAt（与物理同源）。 */

import { TERRAIN } from './config.js';
import { mulberry32 } from './track.js';

const HALF = TERRAIN.size / 2;
const TILE_M = 14;                       // 每张贴图平铺 14 m
const R = TERRAIN.size / TILE_M;

/* 非索引几何合并（ Cone/Icosahedron 拼树用；r128 无 BufferGeometryUtils 入库） */
function mergeGeos(THREE, geos) {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let total = 0;
  for (const p of parts) total += p.attributes.position.count;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
  let o = 0;
  for (const p of parts) {
    const n = p.attributes.position.count;
    pos.set(p.attributes.position.array, o * 3);
    nor.set(p.attributes.normal.array, o * 3);
    if (p.attributes.uv) uv.set(p.attributes.uv.array, o * 2);
    o += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

/* 赛道带：沿样条的三角带（左/右缘各一行顶点）；lat = 整条带沿法线的横向偏移（城市人行道用）；
 * tileW = 贴图平铺周期（米）。采样 uv = uv_geom × repeat(R)，故几何 uv = 米 / (tileW × R)，
 * 否则会被 repeat 再乘一次 R → 平铺周期缩成 0.4 m 的「编织垫」糊面。 */
function ribbonGeo(THREE, track, halfW, yOff, lat = 0, tileW = 8) {
  const K = tileW * (TERRAIN.size / TILE_M);   // tileW × R：几何 uv 的除数
  const pts = track.pts, M = pts.length, rows = M + 1;
  const pArr = new Float32Array(rows * 2 * 3), uvArr = new Float32Array(rows * 2 * 2), idx = [];
  let s = 0;
  for (let i = 0; i < rows; i++) {
    const j = i % M, p = pts[j];
    if (i > 0) {
      const q = pts[(i - 1) % M];
      s += Math.hypot(p.x - q.x, p.z - q.z);
    }
    const nx = p.tz, nz = -p.tx;
    for (let side = 0; side < 2; side++) {
      const off = (side ? halfW : -halfW) + lat;
      const x = p.x + nx * off, z = p.z + nz * off;
      const k = i * 2 + side;
      pArr[k * 3] = x;
      pArr[k * 3 + 1] = track.heightAt(x, z) + yOff;
      pArr[k * 3 + 2] = z;
      uvArr[k * 2] = off / K + 0.5;
      uvArr[k * 2 + 1] = s / K;
    }
    if (i < rows - 1) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);   // 绕序保证法线朝上
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* 散点：地形范围内、离赛道 ≥ minD、半径 ≤ maxR 的随机落点（高度取自同源 heightAt） */
function scatter(rng, track, count, minD, maxR) {
  const out = [];
  let guard = count * 40;
  while (out.length < count && guard-- > 0) {
    const x = (rng() * 2 - 1) * (HALF - 16), z = (rng() * 2 - 1) * (HALF - 16);
    if (track.distToTrack(x, z) < minD) continue;
    if (maxR && Math.hypot(x, z) > maxR) continue;
    out.push({ x, z, y: track.heightAt(x, z), r: Math.hypot(x, z) });
  }
  return out;
}

function instanced(THREE, geo, mat, items, rng, place) {
  const m = new THREE.InstancedMesh(geo, mat, items.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3();
  const C = new THREE.Color();
  items.forEach((it, i) => {
    place(it, P, E, S, rng);
    Q.setFromEuler(E);
    M.compose(P, Q, S);
    m.setMatrixAt(i, M);
    if (place.color) { C.setHSL(place.color(it, rng), 0.42, 0.32 + rng() * 0.1); m.setColorAt(i, C); }
  });
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  m.castShadow = true;
  return m;
}

const TERRA = {
  desert: { base: [216, 188, 140], rock: [152, 132, 106] },
  forest: { base: [104, 138, 70], rock: [122, 118, 104] },
  city:   { base: [158, 160, 158], rock: [130, 132, 132] },
};

/**
 * buildScene(THREE, biome, track, kit, quality) → { group, sun, sunDir, setNextGate, dispose }
 * kit 见 textures.js buildKit；quality 见 config.QUALITY。
 */
export function buildScene(THREE, biome, track, kit, quality) {
  const group = new THREE.Group();
  const rng = mulberry32(biome.seed ^ 0x5eed1);
  const geoOwned = [], matOwned = [];
  const keepG = (g) => (geoOwned.push(g), g);
  const keepM = (m) => (matOwned.push(m), m);
  const halfW = biome.track.halfW;
  const propK = quality.propK;

  /* ---- 贴图平铺密度（统一 R） ---- */
  for (const p of [kit.ground, kit.track, kit.rock]) {
    if (!p) continue;
    p.map.repeat.set(R, R);
    if (p.normalMap) p.normalMap.repeat.set(R, R);
    if (p.roughnessMap) p.roughnessMap.repeat.set(R, R);
  }
  if (kit.rock) { kit.rock.map.repeat.set(2, 2); if (kit.rock.normalMap) kit.rock.normalMap.repeat.set(2, 2); if (kit.rock.roughnessMap) kit.rock.roughnessMap.repeat.set(2, 2); }

  const stdMat = (pack, extra = {}) => keepM(new THREE.MeshStandardMaterial({
    map: pack.map,
    normalMap: pack.normalMap || null,
    roughnessMap: pack.roughnessMap || null,
    roughness: pack.roughnessMap ? 1 : 0.94,
    metalness: 0,
    normalScale: new THREE.Vector2(0.9, 0.9),
    ...extra,
  }));

  /* ---- 地形：顶点位移 + 顶点色（高度/坡度 ramp） ---- */
  const tGeo = keepG(new THREE.PlaneGeometry(TERRAIN.size, TERRAIN.size, TERRAIN.segs, TERRAIN.segs));
  tGeo.rotateX(-Math.PI / 2);
  const pos = tGeo.attributes.position;
  const colArr = new Float32Array(pos.count * 3);
  const T = TERRA[biome.id] || TERRA.desert;
  const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = track.heightAt(x, z);
    pos.setY(i, y);
    const hx = (track.heightAt(x + 2, z) - track.heightAt(x - 2, z)) / 4;
    const hz = (track.heightAt(x, z + 2) - track.heightAt(x, z - 2)) / 4;
    const slope = Math.min(1, Math.hypot(hx, hz) / 0.85);
    const n = hash(x * 0.7, z * 0.7) * 0.5 + hash(x * 0.13, z * 0.13) * 0.5;
    const lum = 0.84 + 0.32 * n;
    const rockT = Math.min(1, Math.max(0, (slope - 0.42) / 0.5));
    const r = (T.base[0] * lum) * (1 - rockT) + T.rock[0] * rockT;
    const g = (T.base[1] * lum) * (1 - rockT) + T.rock[1] * rockT;
    const b = (T.base[2] * lum) * (1 - rockT) + T.rock[2] * rockT;
    colArr[i * 3] = r / 255; colArr[i * 3 + 1] = g / 255; colArr[i * 3 + 2] = b / 255;
  }
  tGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  tGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(tGeo, stdMat(kit.ground, { vertexColors: true }));
  terrain.receiveShadow = true;
  group.add(terrain);

  /* ---- 赛道条带 ---- */
  const trackMesh = new THREE.Mesh(keepG(ribbonGeo(THREE, track, halfW, 0.05)), stdMat(kit.track, { side: THREE.DoubleSide }));
  trackMesh.receiveShadow = true;
  group.add(trackMesh);

  /* 城市：人行道条带（铺装与地形同包同密度）+ 路缘抬高 */
  if (biome.id === 'city') {
    for (const side of [-1, 1]) {
      const swGeo = keepG(ribbonGeo(THREE, track, 1.7, 0.09, side * (halfW + 2.9)));
      const sw = new THREE.Mesh(swGeo, stdMat(kit.ground, { side: THREE.DoubleSide }));
      sw.receiveShadow = true;
      group.add(sw);
    }
  }

  /* ---- 检查点门架 + 起点拱门 ---- */
  const gateMat = keepM(new THREE.MeshStandardMaterial({ color: biome.accent, roughness: 0.5, metalness: 0.15, emissive: biome.accent, emissiveIntensity: 0.18 }));
  const gateNextMat = keepM(gateMat.clone());
  gateNextMat.emissiveIntensity = 0.9;
  const postGeo = keepG(new THREE.BoxGeometry(0.35, 4.4, 0.35));
  const bannerGeo = keepG(new THREE.BoxGeometry(1, 0.85, 0.5));
  const startMat = keepM(new THREE.MeshStandardMaterial({ map: kit.checker, roughness: 0.6 }));
  const banners = [];
  track.gates.forEach((g, i) => {
    const gr = new THREE.Group();
    gr.position.set(g.x, track.heightAt(g.x, g.z), g.z);
    gr.rotation.y = Math.atan2(g.tx, g.tz);
    const off = halfW + 1.3;
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, gateMat);
      post.position.set(sx * off, 2.2, 0);
      post.castShadow = true;
      gr.add(post);
    }
    const start = i === 0;
    const ban = new THREE.Mesh(bannerGeo, start ? startMat : gateMat);
    ban.scale.x = off * 2 + 0.35;
    ban.position.y = start ? 4.7 : 4.15;
    ban.castShadow = true;
    gr.add(ban);
    if (!start) banners.push(ban);
    group.add(gr);
  });
  /** 下一门高亮脉动：cp = 下一个门号（门 0 是起点拱门，不参与） */
  const setNextGate = (cp) => {
    for (let j = 0; j < banners.length; j++) banners[j].material = j + 1 === cp ? gateNextMat : gateMat;
  };
  setNextGate(1);

  /* ---- 道具：按场景分派，全部 InstancedMesh ---- */
  const P = biome.props;
  const rockMat = kit.rock ? stdMat(kit.rock) : keepM(new THREE.MeshStandardMaterial({ color: '#9a8f7c', roughness: 1 }));
  const rockGeo = (() => {
    const g = keepG(new THREE.IcosahedronGeometry(1, 1));
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 0.72 + 0.5 * hash(p.getX(i) * 3.1, p.getZ(i) * 2.7 + p.getY(i));
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.82, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    return g;
  })();

  if (P.rocks) {
    const items = scatter(rng, track, Math.round(P.rocks * propK), halfW + 4, 236);
    group.add(instanced(THREE, rockGeo, rockMat, items, rng, (it, Pv, E, S) => {
      Pv.set(it.x, it.y + 0.2, it.z);
      E.set((rng() - 0.5) * 0.3, rng() * 6.28, (rng() - 0.5) * 0.3);
      const s = 1.1 + rng() * 2.4;
      S.set(s, s * (0.7 + rng() * 0.7), s);
    }));
  }

  if (biome.id === 'desert') {
    // 仙人掌：主干 + 横臂两件 InstancedMesh 同矩阵
    const trunkG = keepG(new THREE.CylinderGeometry(0.2, 0.27, 2.3, 7)); trunkG.translate(0, 1.15, 0);
    const armG = keepG(new THREE.CylinderGeometry(0.13, 0.13, 1.6, 6)); armG.rotateZ(Math.PI / 2); armG.translate(0, 1.5, 0);
    const cacMat = keepM(new THREE.MeshStandardMaterial({ color: '#55803c', roughness: 0.85 }));
    const items = scatter(rng, track, Math.round(P.cacti * propK), halfW + 6, 230);
    const mk = (it, Pv, E, S) => { Pv.set(it.x, it.y, it.z); E.set(0, rng() * 6.28, 0); const s = 0.8 + rng() * 0.7; S.set(s, s, s); };
    group.add(instanced(THREE, trunkG, cacMat, items, rng, mk));
    group.add(instanced(THREE, armG, cacMat, items, rng, mk));
    // 枯木丛
    const shrubG = keepG(new THREE.IcosahedronGeometry(0.45, 0)); shrubG.scale(1, 0.6, 1);
    const shrubMat = keepM(new THREE.MeshStandardMaterial({ color: '#8a7a52', roughness: 1 }));
    group.add(instanced(THREE, shrubG, shrubMat, scatter(rng, track, Math.round(P.shrubs * propK), halfW + 5, 232), rng, (it, Pv, E, S) => {
      Pv.set(it.x, it.y + 0.2, it.z); E.set(0, rng() * 6.28, 0); const s = 0.7 + rng() * 0.9; S.set(s, s, s);
    }));
    // 远景 mesa：地形边缘大box剪影
    const mesaMat = keepM(new THREE.MeshStandardMaterial({ color: '#cf9f68', roughness: 1 }));
    const boxG = keepG(new THREE.BoxGeometry(1, 1, 1));
    const mesas = [];
    for (let i = 0; i < Math.round(P.mesas * propK); i++) {
      const a = rng() * 6.28, r = 205 + rng() * 30;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      mesas.push({ x, z, y: track.heightAt(x, z), r });
    }
    const mm = instanced(THREE, boxG, mesaMat, mesas, rng, (it, Pv, E, S) => {
      Pv.set(it.x, it.y + 6, it.z); E.set(0, rng() * 6.28, 0);
      S.set(16 + rng() * 26, 12 + rng() * 20, 12 + rng() * 22);
    });
    mm.castShadow = false;
    group.add(mm);
  }

  if (biome.id === 'forest') {
    const pineTrunkG = keepG(new THREE.CylinderGeometry(0.16, 0.24, 1.5, 6)); pineTrunkG.translate(0, 0.75, 0);
    const pineFoliG = keepG(mergeGeos(THREE, [
      (() => { const g = new THREE.ConeGeometry(1.5, 2.0, 7); g.translate(0, 2.1, 0); return g; })(),
      (() => { const g = new THREE.ConeGeometry(1.1, 1.7, 7); g.translate(0, 3.3, 0); return g; })(),
      (() => { const g = new THREE.ConeGeometry(0.7, 1.4, 7); g.translate(0, 4.3, 0); return g; })(),
    ]));
    const broadTrunkG = keepG(new THREE.CylinderGeometry(0.2, 0.3, 1.8, 6)); broadTrunkG.translate(0, 0.9, 0);
    const broadFoliG = keepG(mergeGeos(THREE, [
      (() => { const g = new THREE.IcosahedronGeometry(1.4, 1); g.translate(0, 2.7, 0); return g; })(),
      (() => { const g = new THREE.IcosahedronGeometry(1.0, 1); g.translate(0.7, 2.2, 0.3); return g; })(),
      (() => { const g = new THREE.IcosahedronGeometry(0.9, 1); g.translate(-0.6, 2.3, -0.4); return g; })(),
    ]));
    const barkMat = keepM(new THREE.MeshStandardMaterial({ color: '#5d4327', roughness: 1 }));
    const pineMat = keepM(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }));
    const broadMat = keepM(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }));
    const place = (sMin, sMax) => (it, Pv, E, S) => {
      Pv.set(it.x, it.y, it.z); E.set(0, rng() * 6.28, 0);
      const s = sMin + rng() * (sMax - sMin); S.set(s, s * (0.9 + rng() * 0.35), s);
    };
    const pineItems = scatter(rng, track, Math.round(P.pines * propK), halfW + 5, 234);
    group.add(instanced(THREE, pineTrunkG, barkMat, pineItems, rng, place(0.8, 1.5)));
    group.add(instanced(THREE, pineFoliG, pineMat, pineItems, rng, Object.assign(place(0.8, 1.5), { color: (it, r) => 0.3 + r() * 0.06 })));
    const broadItems = scatter(rng, track, Math.round(P.broad * propK), halfW + 5, 234);
    group.add(instanced(THREE, broadTrunkG, barkMat, broadItems, rng, place(0.8, 1.4)));
    group.add(instanced(THREE, broadFoliG, broadMat, broadItems, rng, Object.assign(place(0.8, 1.4), { color: (it, r) => 0.24 + r() * 0.07 })));
    // 倒木
    const logG = keepG(new THREE.CylinderGeometry(0.28, 0.34, 3.6, 7)); logG.rotateZ(Math.PI / 2); logG.translate(0, 0.3, 0);
    const logMat = keepM(new THREE.MeshStandardMaterial({ color: '#6b4a2f', roughness: 1 }));
    group.add(instanced(THREE, logG, logMat, scatter(rng, track, Math.round(P.logs * propK), halfW + 6, 228), rng, (it, Pv, E, S) => {
      Pv.set(it.x, it.y, it.z); E.set(0, rng() * 6.28, 0); S.set(1, 1, 1);
    }));
  }

  if (biome.id === 'city') {
    // 楼房：沿赛道两排 + 边缘天际线
    const boxG = keepG(new THREE.BoxGeometry(1, 1, 1));
    const bldMat = keepM(new THREE.MeshStandardMaterial({
      map: kit.windows, emissiveMap: kit.windows, emissive: new THREE.Color('#ffdf9e'),
      emissiveIntensity: 0.22, roughness: 0.8, metalness: 0.1,
    }));
    const items = [];
    for (let i = 0; i < track.pts.length; i += 6) {
      const p = track.pts[i];
      for (const side of [-1, 1]) {
        const off = halfW + 8 + rng() * 16;
        const x = p.x + p.tz * side * off, z = p.z - p.tx * side * off;
        if (Math.hypot(x, z) > HALF - 10) continue;
        items.push({ x, z, yaw: Math.atan2(p.tx, p.tz) + (rng() - 0.5) * 0.2, w: 7 + rng() * 9, d: 7 + rng() * 9, h: 8 + rng() * 26 });
      }
    }
    for (let i = 0; i < 40; i++) {
      const a = rng() * 6.28, r = 206 + rng() * 30;
      items.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, yaw: rng() * 6.28, w: 10 + rng() * 14, d: 10 + rng() * 14, h: 18 + rng() * 30 });
    }
    const bm = instanced(THREE, boxG, bldMat, items, rng, (it, Pv, E, S) => {
      Pv.set(it.x, it.h / 2, it.z); E.set(0, it.yaw, 0); S.set(it.w, it.h, it.d);
    });
    group.add(bm);
    // 路灯：杆 + 发光灯头
    const poleG = keepG(new THREE.CylinderGeometry(0.08, 0.11, 5.2, 6)); poleG.translate(0, 2.6, 0);
    const headG = keepG(new THREE.BoxGeometry(0.62, 0.16, 0.28));
    const poleMat = keepM(new THREE.MeshStandardMaterial({ color: '#3a3f46', roughness: 0.5, metalness: 0.6 }));
    const headMat = keepM(new THREE.MeshStandardMaterial({ color: '#20242a', emissive: new THREE.Color('#fff2cf'), emissiveIntensity: 1.5, roughness: 0.4 }));
    const lamps = [];
    for (let i = 0; i < track.pts.length; i += 11) {
      const p = track.pts[i];
      const side = (i / 11) % 2 ? 1 : -1;
      const off = halfW + 3.2;
      const px = p.x + p.tz * side * off, pz = p.z - p.tx * side * off;
      lamps.push({ px, pz, hx: px - p.tz * side * 0.55, hz: pz + p.tx * side * 0.55, yaw: Math.atan2(p.tx, p.tz) });
    }
    group.add(instanced(THREE, poleG, poleMat, lamps, rng, (it, Pv, E, S) => { Pv.set(it.px, 0, it.pz); E.set(0, it.yaw, 0); S.set(1, 1, 1); }));
    group.add(instanced(THREE, headG, headMat, lamps, rng, (it, Pv, E, S) => { Pv.set(it.hx, 5.1, it.hz); E.set(0, it.yaw, 0); S.set(1, 1, 1); }));
    // 路边绿植
    const plantG = keepG(new THREE.IcosahedronGeometry(0.5, 0)); plantG.scale(1, 0.7, 1);
    const plantMat = keepM(new THREE.MeshStandardMaterial({ color: '#4a7d3c', roughness: 0.95 }));
    const plants = [];
    for (let i = 0; i < track.pts.length; i += 9) {
      const p = track.pts[i];
      for (const side of [-1, 1]) {
        const off = halfW + 4.6 + rng() * 1.2;
        plants.push({ x: p.x + p.tz * side * off, z: p.z - p.tx * side * off, y: 0.1 });
      }
    }
    group.add(instanced(THREE, plantG, plantMat, plants, rng, (it, Pv, E, S) => {
      Pv.set(it.x, it.y + 0.25, it.z); E.set(0, rng() * 6.28, 0); const s = 0.6 + rng() * 0.7; S.set(s, s, s);
    }));
  }

  /* ---- 天空穹顶 + 光照 ---- */
  const skyGeo = keepG(new THREE.SphereGeometry(560, 32, 20));
  const skyMat = keepM(new THREE.MeshBasicMaterial({ map: kit.sky, side: THREE.BackSide, fog: false, depthWrite: false }));
  group.add(new THREE.Mesh(skyGeo, skyMat));

  const hemi = new THREE.HemisphereLight(new THREE.Color(biome.sky.mid), new THREE.Color(biome.dust), 0.5);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(new THREE.Color(biome.sky.sun), 1.3);
  const ce = Math.cos(biome.sky.sunEl);
  const sunDir = new THREE.Vector3(Math.sin(biome.sky.sunAz) * ce, Math.sin(biome.sky.sunEl), Math.cos(biome.sky.sunAz) * ce).normalize();
  sun.position.copy(sunDir).multiplyScalar(180);
  sun.castShadow = quality.shadow;
  if (quality.shadow) {
    sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
    sun.shadow.camera.left = -52; sun.shadow.camera.right = 52;
    sun.shadow.camera.top = 52; sun.shadow.camera.bottom = -52;
    sun.shadow.camera.near = 20; sun.shadow.camera.far = 420;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
  }
  group.add(sun);
  group.add(sun.target);

  return {
    group, sun, sunDir, setNextGate,
    dispose() {
      for (const g of geoOwned) g.dispose();
      for (const m of matOwned) m.dispose();
    },
  };
}
