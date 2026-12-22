// 클릭 영역 4종(npc, item, fx, exit)을 투명한 HTML 버튼으로 장면 위에 깐다.
// 마우스를 올리면 커서가 바뀌고 이름이 뜬다. 그림이 없는 주민은 이름표를 보여준다.
import { el, place } from './screen.js';
import { getImage } from './assets.js';
import { npcPath, RANI_GAP } from './scene.js';

export class Hotspots {
  constructor(overlay, data, game) {
    this.data = data;
    this.game = game;
    this.labels = el('div', 'label-layer');
    this.layer = el('div', 'hs-layer');
    this.tip = el('div', 'tip');
    this.tip.hidden = true;
    overlay.append(this.labels, this.layer, this.tip);
    this.npcLabels = [];
    this.pinLabels = new Map(); // 지도 핀 id → 이름표 (설명이 뜨는 동안 숨김)
    this.playerLabels = [];
  }

  nameOf(h) {
    if (h.type === 'npc') return this.data.config.characters[h.id] ?? h.id;
    if (h.type === 'item') return this.game.itemName(h.item);
    return h.label ?? '';
  }

  // extra: 이 장면에 숨어 있는 물건 클릭 영역
  build(scene, extra = []) {
    this.layer.replaceChildren();
    this.labels.replaceChildren();
    this.npcLabels = [];
    this.pinLabels.clear();
    this.playerLabels = [];
    this.hideTip();

    for (const h of [...(scene.hotspots || []), ...extra]) {
      const name = this.nameOf(h);
      const btn = el('button', `hotspot hotspot-${h.type}`);
      btn._hotspot = h;
      btn.type = 'button';
      btn.setAttribute('aria-label', name);
      place(btn, h.rect);
      if (this.game.isLocked(h)) btn.classList.add('locked');
      btn.addEventListener('pointerenter', () => this.showTip(h));
      btn.addEventListener('pointerleave', () => this.hideTip());
      btn.addEventListener('focus', () => this.showTip(h));
      btn.addEventListener('blur', () => this.hideTip());
      btn.addEventListener('click', () => this.game.onHotspot(h));
      this.layer.append(btn);

      // 지도 핀과 그림 없는 주민에는 이름표를 붙인다.
      if (h.type === 'npc' || h.style === 'pin') {
        const label = el('div', 'label', name);
        const [x, y, w] = h.rect;
        place(label, [x + w / 2, y - 1]);
        this.labels.append(label);
        if (h.type === 'npc') this.npcLabels.push({ h, label });
        else this.pinLabels.set(h, label);
      }
    }

    if (!scene.noPlayer) {
      const chars = this.data.config.characters;
      for (const key of ['hwanggu', 'rani']) {
        const label = el('div', 'label label-small', chars[key]);
        this.labels.append(label);
        this.playerLabels.push({ key, label, lastX: null, lastTop: null });
      }
    }
  }

  // 그림이 생기면 이름표를 숨기고, 황구·라니 이름표는 위치가 바뀔 때만 옮긴다.
  update(player) {
    // 대화 중에는 말풍선과 겹치지 않게 주민 이름표를 숨긴다.
    const talking = this.game.dialogue?.active;
    for (const { h, label } of this.npcLabels) label.hidden = talking || Boolean(getImage(npcPath(h)));
    if (!player) return;
    for (const entry of this.playerLabels) {
      const { key, label } = entry;
      const hasImg = Boolean(getImage(`assets/ch/ch_${key}_idle.png`));
      label.hidden = hasImg;
      if (hasImg) continue;
      const x = Math.round(key === 'hwanggu' ? player.x : player.x - player.facing * RANI_GAP);
      const top = key === 'hwanggu' ? player.y - 41 : player.y - 33;
      if (entry.lastX === x && entry.lastTop === top) continue;
      entry.lastX = x;
      entry.lastTop = top;
      place(label, [x, top]);
    }
  }

  showTip(h, extra) {
    const name = this.nameOf(h);
    if (!name) return;
    const locked = this.game.isLocked(h);
    // 핀 이름표 자리에 설명이 뜨므로, 겹치지 않게 그 이름표는 잠깐 숨긴다.
    for (const [pin, label] of this.pinLabels) label.hidden = pin === h;
    const ui = this.data.dialogue.ui;
    // 구슬 4개가 다 필요한 곳(연못)은 무엇을 해야 열리는지 알려 준다.
    const lockText = h.unlock === 'all' ? ui.lockedAll ?? ui.locked : ui.locked;
    this.tip.textContent = extra ?? (locked ? `${name} · ${lockText}` : name);
    this.tip.hidden = false;
    // 화면 가장자리에 닿으면 안쪽으로 민다.
    const s = this.game.screen.scale;
    const [x, y, w] = h.rect;
    const width = this.tip.offsetWidth;
    const height = this.tip.offsetHeight;
    const left = Math.max(0, Math.min(320 * s - width, (x + w / 2) * s - width / 2));
    const top = Math.max(0, y * s - height - s * 2);
    this.tip.style.left = `${left}px`;
    this.tip.style.top = `${top}px`;
  }

  hideTip() {
    this.tip.hidden = true;
    for (const label of this.pinLabels?.values() ?? []) label.hidden = false;
  }

  setVisible(visible) {
    this.layer.hidden = !visible;
    this.labels.hidden = !visible;
    if (!visible) this.hideTip();
  }
}
