// 카드 옮기기: 끌어 놓기와 「눌러서 고른 뒤 놓을 곳 누르기」를 함께 지원한다(터치패드용).
// 놓을 수 있는 곳에는 data-drop 속성을 단다.

const DRAG_START_PX = 6;

export function makeMovable(card, { onTap, onDrop }) {
  card.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    try {
      card.setPointerCapture(e.pointerId);
    } catch {
      // 포인터를 붙잡지 못해도 끌기는 계속한다.
    }
    const sx = e.clientX;
    const sy = e.clientY;
    let ghost = null;

    const move = (ev) => {
      if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) > DRAG_START_PX) {
        ghost = card.cloneNode(true);
        ghost.classList.add('card-ghost');
        ghost.style.width = `${card.offsetWidth}px`;
        ghost.style.height = `${card.offsetHeight}px`;
        document.body.append(ghost);
      }
      if (ghost) {
        ghost.style.left = `${ev.clientX}px`;
        ghost.style.top = `${ev.clientY}px`;
      }
    };
    const up = (ev) => {
      card.removeEventListener('pointermove', move);
      card.removeEventListener('pointerup', up);
      card.removeEventListener('pointercancel', up);
      if (ev.type === 'pointercancel' || card.closest('[inert]')) {
        ghost?.remove();
        return;
      }
      if (!ghost) {
        onTap();
        return;
      }
      ghost.remove();
      const target = document
        .elementsFromPoint(ev.clientX, ev.clientY)
        .find((node) => node.dataset && node.dataset.drop !== undefined);
      if (target) onDrop(target.dataset.drop);
    };
    card.addEventListener('pointermove', move);
    card.addEventListener('pointerup', up);
    card.addEventListener('pointercancel', up);
  });
}
