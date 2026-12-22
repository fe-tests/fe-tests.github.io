/* 3D 四驱越野拉力（offroad-rally-3d）· js/audio.js —— WebAudio 合成音效（零文件）
 * 引擎 = 锯齿波 + 低通（频率随转速）+ 带通噪声层；过门 blip / 倒计时 beep / 完赛和弦。
 * 约束：所有节点在首次用户手势后创建（ensure）；visibility 隐藏时 mute；总增益 ≤ 0.3。 */

export function createAudio() {
  let ctx = null, master = null;
  let engOsc = null, engFilter = null, engGain = null, noiseGain = null;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.3;
    master.connect(ctx.destination);

    engOsc = ctx.createOscillator();
    engOsc.type = 'sawtooth';
    engOsc.frequency.value = 55;
    engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 260;
    engGain = ctx.createGain();
    engGain.gain.value = 0;
    engOsc.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(master);
    engOsc.start();

    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 520;
    bp.Q.value = 0.7;
    noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noise.connect(bp);
    bp.connect(noiseGain);
    noiseGain.connect(master);
    noise.start();
    return true;
  }

  /** 引擎声随速比/油门连续更新（setTargetAtTime 平滑，避免拉链声） */
  function setEngine(speedRatio, throttle) {
    if (!ctx) return;
    const r = Math.min(1, Math.max(0, speedRatio));
    const t = ctx.currentTime;
    engOsc.frequency.setTargetAtTime(52 + r * 132 + Math.max(0, throttle) * 16, t, 0.06);
    engFilter.frequency.setTargetAtTime(220 + r * 980, t, 0.08);
    engGain.gain.setTargetAtTime(0.045 + r * 0.1, t, 0.09);
    noiseGain.gain.setTargetAtTime(r * 0.03, t, 0.12);
  }

  function blip(freq, dur = 0.09, type = 'sine', vol = 0.25, delay = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  return {
    ensure,
    setEngine,
    gate() { blip(1180, 0.07, 'square', 0.16); },
    beep(n) { blip(n >= 3 ? 440 : n === 2 ? 523 : 659, 0.12, 'sine', 0.3); },
    go() { blip(880, 0.34, 'sine', 0.32); },
    lap() { blip(660, 0.1, 'triangle', 0.26); blip(990, 0.14, 'triangle', 0.22, 0.1); },
    finish() { blip(523, 0.5, 'triangle', 0.26); blip(659, 0.5, 'triangle', 0.24, 0.12); blip(784, 0.62, 'triangle', 0.24, 0.24); },
    mute(on) { if (ctx) master.gain.setTargetAtTime(on ? 0 : 0.3, ctx.currentTime, 0.05); },
    get ready() { return !!ctx; },
  };
}