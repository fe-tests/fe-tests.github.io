/* 3D 四驱越野拉力（offroad-rally-3d）· js/config.js —— 全局常量（单一数据源）
 * 纯逻辑：不碰 DOM / three，Node smoke 可 import（见 tools/smoke.mjs）。
 * 1 unit = 1 m。创建于 2026-12-22（tools/new-page.js --split 拆分起点，按需改写） */

export const UNIT_PER_M = 1;

/* 地形：每场景一块正方形地面（161×161 顶点），赛道闭环压在其上 */
export const TERRAIN = { size: 480, segs: 160 };

/* 车辆物理（街机式：目标速度指数逼近 + 航向偏航 + 侧向握力收敛，无物理引擎） */
export const PHYS = {
  vMax: 33,        // 路面极速 m/s（≈119 km/h），离路按 surf 系数折减
  vRev: 7,         // 倒车极速
  accelK: 1.15,    // 油门速度逼近率 1/s
  brakeK: 3.2,     // 刹车逼近率
  coastK: 0.55,    // 松油门滑行减速率
  yawMax: 1.75,    // 低速最大偏航率 rad/s
  yawFall: 0.45,   // 极速时偏航率折减比例
  yawMinSpd: 5,    // 低于此速转向按比例生效（原地不转）
  gripRoad: 7.0,   // 路面/赛道侧向握力收敛率 1/s（速度方向→航向）
  gripOff: 3.6,    // 离路握力
  gripHand: 1.15,  // 手刹漂移握力
  slopeK: 0.62,    // 坡度加速度系数（-g·dh/ds·slopeK）
  gateR: 9,        // 检查点通过半径 m
  laps: 2,         // 每场圈数
  boundPad: 12,    // 出界软夹回：距地形边留白 m
};

/* 画质三档：dpr 上限 / 阴影 / 道具与粒子密度系数 */
export const QUALITY_ORDER = ['low', 'mid', 'high'];
export const QUALITY = {
  low:  { dprMax: 1.0, shadow: false, shadowSize: 1024, propK: 0.55, dustK: 0.5 },
  mid:  { dprMax: 1.5, shadow: true,  shadowSize: 1024, propK: 0.8,  dustK: 1.0 },
  high: { dprMax: 2.0, shadow: true,  shadowSize: 2048, propK: 1.0,  dustK: 1.0 },
};
export const FPS_DROP = 45;    // fps 哨兵：连续 3 s 低于此值自动降一档
export const BUDGET = { drawCallsMid: 320, texVramMb: 128, texMaxPx: 2048, texDiskMb: 24 };

/* 存档：各场景最佳圈速（ms）。localStorage 键带版本号，改结构升 v2 */
export const SAVE_KEY = 'offroad4x4.best.v1';

/* 三场景定义。tex.* = data/tex/<id>/ 贴图包（登记见 docs/assets.md §1）；
 * surf.kTrack/kOff = 赛道带/离路的速度与握力系数；sky.sunAz/sunEl = 太阳方位/高度角（rad）。 */
export const BIOMES = [
  {
    id: 'desert', name: '沙漠戈壁', emoji: '🏜️', accent: '#e8b34a',
    seed: 20261222,
    track: { radius: 172, jitter: 0.34, halfW: 5.5, gates: 8 },
    terrain: { amp: 15, freq: 0.0075, ridge: 0.55, flatW: 24, warp: 0.35 },
    sky: { top: '#3f74b8', mid: '#a8c4e2', horizon: '#f2d9a6', sun: '#fff2cf', fog: '#e6d2ac', fogNear: 70, fogFar: 430, sunAz: 0.9, sunEl: 0.62 },
    surf: { kTrack: 0.9, kOff: 0.72 },
    tex: { ground: 'aerial_sand', rock: 'sandstone_cracks', track: 'stony_dirt_path' },
    props: { rocks: 80, cacti: 34, shrubs: 56, mesas: 12 },
    dust: '#d9c49b',
  },
  {
    id: 'forest', name: '森林草地', emoji: '🌲', accent: '#6fbf5a',
    seed: 920417,
    track: { radius: 156, jitter: 0.3, halfW: 5.0, gates: 9 },
    terrain: { amp: 9, freq: 0.011, ridge: 0.25, flatW: 21, warp: 0.3 },
    sky: { top: '#2f6cc0', mid: '#8fb8e0', horizon: '#dce8d8', sun: '#fff6de', fog: '#c2d4c0', fogNear: 60, fogFar: 380, sunAz: 2.2, sunEl: 0.7 },
    surf: { kTrack: 0.92, kOff: 0.84 },
    tex: { ground: 'grass_ground', rock: 'sandstone_cracks', track: 'stony_dirt_path' },
    props: { pines: 170, broad: 90, rocks: 40, logs: 26 },
    dust: '#b9a878',
  },
  {
    id: 'city', name: '城市公路', emoji: '🏙️', accent: '#59a7ff',
    seed: 511337,
    track: { radius: 162, jitter: 0.22, halfW: 7.0, gates: 10 },
    terrain: { amp: 3.5, freq: 0.006, ridge: 0.15, flatW: 30, warp: 0.2 },
    sky: { top: '#41608e', mid: '#93a8c4', horizon: '#d8d2c8', sun: '#f4ead2', fog: '#b9c0c9', fogNear: 60, fogFar: 400, sunAz: 4.0, sunEl: 0.55 },
    surf: { kTrack: 1.0, kOff: 0.82 },
    tex: { ground: 'precast_stone_paving', rock: 'asphalt_04', track: 'asphalt_04' },
    props: { buildings: 84, lamps: 40, plants: 24 },
    dust: '#9aa0a6',
  },
];