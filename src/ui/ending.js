// 엔딩 기록 화면과 「만든 사람」 화면 (퍼즐 창과 같은 틀을 쓴다)
import { el, place } from '../engine/screen.js';
import { fillNames } from '../engine/names.js';

export class Ending {
  constructor(overlay, game) {
    this.game = game;
    this.root = el('div', 'puzzle ending-panel');
    place(this.root, [4, 20, 312, 112]);
    this.root.hidden = true;
    overlay.insertBefore(this.root, game.dialogue.catcher);
  }

  get isOpen() {
    return !this.root.hidden;
  }

  open(children) {
    this.root.replaceChildren(...children);
    this.root.hidden = false;
    this.game.mode = 'ending';
    this.game.hotspots.setVisible(false);
    return new Promise((resolve) => {
      this.resolve = resolve;
    });
  }

  close() {
    this.root.hidden = true;
    this.root.replaceChildren();
    this.game.mode = 'idle';
    this.game.hotspots.setVisible(true);
    const resolve = this.resolve;
    this.resolve = null;
    resolve?.();
  }

  button(label, onClick, primary = false) {
    const btn = el('button', `ui-btn puzzle-btn${primary ? ' primary' : ''}`, label);
    btn.type = 'button';
    btn.addEventListener('click', onClick);
    return btn;
  }

  // 엔딩 기록: 걸린 시간, 첫 시도 정답, 힌트, 받아칠 말
  showRecord() {
    const { data, state } = this.game;
    const ui = data.dialogue.ui;
    const r = state.result;
    if (!r) return Promise.resolve();
    const rows = [
      [ui.endingTime, fillNames(ui.endingMinutes, { min: Math.floor(r.playSeconds / 60), sec: r.playSeconds % 60 })],
      [ui.endingFirstTry, fillNames(ui.endingOf, { n: r.totalQuestions, m: r.firstTryCorrect })],
      [ui.endingHints, fillNames(ui.endingCount, { n: r.hintsUsed })],
      [ui.endingRebuttals, fillNames(ui.endingOf, { n: data.rebuttals.rebuttals.length, m: state.rebuttals.length })]
    ];
    const table = el('div', 'puzzle-body ending-rows');
    table.append(el('div', 'ending-name', `${state.player.nickname}`));
    for (const [k, v] of rows) {
      const row = el('div', 'ending-row');
      row.append(el('span', null, k), el('span', 'ending-value', v));
      table.append(row);
    }
    const footer = el('div', 'puzzle-footer');
    footer.append(
      el('div', 'puzzle-message', ui.endingThanks),
      this.copyButton(),
      this.button(ui.endingCredits, () => this.showCredits()),
      this.button(ui.endingClose, () => this.close(), true)
    );
    return this.show([el('div', 'puzzle-prompt', ui.endingTitle), table, footer]);
  }

  // 기록 복사: 반·번호·별명·시간·첫 시도·힌트를 한 줄로 복사해 패들렛·설문에 붙여 넣게 한다.
  recordText() {
    const { data, state } = this.game;
    const r = state.result;
    const cls = data.config.classes.find((c) => c.code === r.class);
    return fillNames(data.dialogue.ui.copyRecordFormat, {
      class: cls?.label ?? r.class,
      number: r.number,
      nickname: r.nickname,
      min: Math.floor(r.playSeconds / 60),
      sec: r.playSeconds % 60,
      m: r.firstTryCorrect,
      n: r.totalQuestions,
      hints: r.hintsUsed,
      got: state.rebuttals.length,
      all: data.rebuttals.rebuttals.length
    });
  }

  copyButton() {
    const ui = this.game.data.dialogue.ui;
    const btn = this.button(ui.copyRecord, async () => {
      const text = this.recordText();
      let ok = false;
      try {
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch {
        // 클립보드를 못 쓰는 브라우저: 숨은 글상자로 복사
        const area = document.createElement('textarea');
        area.value = text;
        document.body.append(area);
        area.select();
        ok = document.execCommand('copy');
        area.remove();
      }
      btn.textContent = ok ? ui.copyRecordDone : ui.copyRecordFail;
      setTimeout(() => (btn.textContent = ui.copyRecord), 2000);
    });
    return btn;
  }

  // 이미 열려 있으면 내용만 바꾸고, 아니면 열어서 닫힐 때까지 기다린다.
  show(children) {
    if (this.isOpen) {
      this.root.replaceChildren(...children);
      return Promise.resolve();
    }
    return this.open(children);
  }

  // 만든 사람: credits.json의 글꼴·그림·소리 출처
  showCredits() {
    const { data } = this.game;
    const ui = data.dialogue.ui;
    const list = el('div', 'puzzle-body notebook-list');
    list.append(el('div', 'notebook-from', ui.creditsMade));
    for (const c of data.credits.credits || []) {
      const row = el('div', 'notebook-row');
      row.append(el('div', 'notebook-text', c.what));
      row.append(el('div', 'notebook-from', [c.author, c.license].filter(Boolean).join(' · ')));
      list.append(row);
    }
    const footer = el('div', 'puzzle-footer');
    const back = this.game.state.result ? () => this.showRecord() : () => this.close();
    footer.append(el('div', 'puzzle-message'), this.button(ui.creditsBack, back, true));
    return this.show([el('div', 'puzzle-prompt', ui.creditsTitle), list, footer]);
  }
}
