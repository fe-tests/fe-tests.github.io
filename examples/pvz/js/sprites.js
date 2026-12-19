/* 植物大战僵尸（pvz）· 精灵表管理：烘焙后的 GIF 帧横条 PNG + manifest.json
 * manifest 结构：{ "<名字>": { "file": "peashooter.png", "fps": 6, "frames": 4 } }
 * 缺素材时 render.js 用 emoji/色块兜底，游戏不受影响。 */

export function createSprites() {
  const manifest = {};
  const imgs = {};

  async function load(base = './assets/sprites/') {
    let text = null;
    try {
      const res = await fetch(base + 'manifest.json', { cache: 'no-cache' });
      if (res.ok) text = await res.text();
    } catch { /* 无 manifest 走兜底渲染 */ }
    if (!text) return;
    let data;
    try { data = JSON.parse(text); } catch { return; }
    Object.assign(manifest, data);
    await Promise.all(Object.entries(data).map(([name, meta]) => new Promise((done) => {
      const img = new Image();
      img.onload = () => { imgs[name] = img; done(); };
      img.onerror = () => done();
      img.src = base + meta.file;
    })));
  }

  function has(name) { return !!imgs[name]; }

  /* 在 (x,y) 画 w×h 的帧条动画；t 为秒表，内部取帧 */
  function draw(ctx, name, x, y, w, h, t) {
    const meta = manifest[name];
    const img = imgs[name];
    if (!meta || !img) return false;
    const fw = img.width / meta.frames;
    const frame = Math.max(0, Math.min(meta.frames - 1, Math.floor(t * meta.fps) % meta.frames));
    ctx.drawImage(img, frame * fw, 0, fw, img.height, x, y, w, h);
    return true;
  }

  return { load, has, draw };
}