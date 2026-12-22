/* 3D 四驱越野拉力（offroad-rally-3d）· js/track.js —— 赛道样条与地形高度场（纯逻辑）
 * 种子确定性：同 seed → 同赛道/同高度场。heightAt / surfaceAt 被地形网格（scenes.js）
 * 与车辆物理（physics.js）共用，保证「视觉能过、碰撞也能过」。不 import three / 不碰 DOM。 */

/* ENGINE-START */

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* 值噪声（格点哈希）+ fbm；terrain.warp 用低频噪声域扭曲做沙丘/草野走向 */
function hash2(ix, iz, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 144665)) | 0;
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function fbm(x, z, seed, oct) {
  let s = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    s += amp * vnoise(x * f, z * f, seed + i * 101);
    norm += amp; amp *= 0.5; f *= 2;
  }
  return s / norm;
}

/* 闭合 Catmull-Rom 采样（centripetal 简化为均匀参数，赛道用足够密采样弥补） */
function catmullRomClosed(pts, perSeg) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let j = 0; j < perSeg; j++) {
      const t = j / perSeg, t2 = t * t, t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        z: 0.5 * (2 * p1.z + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3),
      });
    }
  }
  return out;
}

const smoothstep = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/**
 * createTrack(biome) → { pts, len, gates, heightAt, surfaceAt, gradAlong, distToTrack }
 * pts：闭合样条采样点（含切向 t 与弧长 s）；gates：等弧长检查点 {x,z,tx,tz,s}。
 */
export function createTrack(biome) {
  const rng = mulberry32(biome.seed);
  const K = 10, perSeg = 52;
  const ctrl = [];
  for (let i = 0; i < K; i++) {
    const ang = (i / K) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const r = biome.track.radius * (1 - biome.track.jitter / 2 + biome.track.jitter * rng());
    ctrl.push({ x: Math.cos(ang) * r, z: Math.sin(ang) * r });
  }
  const pts = catmullRomClosed(ctrl, perSeg);
  const M = pts.length;

  // 切向 + 弧长
  let len = 0;
  for (let i = 0; i < M; i++) {
    const p = pts[(i - 1 + M) % M], q = pts[(i + 1) % M];
    let tx = q.x - p.x, tz = q.z - p.z;
    const l = Math.hypot(tx, tz) || 1;
    pts[i].tx = tx / l; pts[i].tz = tz / l;
    if (i > 0) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  }
  pts[0].s = 0;
  for (let i = 1; i < M; i++) pts[i].s = pts[i - 1].s + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  len += Math.hypot(pts[0].x - pts[M - 1].x, pts[0].z - pts[M - 1].z);

  // 检查点：等弧长取最近采样点
  const gates = [];
  for (let g = 0; g < biome.track.gates; g++) {
    const target = (g / biome.track.gates) * len;
    let bi = 0;
    for (let i = 1; i < M; i++) if (Math.abs(pts[i].s - target) < Math.abs(pts[bi].s - target)) bi = i;
    gates.push({ x: pts[bi].x, z: pts[bi].z, tx: pts[bi].tx, tz: pts[bi].tz, s: pts[bi].s });
  }

  // 粗网格加速「点到赛道距离」：24 m 格，查 3×3 邻格
  const CELL = 24, grid = new Map();
  for (let i = 0; i < M; i += 2) {
    const key = Math.floor(pts[i].x / CELL) + ':' + Math.floor(pts[i].z / CELL);
    (grid.get(key) || grid.set(key, []).get(key)).push(i);
  }
  function distToTrack(x, z) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let best = Infinity;
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const arr = grid.get((cx + ox) + ':' + (cz + oz));
      if (!arr) continue;
      for (const i of arr) {
        const d = (pts[i].x - x) * (pts[i].x - x) + (pts[i].z - z) * (pts[i].z - z);
        if (d < best) best = d;
      }
    }
    return Math.sqrt(best);
  }

  const T = biome.terrain;
  /** 地形高度：赛道走廊压平（smoothstep 衰减），远处沙丘/草野起伏 + 脊状噪声 */
  function heightAt(x, z) {
    const d = distToTrack(x, z);
    const flat = smoothstep(T.flatW * 0.5, T.flatW * 1.7, d);
    if (flat <= 0.001) return 0;
    const wx = x + T.warp * 30 * (fbm(x * 0.004 + 11.7, z * 0.004, biome.seed + 5, 2) - 0.5);
    const wz = z + T.warp * 30 * (fbm(x * 0.004, z * 0.004 + 7.3, biome.seed + 9, 2) - 0.5);
    const base = fbm(wx * T.freq, wz * T.freq, biome.seed, 4);
    const rid = 1 - Math.abs(2 * fbm(wx * T.freq * 1.7, wz * T.freq * 1.7, biome.seed + 31, 3) - 1);
    const micro = fbm(x * 0.09, z * 0.09, biome.seed + 7, 2);
    return T.amp * ((base * 0.72 + rid * T.ridge * 0.5) * flat + micro * 0.35 * flat);
  }

  /** 地表判定：赛道带内 kTrack，边缘 2.5 m 线性过渡，外面 kOff */
  const halfW = biome.track.halfW;
  function surfaceAt(x, z) {
    const d = distToTrack(x, z);
    if (d <= halfW) return { kind: biome.id === 'city' ? 'road' : 'track', k: biome.surf.kTrack };
    if (d <= halfW + 2.5) {
      const t = (d - halfW) / 2.5;
      return { kind: 'edge', k: biome.surf.kTrack + (biome.surf.kOff - biome.surf.kTrack) * t };
    }
    return { kind: 'off', k: biome.surf.kOff };
  }

  /** 沿航向的坡度 dh/ds（前 0.6 m − 后 0.6 m） */
  function gradAlong(x, z, heading) {
    const dx = Math.sin(heading), dz = Math.cos(heading);
    return (heightAt(x + dx * 0.6, z + dz * 0.6) - heightAt(x - dx * 0.6, z - dz * 0.6)) / 1.2;
  }

  return { pts, len, gates, heightAt, surfaceAt, gradAlong, distToTrack };
}

/* ENGINE-END */