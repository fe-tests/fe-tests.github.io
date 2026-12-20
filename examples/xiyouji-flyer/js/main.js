/* 西游记·筋斗云飞行器（xiyouji-flyer）· 入口模块：装配各模块并启动
 * ES module 需经 node server.js 以 HTTP 访问；?print=1 只渲染满屏棋盘（打印预览形态）。 */

import { createState } from './state.js';
import { createRenderer } from './render.js';
import { createUI } from './ui.js';
import { bindInput } from './input.js';

if (new URLSearchParams(location.search).has('print')) {
  document.body.classList.add('print-mode');
}

const state = createState();
const renderer = createRenderer(document.getElementById('board'));
const ui = createUI(state);
bindInput(document, state, ui);

// 打印：位图切到 2970×2100（≈254dpi），@media print 负责 297×210mm 满版；打完恢复屏幕尺寸
window.addEventListener('beforeprint', () => renderer.setPrintResolution(true));
window.addEventListener('afterprint', () => renderer.setPrintResolution(false));

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); // 固定上限，切后台回来不爆步长
  last = now;
  state.update(dt);
  renderer.draw(state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);