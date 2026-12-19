/* 植物大战僵尸（pvz）· 入口模块：装配 state/engine/renderer/audio/input/ui 并启动主循环
 * ES module 需经 node server.js 以 HTTP 访问；固定步长 1/60，累加器夹帧。 */

import { createState } from './state.js';
import { createRenderer } from './render.js';
import { createSprites } from './sprites.js';
import { createAudio } from './audio.js';
import { bindInput } from './input.js';
import { createUI } from './ui.js';

const STEP = 1 / 60;
const STEP_MAX = 0.1;

const root = document.getElementById('stage');
const canvas = document.getElementById('game');
const state = createState();
const sprites = createSprites();
const renderer = createRenderer(canvas, sprites);
const audio = createAudio();
audio.setMuted(state.muted);

function toggleMute() {
  state.setMuted(!state.muted);
  audio.setMuted(state.muted);
}

const ui = createUI(root, state, { audio, toggleMute });
bindInput(canvas, state, { audio, renderer, toggleMute });
window.addEventListener('resize', () => renderer.resize());

// 调试/自检钩子：headless.mjs 用它断言状态；浏览器里无副作用
window.__PVZ = { state, renderer, ui };

sprites.load().then(() => renderer.resize());

let last = performance.now();
let acc = 0;
function frame(now) {
  const frameDt = Math.min(STEP_MAX, (now - last) / 1000);
  last = now;
  acc += frameDt;
  while (acc >= STEP) {
    state.update(STEP);
    acc -= STEP;
  }
  // 消费引擎事件：音效 / 横幅 / 震屏
  const s = state.engine?.s;
  if (s) {
    for (const ev of state.engine.drainEvents()) {
      if (ev.kind === 'sfx') audio.play(ev.name);
      else if (ev.kind === 'banner') renderer.banner(ev.text);
      else if (ev.kind === 'shake') renderer.shake(ev.mag);
    }
  }
  renderer.draw(state, frameDt);
  ui.sync();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);