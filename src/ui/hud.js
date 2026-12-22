// 하단 UI(320×44): 킁킁, 라니, 물건 칸 5개, 구슬 4칸, 받아칠 말 수첩, 그리고 화면 구석 버튼들.
// 좌표는 02_design.md의 논리 좌표를 그대로 쓴다.
// 물건은 주민에게 끌어다 놓거나, 눌러서 고른 뒤 주민을 눌러서 쓴다(터치패드용).
import { el, place } from '../engine/screen.js';
import { REGION } from '../engine/palette.js';
import { UI_IMAGES } from '../engine/scene.js';
import { preloadImages, getImage } from '../engine/assets.js';
import { iconSvg } from './icons.js';

const DRAG_START_PX = 6;

export class Hud {
  constructor(overlay, data, game, slotCount = 5) {
    this.data = data;
    this.game = game;
    const ui = data.dialogue.ui;
    this.ui = ui;
    this.root = el('div', 'hud');
    this.corner = el('div', 'hud hud-corner');
    overlay.append(this.root, this.corner);

    this.sniffBtn = this.iconButton(ui.sniff, [4, 140, 36, 36], 'assets/ui/ui_sniff.png');
    this.raniBtn = this.iconButton(ui.rani, [44, 140, 36, 36], 'assets/ch/ch_rani_idle.png');
    this.raniBtn.classList.add('rani');
    this.notebookBtn = this.iconButton(ui.notebook, [272, 140, 44, 36], 'assets/ui/ui_notebook.png');
    this.notebookBtn.classList.add('notebook');
    this.loadTheme();

    // 물건 칸: (88,144)부터 28×28, 간격 2
    this.slots = [];
    for (let i = 0; i < slotCount; i++) {
      const slot = el('div', 'slot');
      place(slot, [88 + i * 30, 144, 28, 28]);
      this.root.append(slot);
      this.slots.push(slot);
    }

    // 구슬 4칸: (240,146)부터 12×12, 2×2 배치
    this.orbs = data.config.regionOrder.map((region, i) => {
      const orb = el('div', 'orb');
      orb.dataset.region = region;
      place(orb, [240 + (i % 2) * 14, 146 + Math.floor(i / 2) * 14, 12, 12]);
      orb.setAttribute('aria-label', data.config.names[region]);
      this.root.append(orb);
      return orb;
    });

    // 화면 오른쪽 위 구석: 소리, 읽어주기, 전체화면
    // 장면을 덜 가리도록 작은 그림 버튼(누르기 쉬운 최소 크기 16×16)으로 두고, 이름은 마우스를 올리면 뜬다.
    this.soundBtn = this.button(this.corner, '', [266, 2, 16, 16], 'corner-btn');
    this.soundBtn.addEventListener('click', () => game.toggleSound());
    this.readBtn = this.button(this.corner, '', [284, 2, 16, 16], 'corner-btn');
    this.readBtn.addEventListener('click', () => game.toggleReadAloud());
    this.fullscreenBtn = this.button(this.corner, '', [302, 2, 16, 16], 'corner-btn');
    this.fullscreenBtn.addEventListener('click', () => game.screen.toggleFullscreen());
    const syncFullscreen = () => {
      const on = game.screen.isFullscreen;
      this.setCornerIcon(this.fullscreenBtn, on ? 'exitFullscreen' : 'fullscreen', on ? ui.exitFullscreen : ui.fullscreen);
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    syncFullscreen();

    // 끌고 있는 물건을 보여주는 그림자
    this.ghost = el('div', 'drag-ghost');
    this.ghost.hidden = true;
    document.body.append(this.ghost);
  }

  // 구석 버튼 그림과 이름(마우스를 올리면 뜨는 글자, 화면 읽기 프로그램용 이름)을 바꾼다.
  setCornerIcon(btn, icon, label) {
    if (btn.dataset.icon !== icon) {
      btn.innerHTML = iconSvg(icon);
      btn.dataset.icon = icon;
    }
    btn.title = label;
    btn.setAttribute('aria-label', label);
  }

  button(parent, text, rect, extraClass) {
    const btn = el('button', `ui-btn ${extraClass ?? ''}`.trim(), text);
    btn.type = 'button';
    place(btn, rect);
    parent.append(btn);
    return btn;
  }

  // 그림 버튼: 그림이 있으면 그림(이름은 마우스를 올리면 뜸), 없으면 지금처럼 글자 버튼
  iconButton(text, rect, src) {
    const btn = this.button(this.root, '', rect, 'icon-btn');
    btn.setAttribute('aria-label', text);
    btn.dataset.label = text;
    const img = el('img', 'btn-icon');
    img.alt = '';
    img.src = import.meta.env.BASE_URL + src;
    btn.append(img, el('span', 'btn-text', text));
    return btn;
  }

  // UI 그림 4장이 모두 있으면 나무 계기판 모양으로 바꾼다. 하나라도 없으면 원래 남색·금색 UI.
  loadTheme() {
    preloadImages(UI_IMAGES).then(() => {
      if (!UI_IMAGES.every((p) => getImage(p))) return;
      // 빌드된 CSS의 위치와 무관하게 이미 불러온 주머니 그림의 주소를 쓴다.
      const slot = getImage('assets/ui/ui_slot.png');
      this.root.style.setProperty('--slot-img', `url("${slot.src}")`);
      this.root.classList.add('themed');
      this.corner.classList.add('themed');
      this.root.parentElement?.classList.add('ui-wood');
    });
  }

  update(state, settings) {
    // 구슬: 얻은 지역은 포인트 색으로 채운다.
    for (const orb of this.orbs) {
      const got = state.orbs.includes(orb.dataset.region);
      orb.classList.toggle('got', got);
      orb.style.background = got ? REGION[orb.dataset.region][3] : '';
    }
    this.setCornerIcon(this.readBtn, settings.readAloud ? 'readOn' : 'readOff', settings.readAloud ? this.ui.readAloudOn : this.ui.readAloudOff);
    this.setCornerIcon(this.soundBtn, settings.sfx ? 'soundOn' : 'soundOff', settings.sfx ? this.ui.soundOn : this.ui.soundOff);
    this.renderInventory(state);
  }

  renderInventory(state) {
    this.slots.forEach((slot, i) => {
      const itemId = state.inventory[i];
      if (!itemId) {
        slot.replaceChildren();
        return;
      }
      // 선택이나 소리 설정만 바뀌면 같은 버튼을 유지해 키보드 초점이 사라지지 않게 한다.
      let btn = slot.firstElementChild;
      if (btn?.dataset.item !== itemId) {
        btn = el('button', 'inv-item');
        btn.type = 'button';
        btn.dataset.item = itemId;
        const name = this.game.itemName(itemId);
        btn.setAttribute('aria-label', name);
        btn.title = name;
        btn.append(itemIcon(itemId, name));
        this.bindDrag(btn, itemId);
        slot.replaceChildren(btn);
      }
      const selected = this.game.selectedItem === itemId;
      btn.classList.toggle('selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });
  }

  // 끌어 놓기와 눌러서 고르기를 함께 처리한다.
  bindDrag(btn, itemId) {
    const canUse = () => this.game.mode === 'idle' && !this.game.dialogue.active;
    btn.addEventListener('click', (e) => {
      // 키보드와 보조 기술의 클릭. 포인터는 아래에서 끌기와 구별한다.
      if (e.detail === 0 && canUse()) this.game.selectItem(itemId);
    });
    btn.addEventListener('pointerdown', (e) => {
      if (!canUse() || e.button !== 0) return;
      e.preventDefault();
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        // 포인터를 붙잡지 못해도 끌기는 계속한다.
      }
      const start = { x: e.clientX, y: e.clientY };
      let dragging = false;
      const move = (ev) => {
        if (!dragging && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > DRAG_START_PX) {
          dragging = true;
          this.ghost.replaceChildren(itemIcon(itemId, this.game.itemName(itemId)));
          this.ghost.hidden = false;
        }
        if (dragging) {
          this.ghost.style.left = `${ev.clientX}px`;
          this.ghost.style.top = `${ev.clientY}px`;
        }
      };
      const up = (ev) => {
        btn.removeEventListener('pointermove', move);
        btn.removeEventListener('pointerup', up);
        btn.removeEventListener('pointercancel', up);
        this.ghost.hidden = true;
        if (ev.type === 'pointercancel' || !canUse()) return;
        if (!dragging) {
          this.game.selectItem(itemId);
          return;
        }
        // 놓은 자리 아래의 클릭 영역을 찾는다.
        const target = document
          .elementsFromPoint(ev.clientX, ev.clientY)
          .find((node) => node.classList?.contains('hotspot'));
        if (target?._hotspot) this.game.useItem(target._hotspot, itemId);
      };
      btn.addEventListener('pointermove', move);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
    });
  }

  // 받아칠 말을 배우면 수첩 버튼이 반짝이고 「+1」이 뜬다(1초).
  flashNotebook() {
    const plus = el('span', 'plus-one', this.ui.plusOne);
    this.notebookBtn.append(plus);
    this.notebookBtn.classList.remove('flash');
    void this.notebookBtn.offsetWidth;
    this.notebookBtn.classList.add('flash');
    setTimeout(() => plus.remove(), 1000);
  }

  setVisible(visible) {
    this.root.hidden = !visible;
  }
}

// 물건 아이콘: 그림 파일이 있으면 그림, 없으면 색 상자에 이름 첫 글자
export function itemIcon(itemId, name) {
  const wrap = el('span', 'item-icon');
  const fallback = el('span', 'item-fallback', [...name][0] ?? '?');
  const img = el('img');
  img.alt = '';
  img.src = `${import.meta.env.BASE_URL}assets/item/${itemId}.png`;
  img.hidden = true;
  img.onload = () => {
    img.hidden = false;
    fallback.hidden = true;
  };
  wrap.append(img, fallback);
  return wrap;
}
