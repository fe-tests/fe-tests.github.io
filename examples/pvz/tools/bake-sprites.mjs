#!/usr/bin/env node
/**
 * bake-sprites.mjs —— 开发期素材烘焙（GIF → PNG 帧横条 + manifest.json）
 *
 * 用法：node examples/pvz/tools/bake-sprites.mjs [源目录，默认 ../assets/images]
 * 依赖：ffmpeg（PATH 或 FFMPEG 环境变量）。产物写入 ../assets/sprites/，运行时零依赖。
 *
 * 为什么烘焙：canvas drawImage animated GIF 只画当前帧、无法按实体状态选帧/暂停；
 * 帧横条让渲染层完全可控（idle/attack/eat 各一条），且只此一处用 ffmpeg。
 *
 * 映射表：名字 → 源 GIF 候选（按序取第一个存在的）；卡片图标直接复制 PNG（1 帧）。
 * 源目录里找不到的条目跳过并提示（渲染层有 emoji 兜底，不影响运行）。
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGE = path.resolve(HERE, '..');
const SRC = process.argv[2] ? path.resolve(process.argv[2]) : path.join(PAGE, 'assets', 'images');
const OUT = path.join(PAGE, 'assets', 'sprites');
const FFMPEG = process.env.FFMPEG || 'ffmpeg';

/* 动画映射：manifest 名 → { dir: images/ 下目录, gifs: 候选文件名, fps } */
const ANIMS = {
  // SunFlower.gif 是「上下两段」文件（73×148 = 两个 73×74 变体叠放）；单段待机动画在 SunFlower1.gif
  'plant-sunflower':   { dir: 'Plants/SunFlower',   gifs: ['SunFlower1.gif', '0.gif'], fps: 5 },
  'plant-peashooter':  { dir: 'Plants/Peashooter',  gifs: ['Peashooter.gif', '0.gif'], fps: 6 },
  'plant-wallnut':     { dir: 'Plants/WallNut',     gifs: ['WallNut.gif', '0.gif'], fps: 4 },
  'plant-snowpea':     { dir: 'Plants/SnowPea',     gifs: ['SnowPea.gif', '0.gif'], fps: 6 },
  'plant-potatomine':  { dir: 'Plants/PotatoMine',  gifs: ['PotatoMine.gif', '0.gif'], fps: 4 },
  'plant-potatomine-notready': { dir: 'Plants/PotatoMine', gifs: ['PotatoMineNotReady.gif'], fps: 3 },
  'plant-cherrybomb':  { dir: 'Plants/CherryBomb',  gifs: ['CherryBomb.gif', '0.gif'], fps: 6 },
  'plant-jalapeno':    { dir: 'Plants/Jalapeno',    gifs: ['Jalapeno.gif', '0.gif'], fps: 6 },
  'plant-repeater':    { dir: 'Plants/Repeater',    gifs: ['Repeater.gif', '0.gif'], fps: 6 },
  'plant-chomper':     { dir: 'Plants/Chomper',     gifs: ['Chomper.gif', '0.gif'], fps: 6 },
  'plant-chomper-digest': { dir: 'Plants/Chomper',  gifs: ['ChomperDigest.gif'], fps: 4 },
  'plant-threepeater': { dir: 'Plants/Threepeater', gifs: ['Threepeater.gif', '0.gif'], fps: 6 },
  'zombie-normal':     { dir: 'Zombies/Zombie',           gifs: ['Zombie.gif', '0.gif'], fps: 5 },
  'zombie-normal-eat': { dir: 'Zombies/Zombie',           gifs: ['ZombieAttack.gif'], fps: 8 },
  'zombie-cone':       { dir: 'Zombies/ConeheadZombie',   gifs: ['ConeheadZombie.gif', '0.gif'], fps: 5 },
  'zombie-cone-eat':   { dir: 'Zombies/ConeheadZombie',   gifs: ['ConeheadZombieAttack.gif'], fps: 8 },
  'zombie-bucket':     { dir: 'Zombies/BucketheadZombie', gifs: ['BucketheadZombie.gif', '0.gif'], fps: 5 },
  'zombie-bucket-eat': { dir: 'Zombies/BucketheadZombie', gifs: ['BucketheadZombieAttack.gif'], fps: 8 },
  'zombie-newspaper':  { dir: 'Zombies/NewspaperZombie',  gifs: ['1.gif', '0.gif'], fps: 5 },
  'zombie-newspaper-eat':  { dir: 'Zombies/NewspaperZombie', gifs: ['HeadAttack1.gif'], fps: 8 },
  'zombie-newspaper-rage': { dir: 'Zombies/NewspaperZombie', gifs: ['HeadWalk1.gif'], fps: 6 },
  'zombie-flag':       { dir: 'Zombies/FlagZombie',       gifs: ['FlagZombie.gif', '0.gif'], fps: 6 },
  'zombie-flag-eat':   { dir: 'Zombies/FlagZombie',       gifs: ['FlagZombieAttack.gif'], fps: 8 },
};

/* 卡片图标：源 PNG 是「上彩色 / 下灰色」两态叠放（100×120 = 2×60），
 * 烘焙时裁成 card-X（彩色）与 card-X-gray（灰色，冷却/买不起时用，原版种子栏就是这两态）。 */
const CARDS = {
  'card-sunflower':   ['Plants/SunFlower.png', 'Plants/Sunflower.png'],
  'card-peashooter':  ['Plants/Peashooter.png'],
  'card-wallnut':     ['Plants/WallNut.png'],
  'card-snowpea':     ['Plants/SnowPea.png'],
  'card-potatomine':  ['Plants/PotatoMine.png'],
  'card-cherrybomb':  ['Plants/CherryBomb.png'],
  'card-jalapeno':    ['Plants/Jalapeno.png'],
  'card-repeater':    ['Plants/Repeater.png'],
  'card-chomper':     ['Plants/Chomper.png', 'Plants/BigChomper.png'],
  'card-threepeater': ['Plants/Threepeater.png'],
};

fs.mkdirSync(OUT, { recursive: true });
const manifest = {};
let baked = 0, skipped = 0;

function ffmpeg(args) {
  execFileSync(FFMPEG, args, { stdio: 'ignore' });
}

/* GIF → 帧目录 → 横条 PNG；返回帧数 */
function bakeGif(gifPath, name, fps) {
  const tmp = path.join(OUT, `_tmp_${name}`);
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  ffmpeg(['-y', '-i', gifPath, path.join(tmp, '%03d.png')]);
  const frames = fs.readdirSync(tmp).filter((f) => f.endsWith('.png')).sort();
  if (!frames.length) { fs.rmSync(tmp, { recursive: true, force: true }); return 0; }
  const n = frames.length;
  // tile 成一行横条：帧数必须整除布局，末格不满会报 Invalid argument，故 n = 实际帧数
  ffmpeg(['-y', '-i', path.join(tmp, '%03d.png'), '-vf', `tile=${n}x1:padding=0:color=black`, path.join(OUT, `${name}.png`)]);
  fs.rmSync(tmp, { recursive: true, force: true });
  manifest[name] = { file: `${name}.png`, fps, frames: n };
  return n;
}

for (const [name, spec] of Object.entries(ANIMS)) {
  const dir = path.join(SRC, spec.dir);
  let gif = null;
  for (const g of spec.gifs) {
    const p = path.join(dir, g);
    if (fs.existsSync(p)) { gif = p; break; }
  }
  if (!gif) { console.warn(`[skip] ${name}: ${dir} 未找到 ${spec.gifs.join(' / ')}`); skipped++; continue; }
  const n = bakeGif(gif, name, spec.fps);
  if (n) { baked++; console.log(`[ok] ${name}: ${n} 帧 ← ${path.relative(SRC, gif)}`); }
  else { skipped++; }
}

for (const [name, cands] of Object.entries(CARDS)) {
  let src = null;
  for (const c of cands) {
    const p = path.join(SRC, 'Card', c);
    if (fs.existsSync(p)) { src = p; break; }
  }
  if (!src) { console.warn(`[skip] ${name}: Card/ 未找到 ${cands.join(' / ')}`); skipped++; continue; }
  // 裁上半（彩色）与下半（灰色）
  const top = path.join(OUT, `${name}.png`);
  const gray = path.join(OUT, `${name}-gray.png`);
  ffmpeg(['-y', '-i', src, '-vf', 'crop=iw:ih/2:0:0', top]);
  ffmpeg(['-y', '-i', src, '-vf', 'crop=iw:ih/2:0:ih/2', gray]);
  manifest[name] = { file: `${name}.png`, fps: 1, frames: 1 };
  manifest[`${name}-gray`] = { file: `${name}-gray.png`, fps: 1, frames: 1 };
  baked++;
}

fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`\n烘焙完成：${baked} 个，跳过 ${skipped} 个 → ${path.relative(PAGE, OUT)}`);
