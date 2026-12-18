// 대사와 선택지
// - 말하는 캐릭터 머리 위에 말풍선으로 띄운다. 꼬리가 말하는 캐릭터를 가리키고,
//   왼쪽 위 이름표는 그 캐릭터의 대사 색이다.
// - 선택지를 고르는 동안에는 바로 앞 대사(질문·주장)를 그대로 남겨 둔다.
// - 한 글자씩 나오고, 클릭하면 바로 다 보이고, 한 번 더 클릭하면 다음 대사로 넘어간다.
// - 자동으로 넘기지 않는다. 대화·결투 선택지는 하단 UI 자리에 뜬다.
import { el, place } from '../engine/screen.js';
import { SPEECH_COLOR } from '../engine/palette.js';
import { speech } from './speech.js';
import { sound } from './sound.js';

export class Dialogue {
  constructor(overlay, game) {
    this.game = game;
    // 대화 중에는 장면 클릭을 막고, 어디를 눌러도 대사가 넘어가게 하는 투명 판
    this.catcher = el('div', 'catcher');
    this.bubble = el('div', 'bubble');
    this.nameTag = el('div', 'bubble-name');
    this.textEl = el('div', 'bubble-text');
    this.tail = el('div', 'bubble-tail');
    this.bubble.append(this.nameTag, this.textEl, this.tail);
    this.lastLine = null; // 선택지 위에 남겨 둘 마지막 대사
    this.choicesBox = el('div', 'choices');
    place(this.choicesBox, [0, 136, 320, 44]);
    this.catcher.hidden = this.bubble.hidden = this.choicesBox.hidden = true;
    overlay.append(this.catcher, this.bubble, this.choicesBox);

    this.catcher.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.advance();
    });
    window.addEventListener('keydown', (e) => {
      if (this.catcher.hidden) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        this.advance();
      }
    });
    this.resolveLine = null;
    this.speaking = null; // 지금 말하는 캐릭터 id (입 모양 움직임에 씀)
    // 창 크기가 바뀌면(전체화면 등) 떠 있는 말풍선 자리를 다시 잡는다.
    game.screen.onResize(() => {
      if (!this.bubble.hidden && this.chars) this.render();
    });
  }

  get active() {
    return !this.catcher.hidden;
  }

  // 대사 여러 줄을 차례로 보여준다. lines: [{ speaker, text }]
  async say(lines) {
    this.open();
    for (const line of lines) {
      if (line && line.text) await this.showLine(line);
    }
    this.bubble.hidden = true;
    this.lastLine = lines.filter((l) => l && l.text).at(-1) ?? this.lastLine;
  }

  open() {
    this.catcher.hidden = false;
    this.game.hotspots.hideTip();
  }

  close() {
    this.catcher.hidden = true;
    this.bubble.hidden = true;
    this.choicesBox.hidden = true;
    this.speaking = null;
    this.lastLine = null;
    speech.stop();
    this.game.hud.setVisible(true);
  }

  showLine({ speaker, text }) {
    return new Promise((resolve) => {
      this.resolveLine = resolve;
      this.chars = [...text];
      this.shown = 0;
      this.typing = true;
      this.speaker = speaker;
      this.speaking = speaker;
      this.setSpeaker(speaker);
      this.bubble.hidden = false;
      this.render();
      speech.speak(text);
      const speed = this.game.data.config.options.textSpeedMs ?? 30;
      clearInterval(this.timer);
      this.timer = setInterval(() => {
        this.shown += 1;
        this.render();
        if (this.chars[this.shown - 1]?.trim()) sound.sfx('text');
        if (this.shown >= this.chars.length) this.finishTyping();
      }, speed);
    });
  }

  setSpeaker(speaker) {
    this.speaker = speaker;
    this.nameTag.textContent = this.game.data.config.characters?.[speaker] ?? '';
    this.nameTag.hidden = !this.nameTag.textContent;
    this.nameTag.style.background = SPEECH_COLOR[speaker] ?? SPEECH_COLOR.default;
  }

  finishTyping() {
    clearInterval(this.timer);
    this.shown = this.chars.length;
    this.typing = false;
    this.speaking = null;
    this.render();
  }

  advance() {
    if (!this.resolveLine) return;
    if (this.typing) {
      this.finishTyping();
      return;
    }
    const resolve = this.resolveLine;
    this.resolveLine = null;
    resolve();
  }

  // 글자를 채우고 말하는 캐릭터 머리 위에 말풍선 자리를 잡는다.
  // - 가장자리에 닿으면 안쪽으로 밀고, 꼬리는 캐릭터 쪽을 계속 가리킨다.
  // - 오른쪽 위 구석 버튼(x 270 이후, y 18 위)이나 결투 점수판과 겹치지 않게 그 아래로 내린다.
  render() {
    // 다 나왔을 때의 크기로 자리를 잡아 글자가 나오는 동안 말풍선이 흔들리지 않게 한다.
    this.textEl.textContent = this.chars.join('');
    const width = this.bubble.offsetWidth;
    const height = this.bubble.offsetHeight;
    const tagH = this.nameTag.hidden ? 0 : this.nameTag.offsetHeight / 2;
    this.textEl.textContent = this.chars.slice(0, this.shown).join('');
    const s = this.game.screen.scale;
    const [ax, ay] = this.game.anchorOf(this.speaker);
    const tailH = 4 * s;
    let left = Math.max(2 * s, Math.min(318 * s - width, ax * s - width / 2));
    const cornerHit = left + width > 268 * s;
    // 결투 중에는 점수판(y 18~32) 아래로 내린다.
    const topLimit = this.game.duel ? 33 : cornerHit ? 19 : 2;
    const minTop = topLimit * s + tagH;
    let top = Math.max(minTop, ay * s - height - tailH - s);
    // 머리 위에 자리가 모자라 캐릭터를 가리게 되면 캐릭터 옆(오른쪽, 안 되면 왼쪽)으로 비켜 놓는다.
    const side = top + height > ay * s;
    if (side) {
      const right = (ax + 20) * s;
      left = right + width <= 318 * s ? right : Math.max(2 * s, (ax - 20) * s - width);
      top = minTop;
    }
    this.bubble.style.left = `${Math.round(left)}px`;
    this.bubble.style.top = `${Math.round(top)}px`;
    this.bubble.style.width = `${Math.ceil(width)}px`;
    // 꼬리: 캐릭터 x 위치를 가리키되 말풍선 모서리 안쪽에 둔다. 말풍선이 캐릭터보다 아래로 밀렸으면 숨긴다.
    const tailX = Math.max(4 * s, Math.min(width - 10 * s, ax * s - left - 3 * s));
    this.tail.style.left = `${Math.round(tailX)}px`;
    this.tail.hidden = side;
  }

  // 선택지 위에 마지막 대사를 다시 띄운다(글자를 한 번에 다 보여 줌).
  showLastLine() {
    const line = this.lastLine;
    if (!line) return;
    this.chars = [...line.text];
    this.shown = this.chars.length;
    this.typing = false;
    this.setSpeaker(line.speaker);
    this.bubble.hidden = false;
    this.render();
  }

  // 하단 UI 자리에 선택지를 띄우고 고른 값을 돌려준다. options: [{ label, value }]
  // layout 'duel': 받아칠 말이 길어서 한 줄에 하나씩, 장면 아래쪽까지 넓게 띄운다.
  choose(options, { layout = 'normal' } = {}) {
    this.open();
    this.bubble.hidden = true;
    this.showLastLine();
    this.game.hud.setVisible(false);
    this.choicesBox.replaceChildren();
    this.choicesBox.hidden = false;
    this.choicesBox.dataset.count = String(options.length);
    this.choicesBox.dataset.layout = layout;
    place(this.choicesBox, layout === 'duel' ? [0, 96, 320, 84] : [0, 136, 320, 44]);
    return new Promise((resolve) => {
      options.forEach((opt, i) => {
        const btn = el('button', 'choice', opt.label);
        btn.type = 'button';
        btn.addEventListener('click', () => {
          this.choicesBox.hidden = true;
          this.bubble.hidden = true;
          this.lastLine = null;
          this.game.hud.setVisible(true);
          resolve(opt.value);
        });
        this.choicesBox.append(btn);
        if (i === 0) btn.focus({ preventScroll: true });
      });
    });
  }
}
