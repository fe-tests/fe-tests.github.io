/* 3D 四驱越野拉力（offroad-rally-3d）· js/physics.js —— 比赛状态机与车辆运动（纯逻辑）
 * 确定性：同输入序列同结果（计时用注入的 dt，不读 performance.now），smoke 可断言。
 * 街机模型：目标速度指数逼近 + 航向偏航 + 侧向握力收敛（手刹降握力 = 漂移）+ 坡度分量。 */

import { PHYS, TERRAIN } from './config.js';

/* ENGINE-START */

const wrapPi = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

/** createRace(track, biome)：出生点 = 1 号门，朝向 = 该门切向 */
export function createRace(track, biome) {
  const g = track.gates[0];
  return {
    phase: 'menu',          // menu → countdown → racing → finished（paused 由 main 层叠加）
    biomeId: biome.id,
    x: g.x, z: g.z, heading: Math.atan2(g.tx, g.tz), velH: Math.atan2(g.tx, g.tz),
    v: 0,
    lap: 1, cp: 1,          // cp = 下一个待过门；出生点即 0 号门（起点线），故从 1 起算
    tLap: 0, tTotal: 0, tLast: null, laps: [],
    cd: 0,                  // 倒计时秒
    steerVis: 0,            // 前轮转角（渲染用，平滑值）
    events: [],             // 上一步事件（gate/lap/finish/beep/go）
  };
}

export function startRace(s) {
  s.phase = 'countdown';
  s.cd = 3.4;
  s.events = [];
}

/** resetToGate：R 键复位到下一个门起点（计时不重置，卡墙惩罚 = 时间） */
export function resetToGate(s, track) {
  const g = track.gates[s.cp];
  s.x = g.x; s.z = g.z;
  s.heading = s.velH = Math.atan2(g.tx, g.tz);
  s.v = 0;
}

/**
 * stepRace(s, track, input, dt) → events[]
 * input = { throttle: -1..1, brake: 0..1, steer: -1..1, hand: bool }
 */
export function stepRace(s, track, input, dt) {
  const ev = [];
  if (s.phase === 'countdown') {
    const prev = Math.ceil(s.cd);
    s.cd -= dt;
    const now = Math.ceil(s.cd);
    if (now !== prev && now >= 1 && now <= 3) ev.push({ type: 'beep', n: now });
    if (s.cd <= 0) { s.phase = 'racing'; ev.push({ type: 'go' }); }
    s.events = ev;
    return ev;
  }
  if (s.phase !== 'racing') { s.events = ev; return ev; }

  s.tLap += dt; s.tTotal += dt;
  const P = PHYS;
  const surf = track.surfaceAt(s.x, s.z);
  const k = surf.k;

  // 速度：油门 → 逼近 vMax·k；刹车 → 停住，低速时转倒车；松油 → 滑行
  let vt = 0, rate = P.coastK;
  if (input.throttle > 0) { vt = P.vMax * k * input.throttle; rate = P.accelK; }
  else if (input.brake > 0) {
    if (s.v > 0.5) { vt = 0; rate = P.brakeK; }
    else { vt = -P.vRev * k * input.brake; rate = P.accelK; }
  }
  s.v += (vt - s.v) * Math.min(1, rate * dt);

  // 坡度分量（沿航向 dh/ds）
  s.v -= 9.8 * track.gradAlong(s.x, s.z, s.heading) * P.slopeK * dt;

  // 偏航：速度低于 yawMinSpd 按比例，极速折减；倒车时反向
  const spd = Math.abs(s.v);
  const yawCap = P.yawMax * (1 - P.yawFall * Math.min(1, spd / P.vMax));
  const steerScale = Math.min(1, spd / P.yawMinSpd);
  const dir = s.v >= 0 ? 1 : -1;
  s.heading += input.steer * yawCap * steerScale * dir * dt;
  s.steerVis += (input.steer * 0.5 - s.steerVis) * Math.min(1, 10 * dt);

  // 侧向握力：速度方向向航向收敛；手刹大幅降握力 = 漂移
  const grip = input.hand ? P.gripHand : (surf.kind === 'off' || surf.kind === 'edge' ? P.gripOff : P.gripRoad);
  s.velH += wrapPi(s.heading - s.velH) * Math.min(1, grip * dt);

  // 积分
  s.x += Math.sin(s.velH) * s.v * dt;
  s.z += Math.cos(s.velH) * s.v * dt;

  // 出界软夹回：地形边留白，撞边减速
  const lim = TERRAIN.size / 2 - P.boundPad;
  if (s.x > lim) { s.x = lim; s.v *= 0.5; }
  if (s.x < -lim) { s.x = -lim; s.v *= 0.5; }
  if (s.z > lim) { s.z = lim; s.v *= 0.5; }
  if (s.z < -lim) { s.z = -lim; s.v *= 0.5; }

  // 检查点：只认下一个门（按序），过末门 = 一圈
  const g = track.gates[s.cp];
  const dx = s.x - g.x, dz = s.z - g.z;
  if (dx * dx + dz * dz < P.gateR * P.gateR) {
    s.cp++;
    ev.push({ type: 'gate', n: s.cp, total: track.gates.length });
    if (s.cp >= track.gates.length) {
      s.cp = 0;
      s.laps.push(s.tLap);
      s.tLast = s.tLap;
      s.tLap = 0;
      if (s.lap >= P.laps) { s.phase = 'finished'; ev.push({ type: 'finish', tTotal: s.tTotal, laps: s.laps.slice() }); }
      else { s.lap++; ev.push({ type: 'lap', n: s.lap }); }
    }
  }

  // NaN 守卫：数值爆炸直接复位到当前门（信任边界兜底）
  if (!Number.isFinite(s.x) || !Number.isFinite(s.z) || !Number.isFinite(s.v) || !Number.isFinite(s.heading) || !Number.isFinite(s.velH)) {
    resetToGate(s, track);
    s.v = 0;
  }

  s.events = ev;
  return ev;
}

/* ENGINE-END */