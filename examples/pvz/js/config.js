/* 植物大战僵尸（pvz）· 数值与关卡配置（纯数据，无 DOM）
 * 数值参照原版 PvZ 白天关卡，做了网页端取整：
 *   速度 px/s、伤害/血量沿用原版口径（豌豆 20、普通僵尸 270 血等）。 */

export const CANVAS = { w: 900, h: 600 };
export const GRID = { rows: 5, cols: 9, cellW: 80, cellH: 96, fieldX: 120, fieldY: 100 };
// 字段：x 右边界 = fieldX + cols*cellW = 840；僵尸出生点在画布右缘外

export const RULES = {
  startSun: 50,
  sunValue: 25,
  skySunPeriod: 8.5,      // 天空落阳光间隔（秒）
  skySunFirst: 4,
  sunLife: 15,            // 地面阳光存活时间（秒）
  sunRadius: 34,          // 点击拾取半径
  mowerSpeed: 520,
  peaSpeed: 420,
  eatDps: 100,            // 僵尸啃食每秒伤害
  slowFactor: 0.5,
  slowTime: 4,
  waveFirst: 24,          // 首波开始时间（秒）：留足布阵与攒阳光时间
  waveGap: 26,            // 相邻波次间隔（秒）
};

/* 卡片顺序 = 种子栏顺序 */
export const CARDS = [
  'sunflower', 'peashooter', 'wallnut', 'snowpea', 'potatomine',
  'cherrybomb', 'jalapeno', 'repeater', 'chomper', 'threepeater',
];

export const PLANTS = {
  sunflower:   { name: '向日葵',   cost: 50,  cd: 7.5,  hp: 300,  produce: 25, period: 20, firstAt: 6 },
  peashooter:  { name: '豌豆射手', cost: 100, cd: 7.5,  hp: 300,  period: 1.5, dmg: 20 },
  wallnut:     { name: '坚果',     cost: 50,  cd: 30,   hp: 4000 },
  snowpea:     { name: '寒冰射手', cost: 175, cd: 7.5,  hp: 300,  period: 1.5, dmg: 20 },
  potatomine:  { name: '土豆雷',   cost: 25,  cd: 30,   hp: 300,  armTime: 14, dmg: 1800 },
  cherrybomb:  { name: '樱桃炸弹', cost: 150, cd: 50,   hp: 300,  fuse: 1.0, dmg: 1800 },
  jalapeno:    { name: '火爆辣椒', cost: 150, cd: 50,   hp: 300,  fuse: 1.2, dmg: 1800 },
  repeater:    { name: '双发射手', cost: 200, cd: 7.5,  hp: 300,  period: 1.5, dmg: 20, shots: 2 },
  chomper:     { name: '大嘴花',   cost: 150, cd: 7.5,  hp: 300,  digest: 42, range: 1.6 },
  threepeater: { name: '三行射手', cost: 325, cd: 7.5,  hp: 300,  period: 1.6, dmg: 20 },
};

export const ZOMBIES = {
  // 网页版下调过血量（原版普通 270）：首版反馈「血条太厚」
  normal:    { name: '普通僵尸', hp: 180, speed: 22 },
  cone:      { name: '路障僵尸', hp: 180, armor: 260,  speed: 22 },
  bucket:    { name: '铁桶僵尸', hp: 180, armor: 700,  speed: 22 },
  newspaper: { name: '报纸僵尸', hp: 180, armor: 120,  speed: 22, rageSpeed: 46 },
  flag:      { name: '旗帜僵尸', hp: 180, speed: 30 },
};

/* 波次：types 为 [类型, 数量]，gap 为波内出怪间隔；flag 波显示「一大波僵尸」横幅 */
export const LEVELS = [
  {
    name: '1-1 初来乍到',
    waves: [
      { types: [['normal', 2]], gap: 6 },
      { types: [['normal', 2]], gap: 5 },
      { types: [['normal', 2], ['flag', 1]], gap: 4, flag: true },
    ],
  },
  {
    name: '1-2 路障来了',
    waves: [
      { types: [['normal', 3]], gap: 5 },
      { types: [['normal', 2], ['cone', 1]], gap: 4.5 },
      { types: [['normal', 2], ['cone', 2]], gap: 4 },
      { types: [['cone', 2], ['flag', 1]], gap: 3.5, flag: true },
    ],
  },
  {
    name: '1-3 报纸疯狗',
    waves: [
      { types: [['normal', 3], ['cone', 1]], gap: 4 },
      { types: [['newspaper', 2], ['normal', 2]], gap: 4 },
      { types: [['cone', 3], ['newspaper', 1]], gap: 3.5 },
      { types: [['normal', 4], ['cone', 2]], gap: 3 },
      { types: [['cone', 3], ['newspaper', 2], ['flag', 1]], gap: 2.8, flag: true },
    ],
  },
  {
    name: '1-4 铁桶压境',
    waves: [
      { types: [['normal', 3], ['cone', 2]], gap: 4 },
      { types: [['bucket', 1], ['normal', 3]], gap: 4 },
      { types: [['cone', 3], ['bucket', 1]], gap: 3.5 },
      { types: [['newspaper', 2], ['bucket', 1], ['cone', 2]], gap: 3.2 },
      { types: [['normal', 4], ['cone', 3], ['bucket', 2]], gap: 3 },
      { types: [['bucket', 3], ['cone', 3], ['flag', 1]], gap: 2.6, flag: true },
    ],
  },
  {
    name: '1-5 终局一波',
    waves: [
      { types: [['normal', 4], ['cone', 2]], gap: 3.8 },
      { types: [['cone', 3], ['bucket', 2], ['newspaper', 1]], gap: 3.4 },
      { types: [['normal', 5], ['cone', 3]], gap: 3 },
      { types: [['bucket', 3], ['newspaper', 3]], gap: 3 },
      { types: [['cone', 4], ['bucket', 2], ['flag', 1]], gap: 2.6, flag: true },
      { types: [['normal', 4], ['cone', 4], ['bucket', 3]], gap: 2.4 },
      { types: [['bucket', 4], ['cone', 4], ['newspaper', 3], ['flag', 2]], gap: 2.2, flag: true },
    ],
  },
];

/* 音频映射：事件名 → assets/audio/ 下文件（只登记实际用到的） */
export const SFX = {
  plant: 'readysetplant.mp3',
  shoot: 'bowling.mp3',
  collect: 'points.mp3',
  chomp: 'chomp.mp3',
  explosion: 'explosion.mp3',
  groan: 'groan3.mp3',
  mower: 'lawnmower.mp3',
  win: 'winmusic.mp3',
  lose: 'losemusic.mp3',
  wave: 'hugewave.mp3',
  bgm: 'pvzs.mp3',
};
