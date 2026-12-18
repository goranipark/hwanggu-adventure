// 받아칠 말 수첩: 배운 말은 글과 가르쳐 준 주민을, 못 배운 말은 ???로 보여준다.
import { el, place } from '../engine/screen.js';
import { fillNames } from '../engine/names.js';

export class Notebook {
  constructor(overlay, game) {
    this.game = game;
    this.root = el('div', 'puzzle notebook-panel');
    place(this.root, [4, 20, 312, 112]);
    this.root.hidden = true;
    overlay.insertBefore(this.root, game.dialogue.catcher);
    window.addEventListener('keydown', (e) => {
      if (this.isOpen && e.key === 'Escape') this.close();
    });
  }

  get isOpen() {
    return !this.root.hidden;
  }

  open() {
    const { data, state } = this.game;
    const ui = data.dialogue.ui;
    const all = data.rebuttals.rebuttals;
    const learned = all.filter((rb) => state.rebuttals.includes(rb.id));

    const head = el('div', 'puzzle-prompt', `${ui.notebookTitle} (${learned.length}/${all.length})`);
    const list = el('div', 'puzzle-body notebook-list');
    if (!learned.length) list.append(el('div', 'notebook-empty', ui.notebookEmpty));

    // 지역 순서대로, 열린 지역(앞 지역 구슬이 있거나 첫 지역)만 보여준다.
    data.config.regionOrder.forEach((region, i) => {
      const open = i === 0 || state.orbs.includes(data.config.regionOrder[i - 1]);
      if (!open) return;
      list.append(el('div', 'notebook-region', data.config.names[region]));
      for (const rb of all.filter((r) => r.region === region)) {
        const row = el('div', 'notebook-row');
        if (state.rebuttals.includes(rb.id)) {
          row.append(el('div', 'notebook-text', rb.text));
          const teacher = data.config.characters[rb.teacher] ?? rb.teacher;
          row.append(el('div', 'notebook-from', fillNames(ui.notebookFrom, { teacher })));
        } else {
          row.classList.add('unknown');
          row.append(el('div', 'notebook-text', ui.notebookUnknown));
        }
        list.append(row);
      }
    });

    const footer = el('div', 'puzzle-footer');
    const closeBtn = el('button', 'ui-btn puzzle-btn primary', ui.notebookClose);
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => this.close());
    footer.append(el('div', 'puzzle-message'), closeBtn);

    this.root.replaceChildren(head, list, footer);
    this.root.hidden = false;
    this.game.mode = 'notebook';
    this.game.hotspots.setVisible(false);
    closeBtn.focus({ preventScroll: true });
  }

  close() {
    if (!this.isOpen) return;
    this.root.hidden = true;
    this.root.replaceChildren();
    this.game.mode = 'idle';
    this.game.hotspots.setVisible(true);
  }
}
