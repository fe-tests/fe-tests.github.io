/* 西游记·筋斗云飞行器（xiyouji-flyer）· 程序化画面：天空/祥云/边框/云路/节点瓦片/图例/棋子
 * 全部 Canvas 绘制 + emoji 图标，零图片素材；逻辑画布恒为 2970×2100 单位（0.1mm），打印与屏幕共用。 */

import { PAGE, BANNER, LEGEND, tileRect, pathPoint } from './layout.js';
import { EFFECT_INFO } from './state.js';
import { NODES } from './nodes.js';

const FONT = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif';

const C = {
  ink: '#5B4632', sub: '#8A7358', gold: '#C9963C', frame: '#C9A05A', frame2: '#DCC08C',
  skyTop: '#FFE3A6', skyMid: '#FFF6E2', skyBot: '#D9EDFB',
  paper: 'rgba(255,252,242,.82)', tile: '#FFFCF2', tileEdge: '#D8C9A8',
  gain: '#E0A93E', boost: '#54B4E6', drag: '#E58A55', rps: '#9C72D0', again: '#2E9E9B', rest: '#71B978', plain: '#B9A57F',
};
const RING = { gain: C.gain, boost: C.boost, drag: C.drag, rps: C.rps, again: C.again, rest: C.rest, plain: C.plain };

/* 节点图标：按 title+text 关键词匹配，首个命中生效；未命中走兜底 */
const ICONS = [
  ['石猴|仙石|千岁', '🐵'], ['飘洋|访道', '⛵'], ['菩提|七十二变', '📚'], ['龙宫|金箍棒|定海', '🐉'],
  ['地府|森罗|生死', '💀'], ['天宫|蟠桃|齐天大圣|大闹', '🏯'], ['五行山|压五百年', '⛰️'],
  ['金蝉|江流|出胎|抛江|满月', '👶'], ['寻亲|报冤|团圆', '🏮'], ['水陆|道场|揭榜', '📿'],
  ['奉旨|御弟|启程', '🐎'], ['寅将军|双叉岭', '🐯'], ['熊罴|特处士', '🐻'], ['太白|指引', '⭐'],
  ['两界山|压帖|拜师', '🐵'], ['白龙马|鹰愁涧|脚力', '🐴'], ['黑熊|袈裟', '🐻'], ['高老庄|猪刚鬲|云栈洞', '🐷'],
  ['黄风|三昧神风', '🌪️'], ['流沙河|沙僧|骷髅|卷帘', '🌊'], ['四圣试禅心|黎山老母', '🧘'],
  ['五庄观|人参果|镇元', '🌳'], ['医树|柳枝|活果树', '💧'], ['黄袍|奎木狼', '🐺'],
  ['金角|银角|莲花洞|幌金绳', '👹'], ['宝葫芦|葫芦装天|紫金红', '🏺'], ['红孩儿|圣婴|三昧真火|火云', '🔥'],
  ['善财童子|金圈', '🧒'], ['鼍龙|黑水河', '🐊'], ['求雨|呼风唤雨', '🌧️'], ['坐禅|猜牌', '🧘'],
  ['砍头|剖腹', '🪓'], ['乌巢|多心经', '📖'], ['灵感大王|金鱼|童男玉女', '🐟'],
  ['冰裂|落水', '🧊'], ['老鼋|驮渡|沉水', '🐢'], ['金兜|青牛|金刚琢', '🐂'],
  ['子母河|胎气', '🤰'], ['女王|招婿', '👸'], ['都坑宫|落胎泉|解阳山', '⛲'],
  ['蝎子|琵琶洞|毒敌', '🦂'], ['昴日|公鸡', '🐓'], ['火焰山|芭蕉|铁扇', '🔥'], ['牛王|牛魔', '🐂'],
  ['扫塔|舍利|金光寺|祭赛', '🕌'], ['九头虫|毕方', '🐦'], ['荆棘岭|树精|木仙庵|柏松竹梅', '🌲'],
  ['黄眉|小雷音|金铙|人种袋|后天袋', '⛈️'], ['蟒蛇|七绝|稀柿', '🐍'], ['猪力|拱开', '🐷'],
  ['金圣宫|赛太岁|朱紫|金铃', '🔔'], ['豹子精|隐雾山|分尸', '🐆'], ['六耳|真假|杨老汉|冒名', '🐒'],
  ['青毛狮子|大大王|狮驼', '🦁'], ['白象|六牙', '🐘'], ['大鹏|金翅', '🦅'],
  ['白鹿|比丘|心肝|小鹿童', '🦌'], ['灭法国|和尚头', '✂️'], ['梳发|感化王后', '💇'],
  ['玉华州|偷兵|兵刃', '⚔️'], ['九灵|元圣|狻猊|竹节山', '🦁'], ['金平府|犀牛|酥金|布金禅寺|燃灯|元宵', '🦏'],
  ['天竺|玉兔|太阴|真公主', '🐰'], ['绣球|假公主|驸马', '🎀'], ['寇员外|铜台|入狱|冤', '⚖️'],
  ['还魂|地藏', '👻'], ['黄铃|拖地鬼|摄魂', '🕯️'], ['剥皮|六丁山|刘伯郎|白面狐狸', '🦊'],
  ['老鼠精|无底洞|金鼻|托塔', '🐭'], ['智渊|洪水洞|木叉', '🐗'], ['无字真经|无字经', '📜'],
  ['凌云渡|法船|接引', '⛵'], ['五圣朝元|大雷音|见佛', '🙏'], ['晒经', '☀️'],
  ['东归|谢恩|宝象国', '🏰'], ['迎经|欢庆', '🎉'], ['五圣成真|功成行满|圆满', '🏆'],
];
const FALLBACK = [
  ['山|岭|峰|崖', '⛰️'], ['河|江|泉|涧|渡|海|水', '🌊'], ['洞', '🕳️'],
  ['国|城|府|县|州|宫|寺|观|院|塔', '🏯'], ['妖|魔|怪|精', '👹'], ['佛|如来|菩萨|金仙', '🙏'], ['经', '📜'],
];
function iconFor(node) {
  const hay = node.title + node.text;
  for (const [kw, ic] of ICONS) if (kw.split('|').some((k) => hay.includes(k))) return ic;
  for (const [kw, ic] of FALLBACK) if (kw.split('|').some((k) => hay.includes(k))) return ic;
  return '☁️';
}

/* 场景剪影关键词 → 六类小景（画在 emoji 后，alpha 压低不抢戏） */
const SCENES = [
  ['火|焰|烧|焚', 'flame'], ['河|江|泉|涧|浪|渡|海|水', 'wave'], ['山|岭|峰|崖', 'peak'],
  ['宫|殿|雷音|灵霄|佛|如来|菩萨|金光|舍利|塔|朝元|成真|灵山', 'ray'],
  ['洞', 'cave'], ['国|城|府|县|州|观|院|寺', 'castle'],
];
function sceneFor(node) {
  const hay = node.title + node.text;
  for (const [kw, sc] of SCENES) if (kw.split('|').some((k) => hay.includes(k))) return sc;
  return null;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function cloud(ctx, x, y, s, a) {
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = '#FFFFFF';
  for (const [dx, dy, rx, ry] of [[0, 0, 90, 34], [-62, 8, 55, 24], [64, 6, 58, 26], [-8, -22, 48, 26]]) {
    ctx.beginPath();
    ctx.ellipse(x + dx * s, y + dy * s, rx * s, ry * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

const CLOUDS = [
  [320, 520, 1.1, 0.3], [1220, 430, 0.8, 0.22], [2220, 560, 1.2, 0.28],
  [720, 1100, 0.9, 0.2], [1720, 980, 1.1, 0.24], [2620, 1200, 0.8, 0.2],
  [420, 1760, 1.0, 0.26], [1470, 1810, 0.85, 0.22], [2470, 1730, 1.05, 0.24],
];

function drawScene(ctx, type, cx, cy) {
  ctx.save();
  ctx.globalAlpha = 0.5;
  if (type === 'flame') {
    for (const [dx, s, col] of [[-26, 0.8, '#F2A65A'], [0, 1.1, '#E86A3A'], [26, 0.8, '#F2A65A']]) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(cx + dx, cy + 16 * s);
      ctx.quadraticCurveTo(cx + dx - 14 * s, cy - 4 * s, cx + dx, cy - 22 * s);
      ctx.quadraticCurveTo(cx + dx + 14 * s, cy - 4 * s, cx + dx, cy + 16 * s);
      ctx.fill();
    }
    ctx.fillStyle = '#FFD98A';
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'wave') {
    ctx.strokeStyle = '#6FB4DC';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const dy of [-6, 8]) {
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const x = cx - 44 + i * 22;
        const y = cy + dy + (i % 2 === 0 ? -6 : 6);
        i === 0 ? ctx.moveTo(x, y) : ctx.quadraticCurveTo(x - 11, cy + dy + (i % 2 === 0 ? 6 : -6), x, y);
      }
      ctx.stroke();
    }
  } else if (type === 'peak') {
    ctx.fillStyle = '#9FB4C8';
    for (const [dx, w, h] of [[-30, 34, 30], [4, 44, 42], [36, 30, 26]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx - w / 2, cy + 18);
      ctx.lineTo(cx + dx, cy + 18 - h);
      ctx.lineTo(cx + dx + w / 2, cy + 18);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(cx + 4 - 10, cy + 18 - 32);
    ctx.lineTo(cx + 4, cy + 18 - 42);
    ctx.lineTo(cx + 4 + 10, cy + 18 - 32);
    ctx.closePath();
    ctx.fill();
  } else if (type === 'ray') {
    ctx.strokeStyle = '#E8B23A';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16);
      ctx.lineTo(cx + Math.cos(a) * 30, cy + Math.sin(a) * 30);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFD98A';
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'cave') {
    ctx.fillStyle = '#8A7358';
    ctx.beginPath();
    ctx.arc(cx, cy + 6, 26, Math.PI, 0);
    ctx.rect(cx - 26, cy + 6, 52, 14);
    ctx.fill();
    ctx.fillStyle = '#4A3B2A';
    ctx.beginPath();
    ctx.arc(cx, cy + 8, 16, Math.PI, 0);
    ctx.rect(cx - 16, cy + 8, 32, 12);
    ctx.fill();
  } else if (type === 'castle') {
    ctx.fillStyle = '#B99868';
    ctx.fillRect(cx - 40, cy - 2, 80, 22);
    for (const dx of [-40, -14, 12]) ctx.fillRect(cx + dx, cy - 14, 14, 14);
    ctx.fillStyle = '#6B5236';
    ctx.beginPath();
    ctx.arc(cx, cy + 20, 12, Math.PI, 0);
    ctx.rect(cx - 12, cy + 8, 24, 12);
    ctx.fill();
  }
  ctx.restore();
}

function drawTile(ctx, node, opts = {}) {
  const r = tileRect(node.id);
  const { x, y, w, h, cx } = r;
  const kind = node.kind === 'special' ? node.effect.type : 'plain';
  const ring = RING[kind];

  if (node.id === 100) { // 终点灵山金光
    const g = ctx.createRadialGradient(cx, r.cy, 10, cx, r.cy, 190);
    g.addColorStop(0, 'rgba(255,208,110,.55)');
    g.addColorStop(1, 'rgba(255,208,110,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 190, r.cy - 190, 380, 380);
  }

  ctx.save(); // 瓦片底 + 效果色圈
  ctx.shadowColor = 'rgba(90,60,20,.16)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 4;
  rr(ctx, x, y, w, h, 24);
  ctx.fillStyle = C.tile;
  ctx.fill();
  ctx.restore();
  rr(ctx, x, y, w, h, 24);
  ctx.strokeStyle = ring;
  ctx.lineWidth = kind === 'plain' ? 4 : 7;
  ctx.stroke();

  const sc = sceneFor(node); // 场景剪影
  if (sc) drawScene(ctx, sc, cx, y + 56);

  ctx.textAlign = 'center'; // 节点 emoji
  ctx.textBaseline = 'middle';
  ctx.font = `52px ${FONT}`;
  ctx.fillText(iconFor(node), cx, y + h * 0.44);

  ctx.beginPath(); // 编号徽章
  ctx.arc(x + 30, y + 30, 23, 0, Math.PI * 2);
  ctx.fillStyle = ring;
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `bold 25px ${FONT}`;
  ctx.fillText(String(node.id), x + 30, y + 32);

  if (kind === 'rps' || kind === 'again') { // 猜拳 / 再掷角标
    ctx.beginPath();
    ctx.arc(x + w - 28, y + 28, 17, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = C[kind];
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.font = `20px ${FONT}`;
    ctx.fillStyle = C[kind];
    ctx.fillText(kind === 'rps' ? '✊' : '🎲', x + w - 28, y + 30);
  }

  if (kind === 'boost' || kind === 'drag') { // 前进/后退角标：纯符号幅度，彩打灰打都靠形状+数字认
    rr(ctx, x + w - 106, y + 12, 92, 36, 18);
    ctx.fillStyle = ring;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText(kind === 'boost' ? `+${node.effect.move}` : `−${-node.effect.move}`, x + w - 60, y + 31);
  }

  const title = node.title; // 标题（按字数缩号）
  const len = title.length;
  ctx.font = `bold ${len <= 4 ? 29 : len === 5 ? 26 : len === 6 ? 23 : 20}px ${FONT}`;
  ctx.fillStyle = C.ink;
  ctx.fillText(title, cx, y + h - 24);

  if (node.id === 1 || node.id === 100) { // 起 / 终 角标
    const label = node.id === 1 ? '起' : '终';
    const px = node.id === 1 ? x + w - 62 : x + w - 62;
    const py = node.id === 1 ? y + h - 40 : y + 10;
    rr(ctx, px, py, 50, 30, 15);
    ctx.fillStyle = node.id === 1 ? '#7FA65A' : C.gold;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold 21px ${FONT}`;
    ctx.fillText(label, px + 25, py + 16);
  }
  if (opts.startTag) {
    ctx.font = `22px ${FONT}`;
    ctx.fillStyle = C.sub;
    ctx.fillText('东土', x + 34, y + h - 22);
  }
}

function drawTrail(ctx) {
  ctx.save(); // 云路：节点中心间圆点虚线
  ctx.strokeStyle = 'rgba(150,110,60,.42)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.setLineDash([4, 26]);
  ctx.beginPath();
  for (let n = 1; n <= 100; n++) {
    const p = tileRect(n);
    n === 1 ? ctx.moveTo(p.cx, p.cy) : ctx.lineTo(p.cx, p.cy);
  }
  ctx.stroke();
  ctx.restore();
}

function drawToken(ctx, x, y, player) {
  ctx.save();
  ctx.fillStyle = 'rgba(90,60,20,.18)';
  ctx.beginPath();
  ctx.ellipse(x, y + 24, 34, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = player.cloud;
  ctx.strokeStyle = player.color;
  ctx.lineWidth = 4;
  for (const [dx, dy, rx, ry] of [[-20, 4, 20, 13], [0, -4, 26, 16], [20, 4, 20, 13]]) {
    ctx.beginPath();
    ctx.ellipse(x + dx, y + dy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `30px ${FONT}`;
  ctx.fillText(player.emoji, x, y - 22);
  ctx.restore();
}

function drawTokens(ctx, state) {
  const [a, b] = state.view;
  const pa = pathPoint(a.pos), pb = pathPoint(b.pos);
  const same = Math.round(a.pos) === Math.round(b.pos);
  const oa = same ? { x: -52, y: -14 } : { x: 0, y: 16 };
  const ob = same ? { x: 52, y: 20 } : { x: 0, y: 16 };
  drawToken(ctx, pa.x + oa.x, pa.y + oa.y, state.players[0]);
  drawToken(ctx, pb.x + ob.x, pb.y + ob.y, state.players[1]);
}

function drawBanner(ctx) {
  rr(ctx, BANNER.x, BANNER.y, BANNER.w, BANNER.h, 30);
  ctx.fillStyle = C.paper;
  ctx.fill();
  ctx.strokeStyle = C.frame;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `56px ${FONT}`;
  ctx.fillText('☁️', BANNER.x + 46, BANNER.y + 78);
  ctx.font = `bold 66px ${FONT}`;
  ctx.fillStyle = C.ink;
  ctx.fillText('西游记 · 筋斗云飞行器', BANNER.x + 130, BANNER.y + 72);
  ctx.font = `31px ${FONT}`;
  ctx.fillStyle = C.sub;
  ctx.fillText('八十一难 · 百日西行 · 亲子同乐', BANNER.x + 134, BANNER.y + 142);
  ctx.textAlign = 'right';
  ctx.font = `30px ${FONT}`;
  ctx.fillText('🎲 在线掷骰 · 🖨 打印配实体骰子', BANNER.x + BANNER.w - 56, BANNER.y + 72);
  ctx.font = `26px ${FONT}`;
  ctx.fillStyle = C.sub;
  ctx.fillText('东土大唐 → 西天灵山', BANNER.x + BANNER.w - 56, BANNER.y + 138);
}

function drawLegend(ctx, players) {
  rr(ctx, LEGEND.x, LEGEND.y, LEGEND.w, LEGEND.h, 24);
  ctx.fillStyle = C.paper;
  ctx.fill();
  ctx.strokeStyle = C.frame2;
  ctx.lineWidth = 3;
  ctx.stroke();
  const items = ['gain', 'boost', 'drag', 'rps', 'again', 'rest', 'plain'].map((k) => `${EFFECT_INFO[k].icon} ${EFFECT_INFO[k].label}`);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `bold 29px ${FONT}`;
  const slot = 340; // 7 项后收窄槽宽，末项让位右端棋子
  items.forEach((t, i) => {
    ctx.fillStyle = i === items.length - 1 ? C.sub : C.ink;
    ctx.fillText(t, LEGEND.x + 40 + i * slot, LEGEND.y + LEGEND.h / 2 + 2);
  });
  // 打印版棋子：图例右端两个虚线圆，剪下即用
  const y = LEGEND.y + LEGEND.h / 2 + 4;
  players.forEach((p, i) => {
    const x = LEGEND.x + 2420 + i * 128;
    ctx.save();
    ctx.strokeStyle = C.frame2;
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.arc(x, y, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.translate(x, y + 8);
    ctx.scale(0.6, 0.6);
    ctx.translate(-x, -(y + 8));
    drawToken(ctx, x, y, p);
    ctx.restore();
  });
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillStyle = C.sub;
  ctx.fillText('✂ 剪下棋子', LEGEND.x + 2680, y + 2);
}

/* 整页绘制：2970×2100 单位（调用方负责 ctx 变换） */
export function drawBoard(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, PAGE.h); // 天空：西天金 → 米白 → 东土晨蓝
  g.addColorStop(0, C.skyTop);
  g.addColorStop(0.45, C.skyMid);
  g.addColorStop(1, C.skyBot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, PAGE.w, PAGE.h);

  const sun = ctx.createRadialGradient(430, 330, 20, 430, 330, 640); // 灵山金光（终点在左上）
  sun.addColorStop(0, 'rgba(255,214,120,.5)');
  sun.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 1100, 1000);

  for (const [x, y, s, a] of CLOUDS) cloud(ctx, x, y, s, a);

  ctx.save(); // 双线描边框
  rr(ctx, 26, 26, PAGE.w - 52, PAGE.h - 52, 44);
  ctx.strokeStyle = C.frame;
  ctx.lineWidth = 7;
  ctx.stroke();
  rr(ctx, 42, 42, PAGE.w - 84, PAGE.h - 84, 34);
  ctx.strokeStyle = C.frame2;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  drawTrail(ctx);
  for (const node of NODES) drawTile(ctx, node, { startTag: node.id === 1 });
  drawTokens(ctx, state);
  drawBanner(ctx);
  drawLegend(ctx, state.players);
}
