/* 植物大战僵尸（pvz）· 音频：mp3 音效 + BGM，首次用户手势解锁 autoplay */

import { SFX } from './config.js';

export function createAudio() {
  const pools = {};   // name → HTMLAudio[]（多通道防重叠截断）
  let muted = false;
  let unlocked = false;
  let bgm = null;

  function pool(name) {
    if (!pools[name]) {
      pools[name] = [0, 1, 2].map(() => {
        const a = new Audio(`./assets/audio/${SFX[name]}`);
        a.preload = 'auto';
        return a;
      });
    }
    return pools[name];
  }
  function play(name, vol = 0.5) {
    if (muted || !SFX[name]) return;
    const list = pool(name);
    const a = list.find((x) => x.paused || x.ended) || list[0];
    a.currentTime = 0;
    a.volume = vol;
    a.play().catch(() => {});
  }
  function startBgm() {
    if (bgm || muted || !SFX.bgm) return;
    bgm = new Audio(`./assets/audio/${SFX.bgm}`);
    bgm.loop = true;
    bgm.volume = 0.35;
    bgm.play().catch(() => {});
  }
  function stopBgm() { if (bgm) { bgm.pause(); bgm = null; } }
  function setMuted(m) {
    muted = m;
    if (m) stopBgm(); else startBgm();
  }
  // 首次指针/键盘手势时调用：解锁 AudioContext 并起 BGM
  function unlock() {
    if (unlocked) return;
    unlocked = true;
    if (!muted) startBgm();
  }
  return { play, unlock, setMuted, startBgm, stopBgm };
}