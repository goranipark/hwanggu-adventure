import { el } from '../engine/screen.js';
import { badgeProgress } from '../systems/missions.js';

// 수첩과 엔딩이 같은 배지 목록을 공유한다. 돌아갈 때 기존 창의 닫기 동작을 유지한다.
export function badgeButton(game, root) {
  const ui = game.data.missions.ui;
  const badges = badgeProgress(game);
  const earned = badges.filter((b) => b.earned);
  const title = '★ ' + ui.badges + ' ' + earned.length + '/' + badges.length;
  const btn = el('button', 'ui-btn puzzle-btn badge-button', title);
  btn.type = 'button';
  btn.addEventListener('click', () => {
    const previous = [...root.children];
    const list = el('div', 'puzzle-body badge-list');
    for (const b of badges) {
      const row = el('div', 'badge-card' + (b.earned ? ' earned' : ''));
      const name = el('div', 'badge-name', (b.earned ? '★ ' : '☆ ') + b.name);
      name.append(el('span', '', b.earned ? ui.earned : b.n + '/' + b.total));
      row.append(name, el('div', '', b.goal));
      list.append(row);
    }
    const footer = el('div', 'puzzle-footer');
    const back = el('button', 'ui-btn puzzle-btn primary', ui.back);
    back.type = 'button';
    back.addEventListener('click', () => {
      root.replaceChildren(...previous);
      btn.focus({ preventScroll: true });
    });
    footer.append(el('div', 'puzzle-message', ui.optional), back);
    root.replaceChildren(el('div', 'puzzle-prompt', title), list, footer);
    back.focus({ preventScroll: true });
  });
  return btn;
}
