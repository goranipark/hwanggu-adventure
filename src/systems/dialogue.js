// 대사와 선택지
// - 말하는 캐릭터 머리 위에 그 캐릭터 색 글씨로 띄운다.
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
      this.bubble.style.color = SPEECH_COLOR[speaker] ?? SPEECH_COLOR.default;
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

  // 글자를 채우고 말하는 캐릭터 머리 위에 자리를 잡는다. 가장자리에 닿으면 안쪽으로 민다.
  render() {
    // 다 나왔을 때의 크기로 자리를 잡아 글자가 나오는 동안 말풍선이 흔들리지 않게 한다.
    this.bubble.textContent = this.chars.join('');
    const width = this.bubble.offsetWidth;
    const height = this.bubble.offsetHeight;
    this.bubble.textContent = this.chars.slice(0, this.shown).join('');
    const s = this.game.screen.scale;
    const [ax, ay] = this.game.anchorOf(this.speaker);
    const left = Math.max(0, Math.min(320 * s - width, ax * s - width / 2));
    const top = Math.max(0, ay * s - height - s * 2);
    this.bubble.style.left = `${Math.round(left)}px`;
    this.bubble.style.top = `${Math.round(top)}px`;
    this.bubble.style.width = `${Math.ceil(width)}px`;
  }

  // 하단 UI 자리에 선택지를 띄우고 고른 값을 돌려준다. options: [{ label, value }]
  // layout 'duel': 받아칠 말이 길어서 한 줄에 하나씩, 장면 아래쪽까지 넓게 띄운다.
  choose(options, { layout = 'normal' } = {}) {
    this.open();
    this.bubble.hidden = true;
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
          this.game.hud.setVisible(true);
          resolve(opt.value);
        });
        this.choicesBox.append(btn);
        if (i === 0) btn.focus({ preventScroll: true });
      });
    });
  }
}
