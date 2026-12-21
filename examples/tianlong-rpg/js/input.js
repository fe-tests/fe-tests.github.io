/**
 * 天龙八部 · 像素江湖（tianlong-rpg）· 输入层
 * 键盘（WASD/方向键移动，Z/Enter/空格 = A，X/Esc = B，M = 菜单）
 * + 触控虚拟方向盘与 A/B（Pointer Events 按 pointerId 跟踪 → 支持方向盘 + A 同按的多点触控；
 *   pointerup/cancel/blur 全兜底，防按键卡住）。
 * 画布轻点 = A（推进对话/确认）。
 */
export function bindInput(dom, hooks) {
  const held = { up: false, down: false, left: false, right: false };
  const ptrDir = new Map(); // pointerId → dir

  const keyDir = {
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat) { if (keyDir[e.code]) e.preventDefault(); return; }
    if (keyDir[e.code]) { held[keyDir[e.code]] = true; e.preventDefault(); }
    else if (e.code === 'KeyZ' || e.code === 'Enter' || e.code === 'Space') { hooks.onA(); e.preventDefault(); }
    else if (e.code === 'KeyX' || e.code === 'Escape') { hooks.onB(); e.preventDefault(); }
    else if (e.code === 'KeyM') { hooks.onMenu && hooks.onMenu(); }
  });
  window.addEventListener('keyup', (e) => { if (keyDir[e.code]) held[keyDir[e.code]] = false; });
  window.addEventListener('blur', () => {
    for (const k of Object.keys(held)) held[k] = false;
    ptrDir.clear();
    dom.dpad.querySelectorAll('[data-dir]').forEach((b) => b.classList.remove('held'));
  });

  // 方向盘：每个按钮独立 pointerId → 支持斜向（两键同按）与 A 同按
  for (const btn of dom.dpad.querySelectorAll('[data-dir]')) {
    const dir = btn.dataset.dir;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.setPointerCapture && btn.setPointerCapture(e.pointerId);
      ptrDir.set(e.pointerId, dir);
      held[dir] = true;
      btn.classList.add('held');
    });
    const clear = (e) => {
      if (ptrDir.get(e.pointerId) === dir) {
        ptrDir.delete(e.pointerId);
        held[dir] = false;
        btn.classList.remove('held');
      }
    };
    btn.addEventListener('pointerup', clear);
    btn.addEventListener('pointercancel', clear);
  }

  // A / B
  for (const [btn, fn] of [[dom.btnA, hooks.onA], [dom.btnB, hooks.onB]]) {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.setPointerCapture && btn.setPointerCapture(e.pointerId);
      fn();
      btn.classList.add('held');
    });
    btn.addEventListener('pointerup', () => btn.classList.remove('held'));
    btn.addEventListener('pointercancel', () => btn.classList.remove('held'));
  }

  // 画布轻点 = A
  dom.canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    (hooks.onTap || hooks.onA)();
  });

  const poll = () => ({
    dx: (held.right ? 1 : 0) - (held.left ? 1 : 0),
    dy: (held.down ? 1 : 0) - (held.up ? 1 : 0),
  });
  return { poll };
}