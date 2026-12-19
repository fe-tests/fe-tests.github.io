#!/usr/bin/env node
/**
 * selftest.mjs —— 引擎纯逻辑自检（Node 直跑，无需浏览器）
 * 用法：node examples/pvz/tools/selftest.mjs
 * 断言：阳光经济 / 豌豆命中 / 樱桃 3×3 / 小推车 / 进屋判负 / 波次判胜 / 定种子可复现。
 */
import { createEngine } from '../js/engine.js';
import { GRID, LEVELS } from '../js/config.js';

let failures = 0;
function ok(cond, name) {
  if (cond) console.log(`  ✓ ${name}`);
  else { failures++; console.error(`  ✗ ${name}`); }
}

function spawnZ(e, type, r, x) {
  e.s.zombies.push({
    id: 9000 + e.s.zombies.length, type, r, x,
    hp: 270, armor: type === 'cone' ? 370 : type === 'bucket' ? 1100 : type === 'newspaper' ? 150 : 0,
    maxArmor: 0, speed: 22, state: 'walk', slowT: 0, eatT: 0, deadT: 0, enraged: false,
  });
}
function run(e, seconds, dt = 1 / 30) {
  const n = Math.ceil(seconds / dt);
  for (let i = 0; i < n; i++) e.step(dt);
}

console.log('pvz selftest');

// 1) 阳光经济：初始 50，种向日葵 → 生产 → 拾取增加
{
  const e = createEngine(0);
  ok(e.s.sun === 50, '初始阳光 50');
  e.s.sun = 500;
  e.selectCard('sunflower');
  ok(e.plantAtCell(2, 3), '种下向日葵');
  ok(e.s.sun === 450, '扣除花费 50');
  ok(e.s.cards.sunflower > 0, '卡片进入冷却');
  run(e, 8);
  const sun = e.s.suns.find((s) => s.state === 'idle');
  ok(!!sun, '向日葵产出阳光');
  if (sun) {
    const before = e.s.sun;
    ok(e.collectSunAt(sun.x, sun.y), '点击拾取阳光');
    ok(e.s.sun === before + 25, '阳光 +25');
  }
}

// 1b) 下落中的阳光也可以点击收集
{
  const e = createEngine(0);
  e.s.suns.push({ x: 300, y: 100, targetY: 200, value: 25, t: 0, state: 'fall' });
  const before = e.s.sun;
  ok(e.collectSunAt(300, 100), '下落阳光可点击收集');
  ok(e.s.sun === before + 25 && e.s.suns.length === 0, '下落阳光收集即生效');
}

// 2) 豌豆射手命中并击杀普通僵尸
{
  const e = createEngine(0);
  e.s.sun = 500;
  e.selectCard('peashooter');
  e.plantAtCell(1, 0);
  spawnZ(e, 'normal', 1, 700);
  run(e, 30);
  ok(e.s.stats.killed >= 1, '豌豆击杀僵尸');
  ok(!e.s.zombies.some((z) => z.id === 9000), '该行僵尸清空（按 id 追踪，波次新怪不算）');
}

// 3) 樱桃炸弹 3×3
{
  const e = createEngine(0);
  e.s.sun = 500;
  e.selectCard('cherrybomb');
  e.plantAtCell(2, 4);
  spawnZ(e, 'normal', 1, GRID.fieldX + 4.5 * GRID.cellW);
  spawnZ(e, 'normal', 2, GRID.fieldX + 4.5 * GRID.cellW);
  spawnZ(e, 'normal', 3, GRID.fieldX + 4.5 * GRID.cellW);
  spawnZ(e, 'normal', 4, GRID.fieldX + 4.5 * GRID.cellW); // 范围外
  run(e, 2);
  ok(e.s.stats.killed === 3, '樱桃 3×3 杀 3 只（范围外存活）');
}

// 4) 小推车：僵尸走到最左列触发，一次性清场
{
  const e = createEngine(0);
  spawnZ(e, 'normal', 0, GRID.fieldX + 20);
  run(e, 3);
  ok(e.s.mowers[0].phase !== 'idle', '小推车被触发');
  run(e, 3);
  ok(e.s.zombies.length === 0 && e.s.stats.killed === 1, '小推车清场');
  ok(e.s.phase === 'playing', '有小推车时不判负');
}

// 5) 进屋判负：小推车用掉后僵尸越过进屋线
{
  const e = createEngine(0);
  spawnZ(e, 'normal', 0, GRID.fieldX + 20);
  run(e, 6); // 触发并跑完小推车
  ok(e.s.mowers[0].phase === 'gone', '小推车已用掉');
  spawnZ(e, 'normal', 0, GRID.fieldX + 10);
  run(e, 30);
  ok(e.s.phase === 'lost', '无推车僵尸进屋 → 判负');
}

// 6) 波次判胜：第 1 关全部波次清空 → won（定种子快速推完）
{
  const e = createEngine(0, 42);
  let guard = 0;
  while (e.s.phase === 'playing' && guard++ < 20000) {
    e.step(1 / 30);
    // 作弊输出：每帧给足阳光并种满豌豆，模拟玩家
    if (guard % 30 === 0) {
      e.s.sun = 9999;
      for (let r = 0; r < GRID.rows; r++) {
        for (let c = 0; c < 4; c++) {
          if (!e.s.plants.has(r * GRID.cols + c)) {
            e.s.cards.peashooter = 0;   // 作弊机器人：无视冷却，开局即满阵
            e.s.selected = 'peashooter';
            e.plantAtCell(r, c);
          }
        }
      }
    }
  }
  ok(e.s.phase === 'won', `第 1 关可通关（${guard} 步，波次 ${e.s.waveIdx}/${LEVELS[0].waves.length}）`);
  ok(e.s.waveIdx === LEVELS[0].waves.length, '全部波次已出完');
}

// 7) 定种子可复现：同种子两次运行，天空阳光落点序列一致
{
  const seq = (seed) => {
    const e = createEngine(0, seed);
    const out = [];
    for (let i = 0; i < 600; i++) {
      e.step(1 / 30);
      for (const s of e.s.suns) out.push(Math.round(s.x));
      e.s.suns.length = 0;
      e.drainEvents();
    }
    return out.join(',');
  };
  ok(seq(7) === seq(7), '同种子落点一致');
  ok(seq(7) !== seq(8), '不同种子落点不同');
}

console.log(failures ? `\n✗ ${failures} 项失败` : '\n全部通过 ✓');
process.exit(failures ? 1 : 0);
