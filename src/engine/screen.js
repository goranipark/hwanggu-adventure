// 화면 확대: 320×180을 창에 들어가는 가장 큰 정수배(1~6배)로 키운다.
// 남는 테두리는 body의 검은색이 보인다. HTML 층은 CSS 변수 --s(배율)로 위치를 잡는다.

export const LOGICAL_W = 320;
export const LOGICAL_H = 180;

export class Screen {
  constructor(stage, canvas, overlay) {
    this.stage = stage;
    this.canvas = canvas;
    this.overlay = overlay;
    this.scale = 1;
    this.listeners = [];
    window.addEventListener('resize', () => this.fit());
    document.addEventListener('fullscreenchange', () => this.fit());
    this.fit();
  }

  fit() {
    const s = Math.max(
      1,
      Math.min(6, Math.floor(Math.min(window.innerWidth / LOGICAL_W, window.innerHeight / LOGICAL_H)))
    );
    this.scale = s;
    this.stage.style.width = `${LOGICAL_W * s}px`;
    this.stage.style.height = `${LOGICAL_H * s}px`;
    this.stage.style.setProperty('--s', s);
    // 제목 글씨 크기(갈무리14의 3배 또는 2배)를 고르는 데 쓴다.
    this.stage.dataset.big = s >= 4 ? 'true' : 'false';
    for (const fn of this.listeners) fn(s);
  }

  onResize(fn) {
    this.listeners.push(fn);
  }

  get isFullscreen() {
    return Boolean(document.fullscreenElement);
  }

  async toggleFullscreen() {
    try {
      if (this.isFullscreen) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (err) {
      console.warn('전체화면을 바꾸지 못했어요:', err);
    }
  }
}

// 논리 좌표 [x, y, 너비, 높이]로 HTML 요소의 자리를 잡는다. 배율이 바뀌어도 따라간다.
export function place(el, [x, y, w, h]) {
  el.style.left = `calc(var(--s) * ${x}px)`;
  el.style.top = `calc(var(--s) * ${y}px)`;
  if (w !== undefined) el.style.width = `calc(var(--s) * ${w}px)`;
  if (h !== undefined) el.style.height = `calc(var(--s) * ${h}px)`;
}

// 요소를 만드는 짧은 도우미
export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
