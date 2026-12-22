// 엔딩 기록 화면과 「만든 사람」 화면 (퍼즐 창과 같은 틀을 쓴다)
import { el, place } from '../engine/screen.js';
import { fillNames } from '../engine/names.js';
import { badgeButton } from './badges.js';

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
    const r = state.result ?? state.rounds?.at(-1); // 한 번 더 도전 중이면 앞 판 기록
    if (!r) return Promise.resolve();
    // 빨리 끝내기 경쟁이 되지 않게 첫 시도에 맞힌 문제를 맨 위에, 걸린 시간은 맨 아래에 둔다.
    const round = r.round ?? 1;
    const rows = [
      [ui.endingFirstTry, fillNames(ui.endingOf, { n: r.totalQuestions, m: r.firstTryCorrect }), true],
      [ui.endingHints, fillNames(ui.endingCount, { n: r.hintsUsed })],
      [ui.endingRebuttals, fillNames(ui.endingOf, { n: data.rebuttals.rebuttals.length, m: state.rebuttals.length })],
      [ui.endingTime, fillNames(ui.endingMinutes, { min: Math.floor(r.playSeconds / 60), sec: r.playSeconds % 60 })]
    ];
    const table = el('div', 'puzzle-body ending-rows');
    const name = round > 1 ? fillNames(ui.endingRoundName, { nickname: state.player.nickname, round }) : state.player.nickname;
    const player = el('div', 'ending-name', name);
    player.append(badgeButton(this.game, this.root));
    table.append(player);
    for (const [k, v, main] of rows) {
      const row = el('div', main ? 'ending-row main' : 'ending-row');
      row.append(el('span', null, k), el('span', 'ending-value', v));
      table.append(row);
    }
    const footer = el('div', 'puzzle-footer');
    footer.append(
      el('div', 'puzzle-message', ui.endingThanks),
      this.copyButton(),
      this.button(ui.endingClose, () => this.close(), true)
    );
    // 한 번 더 도전은 그 판을 다 끝냈을 때만 보인다(도전 중에 앞 판 기록을 볼 때는 숨김).
    if (state.result) {
      const again = this.button(ui.againButton, () => {
        this.close();
        this.game.startNextRound();
      });
      footer.insertBefore(again, footer.lastChild);
    }
    return this.show([el('div', 'puzzle-prompt', ui.endingTitle), table, footer]);
  }

  // 기록 복사: 반·번호·별명·시간·첫 시도·힌트를 한 줄로 복사해 패들렛·설문에 붙여 넣게 한다.
  recordText() {
    const { data, state } = this.game;
    const r = state.result ?? state.rounds?.at(-1); // 한 번 더 도전 중이면 앞 판 기록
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
    }) + ((r.round ?? 1) > 1 ? fillNames(data.dialogue.ui.copyRecordRound, { round: r.round }) : '');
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
