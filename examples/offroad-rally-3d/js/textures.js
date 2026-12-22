/* 3D 四驱越野拉力（offroad-rally-3d）· js/textures.js —— 贴图套件
 * 主路径：CC0 实拍 PBR 贴图（data/tex/，登记见 docs/assets.md §1）；
 * 兜底路径：任一张加载失败 → 该包整体落回 Canvas2D 程序化（fbm 值噪声 + Sobel 法线），不得白屏。
 * 口径：albedo → sRGBEncoding；法线（GL/Y+）/粗糙度 → Linear；粗糙度贴图作 roughnessMap 读 G 通道。
 * r128 口径：.encoding（r15x 才改名 .colorSpace）。 */

const TEX_BASE = new URL('../data/tex/', import.meta.url); // js/ 上一级 = 页面根 → data/tex/（写两级会落到 examples/ 下 404）

/* 包 → 各贴图分辨率（与 data/tex 实际文件一致；主角地表 2K albedo + 1K 法线/粗糙度） */
const TEX_DEFS = {
  aerial_sand:          { diff: '2k', nor: '1k', rough: '1k' },
  grass_ground:         { diff: '2k', nor: '1k', rough: '1k' },
  asphalt_04:           { diff: '2k', nor: '1k', rough: '1k' },
  sandstone_cracks:     { diff: '1k', nor: '1k', rough: '1k' },
  stony_dirt_path:      { diff: '1k', nor: '1k', rough: '1k' },
  precast_stone_paving: { diff: '1k', nor: '1k', rough: '1k' },
};
const FALLBACK_KIND = {
  aerial_sand: 'sand', grass_ground: 'grass', asphalt_04: 'asphalt',
  sandstone_cracks: 'rock', stony_dirt_path: 'dirt', precast_stone_paving: 'paving',
};

/* ------------------------------ 程序化工厂（纯 Canvas2D） ------------------------------ */

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/* 可平铺值噪声：格点哈希取模周期 period */
function hashT(ix, iz, p, seed) {
  let h = (Math.imul(((ix % p) + p) % p, 374761393) + Math.imul(((iz % p) + p) % p, 668265263) + Math.imul(seed, 144665)) | 0;
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoiseT(x, y, p, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hashT(ix, iy, p, seed), b = hashT(ix + 1, iy, p, seed);
  const c = hashT(ix, iy + 1, p, seed), d = hashT(ix + 1, iy + 1, p, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbmT(x, y, p, seed, oct) {
  let s = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) { s += amp * vnoiseT(x * f, y * f, p * f, seed + i * 101); norm += amp; amp *= 0.5; f *= 2; }
  return s / norm;
}

const mix = (a, b, t) => a + (b - a) * t;
const hex2rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** 兜底地表贴图：6 种地貌的 fbm + 特征叠层，256² 可平铺 */
function groundFallback(kind, px = 256) {
  const c = makeCanvas(px, px);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(px, px);
  const d = img.data;
  const seeds = { sand: 11, grass: 23, asphalt: 37, dirt: 51, rock: 67, paving: 83 };
  const seed = seeds[kind] || 5;
  for (let y = 0; y < px; y++) {
    for (let x = 0; x < px; x++) {
      const u = x / px, v = y / px;
      let r, g, b;
      const n = fbmT(u * 8, v * 8, 8, seed, 4);
      if (kind === 'sand') {
        const ripple = 0.5 + 0.5 * Math.sin(u * 40 + fbmT(u * 4, v * 4, 4, seed + 3, 2) * 6);
        const t = 0.55 + 0.45 * n * 0.6 + ripple * 0.12;
        [r, g, b] = [216 * t, 185 * t, 130 * t];
      } else if (kind === 'grass') {
        const blade = fbmT(u * 48, v * 48, 48, seed + 5, 2);
        const t = 0.6 + 0.4 * n;
        [r, g, b] = [mix(74, 118, t) * (0.8 + 0.4 * blade), mix(120, 152, t) * (0.8 + 0.4 * blade), mix(52, 74, t)];
      } else if (kind === 'asphalt') {
        const speck = fbmT(u * 64, v * 64, 64, seed, 2);
        const patch = fbmT(u * 5, v * 5, 5, seed + 9, 3);
        const t = 0.75 + 0.3 * speck - 0.18 * (patch > 0.62 ? 1 : 0);
        [r, g, b] = [58 * t, 61 * t, 66 * t];
      } else if (kind === 'dirt') {
        const t = 0.6 + 0.4 * n;
        const stone = fbmT(u * 24, v * 24, 24, seed + 7, 2) > 0.72 ? 1.25 : 1;
        [r, g, b] = [138 * t * stone, 111 * t * stone, 77 * t * stone];
      } else if (kind === 'rock') {
        const crack = Math.abs(fbmT(u * 10, v * 10, 10, seed, 3) - 0.5) < 0.035 ? 0.55 : 1;
        const t = (0.62 + 0.38 * n) * crack;
        [r, g, b] = [154 * t, 143 * t, 127 * t];
      } else { // paving
        const gx = (u * 4) % 1, gy = (v * 4) % 1;
        const line = (gx < 0.045 || gy < 0.045) ? 0.62 : 1;
        const t = (0.66 + 0.34 * n) * line;
        [r, g, b] = [155 * t, 155 * t, 150 * t];
      }
      const i = (y * px + x) * 4;
      d[i] = Math.min(255, r); d[i + 1] = Math.min(255, g); d[i + 2] = Math.min(255, b); d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Sobel 高度 → 切线空间法线（GL/Y+），兜底贴图用 */
function normalFromHeight(src, strength = 2.0) {
  const px = src.width, h = src.height;
  const sd = src.getContext('2d').getImageData(0, 0, px, h).data;
  const lum = (x, y) => {
    const i = (((y + h) % h) * px + ((x + px) % px)) * 4;
    return (sd[i] * 0.3 + sd[i + 1] * 0.59 + sd[i + 2] * 0.11) / 255;
  };
  const c = makeCanvas(px, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(px, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < px; x++) {
      const dx = (lum(x + 1, y - 1) + 2 * lum(x + 1, y) + lum(x + 1, y + 1)) - (lum(x - 1, y - 1) + 2 * lum(x - 1, y) + lum(x - 1, y + 1));
      const dy = (lum(x - 1, y + 1) + 2 * lum(x, y + 1) + lum(x + 1, y + 1)) - (lum(x - 1, y - 1) + 2 * lum(x, y - 1) + lum(x + 1, y - 1));
      let nx = -dx * strength, ny = -dy * strength, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const i = (y * px + x) * 4;
      img.data[i] = (nx * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** 天穹：纵向渐变 + 太阳光晕（equirect 近似，穹顶球 UV 直接用） */
function skyGradient(sky) {
  const px = 512;
  const c = makeCanvas(px, px);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, px);
  g.addColorStop(0, sky.top);
  g.addColorStop(0.42, sky.mid);
  g.addColorStop(0.6, sky.horizon);
  g.addColorStop(0.62, sky.fog);
  g.addColorStop(1, sky.fog);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, px, px);
  // 太阳：u = az/2π，v = (π/2 − el)/π；接缝两侧各画一份
  const cx = (sky.sunAz / (Math.PI * 2)) * px;
  const cy = (0.5 - sky.sunEl / Math.PI) * px;
  for (const ox of [-px, 0, px]) {
    const rg = ctx.createRadialGradient(cx + ox, cy, 4, cx + ox, cy, 110);
    rg.addColorStop(0, sky.sun);
    rg.addColorStop(0.25, sky.sun + 'cc');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(cx + ox - 120, cy - 120, 240, 240);
  }
  return c;
}

/** 尘埃粒子精灵：径向衰减 */
function dustSprite() {
  const px = 64;
  const c = makeCanvas(px, px);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(px / 2, px / 2, 2, px / 2, px / 2, px / 2);
  g.addColorStop(0, 'rgba(255,255,255,.9)');
  g.addColorStop(0.5, 'rgba(255,255,255,.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, px, px);
  return c;
}

/** 起点/终点黑白格 */
function checker() {
  const w = 256, h = 64, n = 8;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
    ctx.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4';
    ctx.fillRect((i / n) * w, (j / 2) * h, w / n, h / 2);
  }
  return c;
}

/** 城市楼房屋面窗格：暗立面 + 随机亮窗（map 与 emissiveMap 共用） */
function windows() {
  const w = 256, h = 512, cols = 6, rows = 14;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#31353d';
  ctx.fillRect(0, 0, w, h);
  const n = fbmT(0, 0, 1, 5, 1);
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = (col + 0.22) * (w / cols), y = (r + 0.25) * (h / rows);
      const ww = (w / cols) * 0.56, wh = (h / rows) * 0.5;
      const rnd = hashT(col, r, 64, 77 + (n * 10 | 0));
      if (rnd > 0.62) ctx.fillStyle = rnd > 0.86 ? '#bcd6ff' : '#ffd9a0';
      else ctx.fillStyle = '#181b21';
      ctx.fillRect(x, y, ww, wh);
    }
  }
  return c;
}

/* ------------------------------ three 侧：加载与封装 ------------------------------ */

function canvasTexture(THREE, canvas, { srgb = true, aniso = 4, repeat = 1 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.encoding = THREE.sRGBEncoding;
  t.anisotropy = aniso;
  if (repeat !== 1) t.repeat.set(repeat, repeat);
  return t;
}

function loadOne(THREE, url, { srgb, aniso }) {
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(url, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (srgb) t.encoding = THREE.sRGBEncoding;
      t.anisotropy = aniso;
      resolve(t);
    }, undefined, reject);
  });
}

/** 一个 CC0 包 = diff + nor_gl + rough；任一张失败 → 整包程序化兜底 */
async function loadPack(THREE, id, aniso) {
  const d = TEX_DEFS[id];
  if (!d) return null;
  try {
    const [map, normalMap, roughnessMap] = await Promise.all([
      loadOne(THREE, `${TEX_BASE}${id}/${id}_diff_${d.diff}.jpg`, { srgb: true, aniso }),
      loadOne(THREE, `${TEX_BASE}${id}/${id}_nor_gl_${d.nor}.jpg`, { aniso }),
      loadOne(THREE, `${TEX_BASE}${id}/${id}_rough_${d.rough}.jpg`, { aniso }),
    ]);
    return { map, normalMap, roughnessMap, fallback: false };
  } catch (e) {
    console.warn('[offroad-rally] 贴图加载失败，落回程序化：' + id, (e && e.message) || e);
    const c = groundFallback(FALLBACK_KIND[id] || 'dirt');
    return {
      map: canvasTexture(THREE, c, { aniso }),
      normalMap: canvasTexture(THREE, normalFromHeight(c), { srgb: false, aniso }),
      roughnessMap: null,
      fallback: true,
    };
  }
}

/**
 * buildKit(THREE, biome, aniso, onStep) → kit
 * kit = { ground, track, rock?, sky, dust, checker, windows, dispose() }
 * ground/track/rock = { map, normalMap, roughnessMap, fallback }（repeat 由 scenes 统一设）
 */
export async function buildKit(THREE, biome, aniso, onStep) {
  onStep && onStep(0.12, '加载 CC0 地表贴图…');
  const needRock = !!(biome.props && biome.props.rocks);
  const jobs = [loadPack(THREE, biome.tex.ground, aniso), loadPack(THREE, biome.tex.track, aniso)];
  if (needRock) jobs.push(loadPack(THREE, biome.tex.rock, aniso));
  const res = await Promise.all(jobs);
  const ground = res[0], track = res[1], rock = needRock ? res[2] : null;

  onStep && onStep(0.6, '生成程序化贴图…');
  const sky = canvasTexture(THREE, skyGradient(biome.sky), { aniso: 1 });
  const dust = canvasTexture(THREE, dustSprite(), { aniso: 1 });
  const checkerTex = canvasTexture(THREE, checker(), { aniso: 4 });
  const windowsTex = canvasTexture(THREE, windows(), { aniso: 4 });

  const packs = [ground, track, rock].filter(Boolean);
  return {
    ground, track, rock, sky, dust, checker: checkerTex, windows: windowsTex,
    dispose() {
      for (const p of packs) for (const k of ['map', 'normalMap', 'roughnessMap']) if (p[k]) p[k].dispose();
      for (const t of [sky, dust, checkerTex, windowsTex]) t.dispose();
    },
  };
}