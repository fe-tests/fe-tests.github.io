/**
 * 天龙八部 · 像素江湖（tianlong-rpg）· 游戏数据
 * 角色成长 / 招式 / 物品 / 装备 / 敌人 / 遇敌表 —— 纯数据，Node 可 import（供 selftest）。
 * 数值即审阅入口：改平衡只动这里。
 *
 * 考据说明：人名/招式名凭原著记忆暂定（标 ※ 处待对照原著修订），
 * 修订只改本文件与 story.js / maps.js 的字符串，不动逻辑。见 docs/design.md「考据清单」。
 */

/* ------------------------------ 角色 ------------------------------ */

export const CHARS = {
  duanyu: {
    name: '段誉', title: '大理世子', color: '#6fb7d9',
    desc: '无意得北冥神功，六脉神剑施若无形',
    base: { hp: 46, mp: 30, atk: 9, def: 7 },
    growth: { hp: 7, mp: 6, atk: 2.2, def: 1.6 },
    skills: ['bmsg', 'lmsj', 'lbwb'],
  },
  xuzhu: {
    name: '虚竹', title: '少林僧人', color: '#e0b98a',
    desc: '身承无崖子※七十年功力，厚重沉稳',
    base: { hp: 58, mp: 22, atk: 8, def: 9 },
    growth: { hp: 9, mp: 4.5, atk: 1.8, def: 2.2 },
    skills: ['yjj', 'tszms', 'rlsz'],
  },
  qiaofeng: {
    name: '乔峰', title: '丐帮帮主', color: '#d9704f',
    desc: '降龙十八掌刚猛无俦，义薄云天',
    base: { hp: 52, mp: 24, atk: 11, def: 7 },
    growth: { hp: 8, mp: 5, atk: 2.6, def: 1.5 },
    skills: ['jl18', 'lxdt', 'jlzt'],
  },
};
export const CHAR_IDS = ['duanyu', 'xuzhu', 'qiaofeng'];
export const MAX_LV = 20;

/* ------------------------------ 招式 ------------------------------
 * kind: dmg 单体倍率 | multi 多段(hits×power) | drain 伤害并回蓝 | heal 回血
 *       buffAtk 加攻 | dodge 闪避 | lv 解锁等级
 */
export const SKILLS = {
  bmsg: { name: '北冥神功※', mp: 6, kind: 'drain', power: 1.0, lv: 3, desc: '吸人内力补己身：造成伤害并回复半数' },
  lmsj: { name: '六脉神剑※', mp: 10, kind: 'multi', power: 0.75, hits: 3, lv: 7, desc: '六脉齐发，三道剑气连击' },
  lbwb: { name: '凌波微步※', mp: 8, kind: 'dodge', power: 0.4, turns: 2, lv: 12, desc: '身法鬼魅，两回合内四成闪避' },
  yjj: { name: '易筋经※', mp: 8, kind: 'heal', power: 0.45, lv: 3, desc: '行功疗伤，回复近半气血' },
  tszms: { name: '天山折梅手※', mp: 10, kind: 'multi', power: 0.8, hits: 2, lv: 7, desc: '折梅拈花，两式连环' },
  rlsz: { name: '如来神掌※', mp: 14, kind: 'dmg', power: 2.0, lv: 12, desc: '掌势浩荡，单体重击' },
  jl18: { name: '降龙十八掌', mp: 10, kind: 'dmg', power: 2.2, lv: 3, desc: '刚猛掌法，单体重击' },
  lxdt: { name: '龙行大海※', mp: 12, kind: 'multi', power: 1.05, hits: 2, lv: 7, desc: '掌势如龙翻海，两连击' },
  jlzt: { name: '见龙在田※', mp: 8, kind: 'buffAtk', power: 0.5, turns: 3, lv: 12, desc: '气势攀升，三回合攻势增强五成' },
};

/* ------------------------------ 物品 ------------------------------
 * hp / mp 字段：回复量（有哪个回哪个）。
 */
export const ITEMS = {
  jinc: { name: '金创散', hp: 60, price: 40, desc: '回复 60 气血' },
  ningqi: { name: '凝气丹', mp: 30, price: 50, desc: '回复 30 内力' },
  huihun: { name: '九转回魂丹', hp: 130, mp: 60, price: 160, desc: '回复 130 气血与 60 内力' },
};
export const ITEM_IDS = Object.keys(ITEMS);

/* ------------------------------ 装备 ------------------------------
 * 三槽各三阶；equip 存阶序（-1 = 未装备），买高阶自动替换（旧的不退）。
 */
export const SLOTS = ['weapon', 'armor', 'boots'];
export const SLOT_NAMES = { weapon: '兵器', armor: '衣物', boots: '靴履' };
export const EQUIP = {
  weapon: [
    { name: '朴刀', atk: 3, price: 60 },
    { name: '铁剑', atk: 7, price: 200 },
    { name: '玄铁重剑※', atk: 13, price: 520 },
  ],
  armor: [
    { name: '布衣', def: 3, price: 50 },
    { name: '皮甲', def: 7, price: 190 },
    { name: '锁子甲', def: 13, price: 500 },
  ],
  boots: [
    { name: '草鞋', hp: 15, price: 45 },
    { name: '布靴', hp: 35, price: 170 },
    { name: '马靴', hp: 70, price: 460 },
  ],
};

/* ------------------------------ 敌人 ------------------------------
 * sprite 取 sprites.js 的通用侧身矩阵 + 调色板换色；boss 战时放大绘制。
 * skill: 30% 概率使用（power 倍率）。
 */
export const ENEMIES = {
  // 第一章 · 无量山
  shanzel: { name: '山贼', sprite: 'bandit', pal: 'brown', hp: 34, atk: 9, def: 3, exp: 12, gold: 9 },
  epu: { name: '恶仆', sprite: 'bandit', pal: 'green', hp: 40, atk: 10, def: 4, exp: 14, gold: 11 },
  dyq: { name: '段延庆※', sprite: 'guard', pal: 'purple', hp: 95, atk: 14, def: 6, exp: 60, gold: 50, boss: true, skill: { name: '阴损刀法', power: 1.5 } },
  // 第二章 · 少林
  eseng: { name: '恶僧', sprite: 'monk', pal: 'dark', hp: 60, atk: 16, def: 7, exp: 26, gold: 20 },
  xiongnu: { name: '凶仆', sprite: 'bandit', pal: 'red', hp: 52, atk: 15, def: 6, exp: 22, gold: 17 },
  xuanKu: { name: '玄苦※', sprite: 'monk', pal: 'gold', hp: 155, atk: 21, def: 10, exp: 110, gold: 90, boss: true, skill: { name: '降魔杖法', power: 1.5 } },
  // 第三章 · 聚贤庄
  hakye: { name: '豪客', sprite: 'hero', pal: 'blue', hp: 85, atk: 24, def: 11, exp: 42, gold: 32 },
  zhuangding: { name: '庄丁', sprite: 'bandit', pal: 'gray', hp: 70, atk: 22, def: 9, exp: 36, gold: 27 },
  murongfu: { name: '慕容复※', sprite: 'hero', pal: 'white', hp: 215, atk: 28, def: 14, exp: 180, gold: 150, boss: true, skill: { name: '以彼之道※', power: 1.6 } },
  // 第四章 · 曼陀山庄
  xixiabing: { name: '西夏兵', sprite: 'soldier', pal: 'steel', hp: 110, atk: 30, def: 14, exp: 60, gold: 45 },
  mantuo: { name: '曼陀庄丁', sprite: 'hero', pal: 'pink', hp: 95, atk: 28, def: 12, exp: 52, gold: 40 },
  liqiaoshui: { name: '李秋水※', sprite: 'hero', pal: 'violet', hp: 285, atk: 35, def: 17, exp: 260, gold: 220, boss: true, skill: { name: '寒袖功', power: 1.6 } },
  // 第五章 · 少室山
  liaobing: { name: '辽军', sprite: 'soldier', pal: 'black', hp: 140, atk: 36, def: 17, exp: 85, gold: 60 },
  jiachen: { name: '慕容家臣', sprite: 'hero', pal: 'navy', hp: 125, atk: 34, def: 15, exp: 75, gold: 55 },
  murongbo: { name: '慕容博※', sprite: 'guard', pal: 'gold', hp: 430, atk: 44, def: 21, exp: 500, gold: 400, boss: true, skill: { name: '斗转星移', power: 1.7 } },
};

/* ------------------------------ 遇敌表 ------------------------------
 * 每章两张野怪 + 一个 Boss；min~max = 两次遇敌的步数间隔。
 */
export const WILD = [
  { pool: ['shanzel', 'epu'], min: 4, max: 8 },
  { pool: ['eseng', 'xiongnu'], min: 4, max: 8 },
  { pool: ['hakye', 'zhuangding'], min: 4, max: 8 },
  { pool: ['xixiabing', 'mantuo'], min: 4, max: 8 },
  { pool: ['liaobing', 'jiachen'], min: 4, max: 8 },
];

/* ------------------------------ 章节元数据 ------------------------------ */
export const CHAPTER_NAMES = [
  '第一章 · 大理无量山',
  '第二章 · 宋山少林',
  '第三章 · 聚贤庄',
  '第四章 · 曼陀山庄',
  '第五章 · 少室山',
];

/* 升级所需经验：need(lv) = round(5 · lv^1.5)，单调递增（selftest 校验） */
export function expNeed(lv) {
  return Math.round(5 * Math.pow(lv, 1.5));
}

/* 伤害公式（纯函数）：max(1, round((atk·mult − def·0.6) · rand(0.9,1.1)))，暴击 ×1.5 */
export function calcDamage(atk, def, mult, rand) {
  const base = atk * mult - def * 0.6;
  return Math.max(1, Math.round(base * (0.9 + rand() * 0.2)));
}
export const CRIT_CHANCE = 0.10;
export const CRIT_MULT = 1.5;
export const FLEE_CHANCE = 0.6;