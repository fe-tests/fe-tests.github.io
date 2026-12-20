/* 西游记·筋斗云飞行器（xiyouji-flyer）· 棋盘几何：10×10 蛇形路径 + A4 满版映射（纯逻辑，渲染与打印共用）
 * 单位 = 0.1mm：A4 横向一页 = 2970 × 2100 单位；节点 1 在左下、底行左→右、奇数行右→左、节点 100 在左上（西天）。 */

export const PAGE = { w: 2970, h: 2100 };
export const BANNER = { x: 60, y: 56, w: 2850, h: 186 };
export const LEGEND = { x: 60, y: 1952, w: 2850, h: 92 };
export const BOARD = { x: 60, y: 268, w: 2850, h: 1656 }; // 268+1656=1924，与图例留 28 单位间隙
export const COLS = 10;
export const ROWS = 10;
export const CELL = { w: BOARD.w / COLS, h: BOARD.h / ROWS }; // 285 × 165.6
const GAP = 12;

/* 节点 n(1..100) → 瓦片矩形 {x,y,w,h,cx,cy}（页面单位） */
export function tileRect(n) {
  const idx = n - 1;
  const row = Math.floor(idx / COLS); // 0 = 底行
  const col = row % 2 === 0 ? idx % COLS : COLS - 1 - (idx % COLS);
  const x = BOARD.x + col * CELL.w + GAP / 2;
  const y = BOARD.y + BOARD.h - (row + 1) * CELL.h + GAP / 2;
  const w = CELL.w - GAP;
  const h = CELL.h - GAP;
  return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
}

/* 显示位置 p（可为小数，动画插值用）→ 云路上的坐标：相邻瓦片中心线性插值 */
export function pathPoint(p) {
  const lo = Math.max(1, Math.min(100, Math.floor(p)));
  const hi = Math.max(1, Math.min(100, Math.ceil(p)));
  const t = p - lo;
  const a = tileRect(lo), b = tileRect(hi);
  return { x: a.cx + (b.cx - a.cx) * t, y: a.cy + (b.cy - a.cy) * t };
}