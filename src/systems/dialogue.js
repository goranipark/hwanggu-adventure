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

// 대사 끝의 짧은 낱말(「못 해!」, 「보자~」)이 혼자 다음 줄로 떨어지지 않게
// 끝에서부터 글자가 3자 이상 될 때까지 낱말 사이 빈칸을 줄바꿈 없는 빈칸으로 바꾼다.
function keepTail(text) {
  const words = text.split(' ');
  let n = 1;
  const core = (w) => w.replace(/[^가-힣A-Za-z0-9]/g, '').length;
  let len = core(words.at(-1));
  while (len < 3 && n < words.length - 1) {
    n += 1;
    len += core(words.at(-n));
  }
  if (n === 1) return text;
  return [words.slice(0, -n).join(' '), words.slice(-n).join('\u00a0')].join(' ');
}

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
      // 선택지를 고르는 동안에는 버튼의 기본 Enter/Space 클릭 동작을 막지 않는다.
      if (this.catcher.hidden || !this.resolveLine) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        this.advance();
      }
    });
    this.resolveLine = null;
    this.speaking = null; // 지금 말하는 캐릭터 id (입 모양 움직임에 씀)
    // 창 크기가 바뀌면(전체화면 등) 떠 있는 말풍선 자리를 다시 잡는다.
    game.screen.onResize(() => {
      if (!this.bubble.hidden && this.chars) this.layoutBubble();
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
    clearInterval(this.timer);
    this.timer = null;
    this.resolveLine = null;
    this.catcher.hidden = true;
    this.bubble.hidden = true;
    this.choicesBox.hidden = true;
    this.typing = false;
    this.speaking = null;
    this.lastLine = null;
    speech.stop();
    this.game.hud.setVisible(true);
  }

  showLine({ speaker, text }) {
    return new Promise((resolve) => {
      this.resolveLine = resolve;
      this.chars = [...keepTail(text)];
      this.shown = 0;
      this.typing = true;
      this.speaker = speaker;
      this.speaking = speaker;
      this.setSpeaker(speaker);
      this.bubble.hidden = false;
      this.layoutBubble();
      this.renderText();
      speech.speak(text);
      const speed = this.game.data.config.options.textSpeedMs ?? 30;
      clearInterval(this.timer);
      this.timer = setInterval(() => {
        this.shown += 1;
        this.renderText();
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
    this.timer = null;
    this.shown = this.chars.length;
    this.typing = false;
    this.speaking = null;
    this.renderText();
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

  // 대사를 다 채웠을 때의 말풍선 크기를 잰다(화면 px).
  // maxWidth(논리 px)와 fontSize(px)를 주면 그 크기로, 안 주면 CSS 기본값으로 잰다.
  // 앞 대사 때 정한 너비·자리가 남아 있으면 새 대사가 그 너비(또는 오른쪽 남은 폭)에 갇히므로 먼저 지운다.
  // 너비는 소수점까지 재서 올림한다(내림하면 1줄짜리가 2줄로 넘어간다).
  measure(maxWidth, fontSize) {
    const s = this.game.screen.scale;
    Object.assign(this.bubble.style, {
      left: '0px',
      width: '',
      maxWidth: maxWidth ? `${maxWidth * s}px` : '',
      fontSize: fontSize ? `${fontSize}px` : ''
    });
    this.textEl.textContent = this.chars.join('');
    const rect = this.bubble.getBoundingClientRect();
    // 말풍선은 걸친 이름표(왼쪽에서 4칸 들어감)보다 좁아지지 않게 한다.
    const tagW = this.nameTag.hidden ? 0 : this.nameTag.getBoundingClientRect().width + 8 * s;
    return {
      width: Math.ceil(Math.max(rect.width, tagW)),
      height: rect.height,
      tagH: this.nameTag.hidden ? 0 : this.nameTag.offsetHeight / 2
    };
  }

  // 결투 중 머리 위에 자리가 없을 때: 황구와 상대 사이 빈 곳에 띄운다.
  // 말하는 쪽에 붙이고, 빈 곳(이름표 포함)과 결투 선택지(y 96) 위에 안 들어가면 글자를 11px로 줄인다.
  // 갈무리는 11px의 정수배에서만 선명해서(디자인 가이드) 22px 다음은 11px뿐이다. 2배 화면에서만 생긴다.
  placeInDuelGap(top) {
    const s = this.game.screen.scale;
    const [gapLeft, gapRight] = this.game.duelGap();
    let m;
    for (const size of [undefined, 11]) {
      m = this.measure(gapRight - gapLeft, size);
      if (m.width <= (gapRight - gapLeft) * s && top * s + m.tagH + m.height <= 95 * s) break;
    }
    const isOpponent = this.speaker === this.game.duel.opponent.id;
    return {
      left: isOpponent ? gapRight * s - m.width : gapLeft * s,
      top: top * s + m.tagH,
      width: m.width
    };
  }

  // 타이핑 중에는 글자만 바꿔 매 글자마다 크기 측정을 다시 하지 않는다.
  renderText() {
    this.textEl.textContent = this.chars.slice(0, this.shown).join('');
  }

  // 다 나왔을 때의 크기로 말하는 캐릭터 머리 위에 말풍선 자리를 잡는다.
  // - 가장자리에 닿으면 안쪽으로 밀고, 꼬리는 캐릭터 쪽을 계속 가리킨다.
  // - 오른쪽 위 구석 버튼(x 266 이후, y 18 위)이나 결투 점수판과 겹치지 않게 그 아래로 내린다.
  layoutBubble() {
    let { width, height, tagH } = this.measure();
    const s = this.game.screen.scale;
    const [ax, ay] = this.game.anchorOf(this.speaker);
    const tailH = 4 * s;
    let left = Math.max(2 * s, Math.min(318 * s - width, ax * s - width / 2));
    // 결투 중에는 점수판(y 18~32) 아래로, 그 밖에는 구석 버튼에 닿으면 그 아래(y 19)로 내린다.
    const topLimitAt = (l, w) => (this.game.duel ? 33 : l + w > 265 * s ? 19 : 2);
    const topLimit = topLimitAt(left, width);
    const minTop = topLimit * s + tagH;
    let top = Math.max(minTop, ay * s - height - tailH - s);
    // 머리 위에 자리가 모자라 캐릭터를 가리게 되면 비켜 놓는다.
    // 결투 중에는 두 캐릭터 사이로, 그 밖에는 캐릭터 옆(오른쪽, 안 되면 왼쪽)으로.
    // 결투 무대는 좁아서 머리 위에 들어가도 옆 캐릭터(라니 위 말풍선이 황구 등)를 덮을 수 있으니 그때도 옮긴다.
    const box = [left / s, (top - tagH) / s, width / s, (height + tagH) / s];
    const coversBody =
      this.game.duel &&
      this.game.duelBodies().some(([x, y, w, h]) => box[0] < x + w && x < box[0] + box[2] && box[1] < y + h && y < box[1] + box[3]);
    const side = top + height > ay * s || coversBody;
    if (side && this.game.duel) {
      ({ left, top, width } = this.placeInDuelGap(topLimit));
    } else if (side) {
      // 오른쪽에 다 들어가면 오른쪽, 아니면 더 넓은 쪽에 붙이고 그 폭에 맞춰 좁힌다(캐릭터를 덮지 않게).
      const rightX = ax + 22;
      const leftX = ax - 22;
      const roomRight = 318 - rightX;
      const roomLeft = leftX - 2;
      const goRight = width <= roomRight * s || roomRight >= roomLeft;
      const room = goRight ? roomRight : roomLeft;
      if (width > room * s) ({ width } = this.measure(room));
      left = goRight ? rightX * s : leftX * s - width;
      // 옆으로 옮긴 자리에서 구석 버튼에 닿는지 다시 본다.
      top = topLimitAt(left, width) * s + tagH;
    }
    this.bubble.style.left = `${Math.round(left)}px`;
    this.bubble.style.top = `${Math.round(top)}px`;
    this.bubble.style.width = `${Math.ceil(width)}px`;
    // 꼬리: 캐릭터 x 위치를 가리키되 말풍선 모서리 안쪽에 둔다. 말풍선이 캐릭터보다 아래로 밀렸으면 숨긴다.
    const tailX = Math.max(4 * s, Math.min(width - 10 * s, ax * s - left - 3 * s));
    this.tail.style.left = `${Math.round(tailX)}px`;
    this.tail.hidden = side;
    this.renderText();
  }

  // 선택지 위에 마지막 대사를 다시 띄운다(글자를 한 번에 다 보여 줌).
  showLastLine() {
    const line = this.lastLine;
    if (!line) return;
    this.chars = [...keepTail(line.text)];
    this.shown = this.chars.length;
    this.typing = false;
    this.setSpeaker(line.speaker);
    this.bubble.hidden = false;
    this.layoutBubble();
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
    place(this.choicesBox, layout === 'duel' ? [0, 86, 320, 94] : [0, 136, 320, 44]);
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
