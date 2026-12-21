/**
 * 天龙八部 · 像素江湖（tianlong-rpg）· 音效层
 * WebAudio 程序化音效（振荡器 + 包络），零音频文件。首次手势解锁 AudioContext；
 * 静音状态由 main 持久化（localStorage）。
 */
export function createAudio(muted0) {
  let ac = null;
  let muted = !!muted0;

  function unlock() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
    }
    if (ac.state === 'suspended') ac.resume();
  }

  function tone(freq, dur, { type = 'square', gain = 0.04, slide = 0, delay = 0 } = {}) {
    if (muted || !ac || ac.state !== 'running') return;
    const t0 = ac.currentTime + delay;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  const SFX = {
    confirm: () => { tone(660, 0.07); tone(990, 0.09, { delay: 0.06 }); },
    cancel: () => tone(440, 0.09, { slide: -160 }),
    talk: () => tone(520, 0.035, { type: 'triangle', gain: 0.03 }),
    hit: () => tone(220, 0.08, { type: 'sawtooth', gain: 0.05, slide: -80 }),
    crit: () => { tone(330, 0.1, { type: 'sawtooth', gain: 0.06, slide: -120 }); tone(660, 0.08, { delay: 0.05 }); },
    hurt: () => tone(160, 0.12, { type: 'sawtooth', gain: 0.05, slide: -60 }),
    heal: () => { tone(523, 0.08, { type: 'sine' }); tone(784, 0.1, { type: 'sine', delay: 0.07 }); },
    mp: () => tone(880, 0.07, { type: 'sine', slide: 220 }),
    lvl: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, { gain: 0.04, delay: i * 0.09 })),
    coin: () => { tone(1175, 0.06, { gain: 0.035 }); tone(1568, 0.09, { gain: 0.035, delay: 0.05 }); },
    chest: () => { tone(392, 0.08); tone(523, 0.08, { delay: 0.07 }); tone(659, 0.12, { delay: 0.14 }); },
    gate: () => { tone(392, 0.1, { type: 'triangle' }); tone(587, 0.14, { type: 'triangle', delay: 0.09 }); },
    flee: () => tone(392, 0.1, { slide: 200 }),
    lose: () => { tone(330, 0.15, { type: 'triangle', slide: -100 }); tone(220, 0.2, { type: 'triangle', delay: 0.14, slide: -80 }); },
  };

  return {
    unlock,
    play(name) { const f = SFX[name]; if (f) f(); },
    toggle() { muted = !muted; return muted; },
    get muted() { return muted; },
  };
}