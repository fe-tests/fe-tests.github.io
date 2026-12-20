/* 西游记·筋斗云飞行器（xiyouji-flyer）· 输入层：键盘快捷键（按钮/触控在 ui.js 内绑定）
 * Space/Enter 掷骰或继续；问答 1=答对 2=答错；Esc 关规则弹窗。 */

export function bindInput(root, state, ui) {
  root.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLButtonElement && (e.key === ' ' || e.key === 'Enter')) return; // 按钮自身处理
    if (e.key === ' ' || e.key === 'Enter') {
      if (state.phase === 'idle') { e.preventDefault(); ui.rollDice(); }
      else if (state.phase === 'event') { e.preventDefault(); ui.continueTurn(); }
    } else if (state.phase === 'quiz') {
      if (e.key === '1') ui.answer(true);
      else if (e.key === '2') ui.answer(false);
    } else if (e.key === 'Escape') {
      ui.closeTop();
    }
  });
}