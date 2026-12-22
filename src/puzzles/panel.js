// 퍼즐 창: 장면 위에 뜨는 조작 창.
// - 퍼즐마다 버전 2~3개 중 하나를 뽑는다(판마다 고정, 저장됨).
// - 틀리면 ✕와 틀린 카드 표시, 정답이면 ○. 색과 함께 기호로도 보여준다.
// - config.options.hintAfterWrong(기본 2)번 틀리면 라니가 자세히 설명하고 다른 버전으로 바꾼다.
import { el, place } from '../engine/screen.js';
import { PUZZLE_TYPES } from './types.js';
import { sound } from '../systems/sound.js';

const MARK_TIME = 800;

// 라니가 말할 줄 목록. hint·explain은 문장 하나 또는 말풍선마다 나눈 문장 배열이다.
function raniLines(text) {
  return [text].flat().filter(Boolean).map((t) => ({ speaker: 'rani', text: t }));
}

function pickVersion(def, current) {
  const others = def.versions.filter((v) => v.id !== current);
  const pool = others.length ? others : def.versions;
  return pool[Math.floor(Math.random() * pool.length)].id;
}

export class PuzzlePanel {
  constructor(overlay, game) {
    this.game = game;
    this.root = el('div', 'puzzle');
    place(this.root, [4, 4, 312, 128]);
    this.root.hidden = true;
    // 라니의 힌트 말풍선이 퍼즐 창 위에 뜨도록 대화 층보다 아래에 넣는다.
    overlay.insertBefore(this.root, game.dialogue.catcher);
  }

  get isOpen() {
    return !this.root.hidden;
  }

  open(puzzleId) {
    const def = this.game.data.puzzles.puzzles.find((p) => p.id === puzzleId);
    if (!def) {
      console.warn('퍼즐 데이터가 없어서 바로 푼 것으로 처리해요:', puzzleId);
      return Promise.resolve(true);
    }
    const rec = (this.game.state.puzzles[puzzleId] ??= { tries: 0, hints: 0, done: false });
    if (!rec.version || !def.versions.some((v) => v.id === rec.version)) rec.version = pickVersion(def, null);
    rec.wrongs ??= 0;
    this.def = def;
    this.rec = rec;
    this.game.mode = 'puzzle';
    this.game.hotspots.setVisible(false);
    this.root.hidden = false;
    this.build();
    this.game.save();
    return new Promise((resolve) => {
      this.resolve = resolve;
    });
  }

  get version() {
    return this.def.versions.find((v) => v.id === this.rec.version) ?? this.def.versions[0];
  }

  build() {
    this.renderer?.destroy?.();
    this.renderer = null;
    const ui = this.game.data.dialogue.ui;
    const v = this.version;
    this.root.replaceChildren();

    const prompt = el('div', 'puzzle-prompt', v.prompt);
    const body = el('div', 'puzzle-body');
    this.body = body;
    const footer = el('div', 'puzzle-footer');
    this.message = el('div', 'puzzle-message');
    const closeBtn = el('button', 'ui-btn puzzle-btn', ui.puzzleClose);
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => {
      if (this.busy) return;
      this.close(false);
    });
    this.closeBtn = closeBtn;
    this.setBusy(false);

    const make = PUZZLE_TYPES[v.type];
    if (!make) {
      console.warn('모르는 퍼즐 방식이에요:', v.type);
      this.close(true);
      return;
    }
    this.renderer = make(v, { submit: (arg) => this.check(arg) });
    body.append(this.renderer.el);
    footer.append(this.message, closeBtn);
    if (this.renderer.needsCheck) {
      const checkBtn = el('button', 'ui-btn puzzle-btn primary', ui.puzzleCheck);
      checkBtn.type = 'button';
      checkBtn.addEventListener('click', () => this.check());
      this.checkBtn = checkBtn;
      footer.append(checkBtn);
    } else {
      this.checkBtn = null;
    }
    this.mark = el('div', 'puzzle-mark');
    this.mark.hidden = true;
    this.root.append(prompt, body, footer, this.mark);
    this.renderer.relayout?.();
  }

  setBusy(on) {
    this.busy = on;
    this.body.inert = on;
    this.game.hud.raniBtn.disabled = on;
    if (this.closeBtn) this.closeBtn.disabled = on;
    if (this.checkBtn) this.checkBtn.disabled = on;
  }

  async check(arg) {
    if (this.busy) return;
    const ui = this.game.data.dialogue.ui;
    const result = this.renderer.evaluate(arg);
    if (result.incomplete) {
      this.message.textContent = ui.puzzleIncomplete;
      return;
    }
    this.message.textContent = '';
    const runId = (this.runId = (this.runId ?? 0) + 1);
    this.setBusy(true);
    await this.showMark(result.ok);
    if (this.runId !== runId || !this.renderer) return;

    if (result.ok) {
      this.rec.firstTry = this.rec.tries === 0;
      this.close(true);
      return;
    }

    this.rec.tries += 1;
    this.rec.wrongs += 1;
    this.renderer.markWrong(result.wrong ?? []);
    this.game.save();

    const limit = this.game.data.config.options.hintAfterWrong ?? 2;
    if (this.rec.wrongs >= limit) {
      // 라니가 자세히 설명하고, 같은 퍼즐을 다른 버전으로 다시 낸다.
      this.rec.wrongs = 0;
      await this.game.dialogue.say(raniLines(this.version.explain));
      this.game.dialogue.close();
      if (this.runId !== runId || !this.isOpen) return;
      this.rec.version = pickVersion(this.def, this.rec.version);
      this.game.save();
      this.build();
      this.message.textContent = ui.puzzleNewVersion;
      return;
    }
    this.setBusy(false);
  }

  showMark(ok) {
    this.mark.textContent = ok ? '○' : '✕';
    sound.sfx(ok ? 'correct' : 'wrong');
    this.mark.className = `puzzle-mark ${ok ? 'ok' : 'no'}`;
    this.mark.hidden = false;
    return new Promise((resolve) =>
      setTimeout(() => {
        this.mark.hidden = true;
        resolve();
      }, MARK_TIME)
    );
  }

  // 라니 힌트 1단계: 개념 한 줄 (힌트 수에 기록)
  async hint() {
    if (this.busy || this.game.dialogue.active) return;
    this.rec.hints += 1;
    this.game.save();
    await this.game.dialogue.say(raniLines(this.version.hint));
    this.game.dialogue.close();
  }

  // 킁킁: 누를 수 있는 곳이 잠깐 반짝인다.
  sniff() {
    clearTimeout(this.sniffTimer);
    this.root.classList.remove('sniff');
    void this.root.offsetWidth;
    this.root.classList.add('sniff');
    this.sniffTimer = setTimeout(() => this.root.classList.remove('sniff'), 1000);
  }

  close(ok) {
    this.runId = (this.runId ?? 0) + 1;
    this.setBusy(false);
    this.closeBtn = null;
    this.checkBtn = null;
    clearTimeout(this.sniffTimer);
    this.root.classList.remove('sniff');
    this.renderer?.destroy?.();
    this.renderer = null;
    this.body = null;
    this.root.hidden = true;
    this.root.replaceChildren();
    this.game.mode = 'idle';
    this.game.hotspots.setVisible(true);
    const resolve = this.resolve;
    this.resolve = null;
    resolve?.(ok);
  }
}
