/* 3D 四驱越野拉力（offroad-rally-3d）· js/input.js —— 键鼠 + 移动端触控（只产出意图）
 * 键盘：WASD/方向键 油门/刹车/转向，Space 手刹，R 复位，P/Esc 暂停。
 * 触控：左半屏拖拽 = 虚拟摇杆（横向位移 → 转向），右下 油/刹 按钮（≥44px，实际 76px）。
 * 多点触控按 pointerId 映射；首次手势调 onGesture（解锁 AudioContext）。 */

export function bindInput(onGesture, onPause) {
  const intent = { throttle: 0, brake: 0, steer: 0, hand: false };
  const keys = Object.create(null);
  let resetReq = false;
  let gestured = false;

  const gesture = () => { if (!gestured) { gestured = true; onGesture && onGesture(); } };

  /* ---- 键盘 ---- */
  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    Space: 'hand',
  };
  window.addEventListener('keydown', (e) => {
    gesture();
    if (e.code === 'KeyR') { resetReq = true; return; }
    if (e.code === 'KeyP' || e.code === 'Escape') { onPause && onPause(); return; }
    const k = KEYMAP[e.code];
    if (k) { keys[k] = true; if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => {
    const k = KEYMAP[e.code];
    if (k) keys[k] = false;
  });

  /* ---- 触控 DOM：摇杆 + 油/刹 ---- */
  const joy = document.createElement('div');
  joy.className = 'orc-joy';
  joy.innerHTML = '<div class="orc-joy-knob"></div>';
  const knob = joy.firstChild;
  document.body.appendChild(joy);

  const btns = document.createElement('div');
  btns.className = 'orc-pedals';
  btns.innerHTML = '<button class="orc-pedal orc-gas" type="button" aria-label="油门">油</button>'
    + '<button class="orc-pedal orc-brake" type="button" aria-label="刹车">刹</button>';
  document.body.appendChild(btns);
  const gasBtn = btns.children[0], brakeBtn = btns.children[1];

  let joyId = null, joyX0 = 0;
  const pedal = { gas: new Set(), brake: new Set() };

  function setPedal(el, set, id, on) {
    if (on) set.add(id); else set.delete(id);
    el.classList.toggle('on', set.size > 0);
  }
  for (const [el, set] of [[gasBtn, pedal.gas], [brakeBtn, pedal.brake]]) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      gesture();
      el.setPointerCapture(e.pointerId);
      setPedal(el, set, e.pointerId, true);
    });
    const up = (e) => setPedal(el, set, e.pointerId, false);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  window.addEventListener('pointerdown', (e) => {
    gesture();
    if (joyId !== null) return;
    if (e.target.closest && e.target.closest('.orc-pedal, .orc-ui-btn, button, a')) return;
    if (e.clientX < window.innerWidth * 0.5) {
      joyId = e.pointerId;
      joyX0 = e.clientX;
      joy.style.display = 'block';
      joy.style.left = e.clientX + 'px';
      joy.style.top = e.clientY + 'px';
      knob.style.transform = 'translate(-50%,-50%)';
    }
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyId) return;
    const dx = Math.max(-64, Math.min(64, e.clientX - joyX0));
    knob.style.transform = `translate(calc(-50% + ${dx}px),-50%)`;
    intent.steerTouch = dx / 56;
  });
  const joyEnd = (e) => {
    if (e.pointerId !== joyId) return;
    joyId = null;
    intent.steerTouch = 0;
    joy.style.display = 'none';
  };
  window.addEventListener('pointerup', joyEnd);
  window.addEventListener('pointercancel', joyEnd);

  /* ---- 手柄（Gamepad API） ----
   * 标准映射：左摇杆/十字键转向 · RT 油门 · LT 刹车（低速=倒车）· RB 手刹 · X 复位 · Start 暂停。
   * 非安全上下文（局域网 http）下 navigator.getGamepads 为 undefined → 静默跳过。 */
  const AZ = 0.18;   // 摇杆死区
  const dz = (v) => (Math.abs(v) > AZ ? v : 0);
  const padPrev = { start: false, x: false };
  function pollPad() {
    if (!navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    let p = null;
    for (const q of pads) if (q && q.connected) { p = q; break; }
    if (!p) return null;
    const dpad = (p.buttons[14] && p.buttons[14].pressed ? -1 : 0) + (p.buttons[15] && p.buttons[15].pressed ? 1 : 0);
    const ly = dz(p.axes[1] || 0);
    const out = {
      steer: Math.max(-1, Math.min(1, dz(p.axes[0] || 0) + dpad)),
      throttle: Math.max(p.buttons[7] ? p.buttons[7].value : 0, ly < 0 ? -ly : 0),
      brake: Math.max(p.buttons[6] ? p.buttons[6].value : 0, ly > 0 ? ly : 0),
      hand: !!(p.buttons[5] && p.buttons[5].pressed),
    };
    if (out.steer || out.throttle || out.brake || out.hand) gesture();
    const start = !!(p.buttons[9] && p.buttons[9].pressed);   // 沿：边沿触发暂停
    const xb = !!(p.buttons[2] && p.buttons[2].pressed);
    if (start && !padPrev.start) onPause && onPause();
    if (xb && !padPrev.x) resetReq = true;
    padPrev.start = start;
    padPrev.x = xb;
    return out;
  }
  window.addEventListener('gamepadconnected', gesture);

  /* ---- 每帧合成意图（键鼠 / 触控 / 手柄取并集，手柄摇杆优先覆盖转向） ---- */
  function sample() {
    const kbSteer = (keys.left ? -1 : 0) + (keys.right ? 1 : 0);
    const ts = intent.steerTouch || 0;
    let steer = kbSteer !== 0 ? kbSteer : ts;
    let throttle = keys.up || pedal.gas.size > 0 ? 1 : 0;
    let brake = keys.down || pedal.brake.size > 0 ? 1 : 0;
    let hand = !!keys.hand;
    const pad = pollPad();
    if (pad) {
      if (pad.steer) steer = pad.steer;
      throttle = Math.max(throttle, pad.throttle);
      brake = Math.max(brake, pad.brake);
      hand = hand || pad.hand;
    }
    intent.steer = Math.max(-1, Math.min(1, steer));
    intent.throttle = throttle;
    intent.brake = brake;
    intent.hand = hand;
    return intent;
  }

  return {
    sample,
    consumeReset() { const r = resetReq; resetReq = false; return r; },
    setTouchUI(on) {
      joy.style.display = on ? joy.style.display : 'none';
      btns.style.display = on ? 'flex' : 'none';
    },
  };
}