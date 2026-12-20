/* 西游记·筋斗云飞行器（xiyouji-flyer）· 渲染层：Canvas 2D
 * 逻辑画布恒为 2970×2100 单位（layout.PAGE）；屏幕模式按容器等比缩放 × devicePixelRatio，
 * 打印模式（beforeprint / ?print=1 的打印动作）位图直接设为 2970×2100 ≈ 254dpi。 */

import { PAGE } from './layout.js';
import { drawBoard } from './art.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const box = document.createElement('div');
    box.className = 'box fail';
    box.textContent = '此浏览器不支持 Canvas 2D，无法绘制棋盘。请改用 Chrome / Edge / Safari / Firefox 打开。';
    canvas.replaceWith(box);
    return { draw() {}, setPrintResolution() {} };
  }
  let printRes = false;
  let lastState = null;

  function fit() {
    if (printRes) return; // 打印位图固定，CSS 由 @media print 接管
    const stage = canvas.parentElement;
    const dpr = window.devicePixelRatio || 1;
    const aw = stage.clientWidth - 16;
    const ah = stage.clientHeight - 16;
    if (aw <= 0 || ah <= 0) return;
    const scale = Math.min(aw / PAGE.w, ah / PAGE.h);
    const cssW = Math.floor(PAGE.w * scale);
    const cssH = Math.floor(PAGE.h * scale);
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
  }

  function draw(state) {
    lastState = state;
    if (printRes) {
      if (canvas.width !== PAGE.w || canvas.height !== PAGE.h) {
        canvas.width = PAGE.w;
        canvas.height = PAGE.h;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    } else {
      const k = canvas.width / PAGE.w; // 位图已按容器缩放，等比映射到逻辑单位
      ctx.setTransform(k, 0, 0, k, 0, 0);
    }
    ctx.clearRect(0, 0, PAGE.w, PAGE.h);
    drawBoard(ctx, state);
  }

  function setPrintResolution(on) {
    printRes = on;
    if (on) {
      canvas.width = PAGE.w;
      canvas.height = PAGE.h;
      canvas.style.width = '297mm';
      canvas.style.height = '210mm';
      // 改 bitmap 尺寸会清空画布，打印快照不等下一帧 rAF：同步重绘，否则打印空白
      if (lastState) draw(lastState);
    } else {
      canvas.style.width = '';
      canvas.style.height = '';
      fit();
    }
  }

  window.addEventListener('resize', fit);
  fit();
  return { draw, fit, setPrintResolution };
}
