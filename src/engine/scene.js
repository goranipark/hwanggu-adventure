// 장면 그리기: 디자인 가이드의 7층 중 캔버스에 그리는 1~5층을 맡는다.
// 1 배경 → 2 뒤쪽 클릭 반응 → 3 주민·악당 → 4 황구·라니 → 5 앞쪽 장식
// (6 대사, 7 하단 UI는 HTML 층이 맡는다)
import { getImage } from './assets.js';
import { REGION, CHARACTER, UI } from './palette.js';

export const SCENE_W = 320;
export const SCENE_H = 136;
export const GROUND_Y = 91; // 장면 아래 1/3이 걷는 바닥

// 클릭 반응 움직임의 길이(초)
// 라니가 황구 중심에서 떨어져 서는 거리. 황구(45) 반폭 + 라니(24) 반폭보다 커야 둘이 겹치지 않는다.
export const RANI_GAP = 40;
export const FX_TIME = { shake: 0.36, hop: 0.4, sparkle: 0.4 };

// 장면 id(sky_1)를 파일 이름 번호(sky_01)로 바꾼다.
export function sceneCode(scene) {
  const [region, num = '1'] = scene.id.split('_');
  return `${region}_${num.padStart(2, '0')}`;
}

export function fxPath(scene, h) {
  return `assets/fx/fx_${sceneCode(scene)}_${h.id}.png`;
}

// 하단 UI 그림(나무 계기판·그림 버튼·물건 칸)
export const UI_IMAGES = ['panel', 'sniff', 'notebook', 'slot'].map((n) => `assets/ui/ui_${n}.png`);

// 게임에 쓰는 그림 파일 목록(시작할 때 미리 불러오기용)
export function allImagePaths(data) {
  const paths = [];
  const states = (villain) => (villain ? ['idle', 'blink', 'talk', 'hit'] : ['idle', 'blink', 'talk']);
  const addCh = (sprite, villain) => states(villain).forEach((s) => paths.push(`assets/ch/${sprite}_${s}.png`));
  addCh('ch_hwanggu', true);
  addCh('ch_rani', false);
  for (let i = 1; i <= 4; i++) paths.push(`assets/ch/ch_hwanggu_walk_${i}.png`);
  for (const scene of data.scenes.scenes) {
    if (scene.bg) paths.push(`assets/bg/${scene.bg}`);
    for (const h of scene.hotspots || []) {
      if (h.type === 'npc') addCh(h.sprite, Boolean(h.duel || h.villain));
      if (h.type === 'fx') paths.push(fxPath(scene, h));
    }
  }
  for (const it of data.puzzles.items) paths.push(`assets/item/${it.id}.png`);
  paths.push(...UI_IMAGES);
  return paths;
}

export function npcPath(h) {
  return `assets/ch/${h.sprite}_idle.png`;
}

// view: { player, fx(Map), time, isLocked(fn) }
export function drawScene(ctx, scene, ox, view) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, SCENE_W, SCENE_H);
  ctx.clip();
  ctx.translate(ox, 0);

  drawBackground(ctx, scene);
  const hotspots = scene.hotspots || [];

  // 2층: 뒤쪽 클릭 반응 조각, 출구 표시, 숨은 물건
  for (const h of hotspots) if (h.type === 'fx' && h.layer !== 'front') drawFx(ctx, scene, h, view);
  for (const h of hotspots) if (h.type === 'exit') drawExit(ctx, scene, h, view.isLocked(h), view.orbAt?.(h));
  for (const it of view.items || []) drawSprite(ctx, `assets/item/${it.item}.png`, it.rect, UI.highlight, false);
  // 3층: 주민·악당 (말하는 동안 입 벌림·닫힘을 0.12초마다 바꾼다)
  for (const h of hotspots) {
    if (h.type !== 'npc') continue;
    // 결투에서 휘청이거나 통통 튈 때의 위치 차이
    const [ox2, oy2] = view.npcOffset?.(h) ?? [0, 0];
    const [x, y, w, hh] = h.rect;
    const villain = Boolean(h.duel || h.villain);
    drawCharacter(ctx, h.sprite, [x + ox2, y + oy2, w, hh], {
      color: villain ? CHARACTER.villain : CHARACTER.npc,
      eye: villain ? CHARACTER.villainEye : UI.outline,
      time: view.time,
      seed: h.id,
      talking: view.talking === h.id,
      hit: Boolean(view.npcHit?.(h)),
      // 그림은 오른쪽을 보고 있으므로, 황구보다 오른쪽에 있으면 뒤집어 황구 쪽을 보게 한다.
      flip: view.player ? x + w / 2 > view.player.x : false
    });
  }
  // 4층: 황구·라니
  if (view.player) drawPlayer(ctx, view.player, view.time, view.talking);
  // 물건을 주우면 황구 머리 위로 떠올랐다가 사라진다(0.8초).
  if (view.player && view.pickup) drawPickup(ctx, view.player, view.pickup, view.time);
  // 5층: 앞쪽 장식
  for (const h of hotspots) if (h.type === 'fx' && h.layer === 'front') drawFx(ctx, scene, h, view);

  ctx.restore();
}

function drawBackground(ctx, scene) {
  const img = getImage(`assets/bg/${scene.bg}`);
  if (img) {
    ctx.drawImage(img, 0, 0);
    return;
  }
  // 그림이 없으면 지역 색으로 하늘·바닥을 나눠 칠한다.
  const [dark, mid, light] = REGION[scene.region] || REGION.map;
  ctx.fillStyle = mid;
  ctx.fillRect(0, 0, SCENE_W, GROUND_Y);
  ctx.fillStyle = dark;
  ctx.fillRect(0, GROUND_Y, SCENE_W, SCENE_H - GROUND_Y);
  ctx.fillStyle = light;
  ctx.fillRect(0, GROUND_Y, SCENE_W, 1);
}

// 캐릭터마다 숨쉬기·깜빡임 시점을 어긋나게 하는 값 (0~1)
function phaseOf(seed) {
  let n = 0;
  for (const ch of String(seed)) n = (n * 31 + ch.charCodeAt(0)) % 997;
  return n / 997;
}

// 숨쉬기: 0.8초 주기로 1px 위아래
function breathOf(time, seed) {
  return Math.floor((time + phaseOf(seed) * 0.8) / 0.4) % 2 === 0 ? 0 : -1;
}

// 눈 깜빡임: 3~6초마다 0.12초
function blinkingOf(time, seed) {
  const p = phaseOf(seed);
  const period = 3 + p * 3;
  return (time + p * 10) % period < 0.12;
}

// 캐릭터 한 명 그리기: 상태(휘청임·입 벌림·눈 감음·기본) 그림을 고르고, 없으면 기본 그림, 그것도 없으면 색 상자.
// opts: { color, eye, time, seed, talking, hit, flip }
function drawCharacter(ctx, sprite, [x, y, w, h], opts) {
  const { time, seed } = opts;
  const shadowImg = getImage(`assets/ch/${sprite}_idle.png`);
  // 발밑 그림자(물속에 사는 잉어 할머니는 빼고). 숨쉬기와 상관없이 땅에 붙어 있다.
  if (!NO_SHADOW.has(sprite)) drawShadow(ctx, x + w / 2, y + h, shadowImg ? shadowImg.width : w);
  const dy = breathOf(time, seed);
  const mouthOpen = opts.talking && Math.floor(time / 0.12) % 2 === 0;
  const blink = blinkingOf(time, seed);
  const state = opts.hit ? 'hit' : mouthOpen ? 'talk' : blink ? 'blink' : 'idle';
  const img = getImage(`assets/ch/${sprite}_${state}.png`) || getImage(`assets/ch/${sprite}_idle.png`);
  if (img) {
    const dx = Math.round(x + (w - img.width) / 2);
    const top = Math.round(y + h - img.height) + dy;
    drawImage(ctx, img, dx, top, opts.flip);
    return;
  }
  // 색 상자: 숨쉴 때 윗부분만 1px 오르내리고, 눈과 입을 그려 살아 있는 느낌을 낸다.
  box(ctx, x, y + dy, w, h - dy, opts.color);
  drawFace(ctx, [x, y + dy, w], { ...opts, blink, mouthOpen });
}

function drawFace(ctx, [x, y, w], { eye, blink, mouthOpen, hit, flip }) {
  const lean = flip ? -1 : 0;
  const ey = y + Math.min(7, Math.max(3, Math.round(w / 4)));
  const ex1 = Math.round(x + w * 0.3) + lean;
  const ex2 = Math.round(x + w * 0.7) - 2 + lean;
  ctx.fillStyle = eye;
  if (hit) {
    // 휘청일 때는 눈을 질끈 감은 모양(가로줄 두 개)
    ctx.fillRect(ex1 - 1, ey + 1, 3, 1);
    ctx.fillRect(ex2, ey + 1, 3, 1);
  } else if (blink) {
    ctx.fillRect(ex1, ey + 1, 2, 1);
    ctx.fillRect(ex2, ey + 1, 2, 1);
  } else {
    if (eye !== UI.outline) {
      // 밝은 눈(악당의 형광 연두)은 테두리를 둘러야 밝은 몸 위에서 보인다.
      ctx.fillStyle = UI.outline;
      ctx.fillRect(ex1 - 1, ey - 1, 4, 4);
      ctx.fillRect(ex2 - 1, ey - 1, 4, 4);
      ctx.fillStyle = eye;
    }
    ctx.fillRect(ex1, ey, 2, 2);
    ctx.fillRect(ex2, ey, 2, 2);
  }
  if (mouthOpen) {
    ctx.fillStyle = UI.outline;
    ctx.fillRect(Math.round(x + w / 2) - 2 + lean, ey + 5, 4, 2);
  }
}

function drawPickup(ctx, p, pickup, time) {
  const t = time - pickup.t0;
  if (t > 0.8) return;
  const x = Math.round(p.x) - 8;
  const y = Math.round(p.y) - 58 - Math.round(t * 12);
  ctx.globalAlpha = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.2;
  drawSprite(ctx, `assets/item/${pickup.item}.png`, [x, y, 16, 16], UI.highlight, false);
  ctx.globalAlpha = 1;
}

// 그림이 있으면 발 위치(사각형 아래 가운데)에 맞춰 그리고, 없으면 색 상자를 그린다.
function drawSprite(ctx, path, [x, y, w, h], color, flip) {
  const img = getImage(path);
  if (img) {
    const dx = Math.round(x + (w - img.width) / 2);
    const dy = Math.round(y + h - img.height);
    drawImage(ctx, img, dx, dy, flip);
    return;
  }
  box(ctx, x, y, w, h, color);
}

function drawImage(ctx, img, x, y, flip) {
  if (!flip) {
    ctx.drawImage(img, x, y);
    return;
  }
  ctx.save();
  ctx.translate(x + img.width, y);
  ctx.scale(-1, 1);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

// 1픽셀 외곽선이 있는 색 상자
function box(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = UI.outline;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

// 클릭 반응 움직임에 따른 위치 차이
function fxOffset(anim, time) {
  if (!anim) return [0, 0, -1];
  const t = time - anim.t0;
  if (anim.action === 'shake') {
    // 좌우 2px, 3회
    const step = Math.floor(t / 0.06);
    return [step < 6 ? (step % 2 === 0 ? 2 : -2) : 0, 0, -1];
  }
  if (anim.action === 'hop') {
    // 8px 튀어 오르기
    const p = Math.min(1, t / FX_TIME.hop);
    return [0, -Math.round(Math.sin(Math.PI * p) * 8), -1];
  }
  // 반짝임: 4장을 0.1초씩
  return [0, 0, Math.min(3, Math.floor(t / 0.1))];
}

function drawFx(ctx, scene, h, view) {
  const [x, y, w, hh] = h.rect;
  let [dx, dy, sparkle] = fxOffset(view.fx.get(h.id), view.time);
  const img = getImage(fxPath(scene, h));
  // 배경에서 오린 조각은 원래 그림이 뒤에 남아 있어서, 튀어 오르기를 3px로 줄여 겹쳐 보이지 않게 한다.
  if (img) dy = Math.round((dy * 3) / 8);
  // 누르는 곳을 오린 그림보다 넉넉하게 잡은 곳도 있어서, 그림은 그 가운데(원래 자리)에 놓는다.
  if (img) ctx.drawImage(img, x + Math.floor((w - img.width) / 2) + dx, y + Math.floor((hh - img.height) / 2) + dy);
  else if (!hasBackground(scene)) {
    // 배경 그림이 있으면 조각 없이 반짝임만 보인다(누르는 자리는 그대로).
    const [, , light] = REGION[scene.region] || REGION.map;
    box(ctx, x + dx, y + dy, w, hh, light);
  }
  if (sparkle >= 0) drawSparkle(ctx, x + w / 2, y + hh / 2, sparkle, (REGION[scene.region] || REGION.map)[3]);
}

function hasBackground(scene) {
  return Boolean(getImage(`assets/bg/${scene.bg}`));
}

// 지도 핀: 외곽선 있는 둥근 머리 + 뾰족한 아래 (가로 7, 세로 11, 끝이 (cx, cy))
function drawPin(ctx, cx, cy, color) {
  const rows = [
    [2, 3], [1, 5], [0, 7], [0, 7], [0, 7], [1, 5], [2, 3], [2, 3], [3, 1], [3, 1]
  ];
  const top = cy - rows.length;
  rows.forEach(([off, len], i) => {
    ctx.fillStyle = UI.outline;
    ctx.fillRect(cx - 4 + off, top + i, len + 2, 1);
  });
  ctx.fillStyle = UI.outline;
  ctx.fillRect(cx - 2, top - 1, 5, 1);
  rows.forEach(([off, len], i) => {
    if (i >= rows.length - 1) return;
    ctx.fillStyle = color;
    ctx.fillRect(cx - 3 + off, top + i, len, 1);
  });
  ctx.fillStyle = UI.text;
  ctx.fillRect(cx - 1, top + 2, 2, 2);
}

// 반짝임 4장: 십자 모양이 커졌다 작아진다.
function drawSparkle(ctx, cx, cy, frame, color) {
  const size = [2, 4, 6, 3][frame];
  cx = Math.round(cx);
  cy = Math.round(cy);
  ctx.fillStyle = color;
  ctx.fillRect(cx - size, cy, size * 2 + 1, 1);
  ctx.fillRect(cx, cy - size, 1, size * 2 + 1);
}

// orb: 이 핀의 지역에서 되찾은 구슬 (지역 id, 없으면 undefined)
function drawExit(ctx, scene, h, locked, orb) {
  const [x, y, w, hh] = h.rect;
  if (h.style === 'pin') {
    // 마을 지도의 지역 표시 핀
    const pinColor = (REGION.map)[3];
    if (hasBackground(scene)) {
      // 지도 그림이 있으면 건물을 가리지 않게 작은 깃발 핀만 꽂는다(누르는 자리는 그대로).
      const px = Math.round(x + w / 2);
      const py = Math.round(y + hh / 2);
      drawPin(ctx, px, py, locked ? UI.disabled : pinColor);
      if (orb) box(ctx, px + 4, py - 12, 7, 7, (REGION[orb] || REGION.map)[3]);
      return;
    }
    box(ctx, x, y, w, hh, locked ? UI.disabled : pinColor);
    // 구슬을 되찾은 지역은 핀 오른쪽 위에 그 지역 색 구슬을 단다.
    if (orb) {
      const color = (REGION[orb] || REGION.map)[3];
      box(ctx, x + w - 6, y - 4, 10, 10, color);
    }
    return;
  }
  // 장면 가장자리 이동 화살표
  ctx.fillStyle = locked ? UI.disabled : UI.gold;
  const cy = Math.round(y + hh / 2);
  const left = x + w / 2 < SCENE_W / 2;
  for (let i = 0; i < 8; i++) {
    const len = i * 2 + 1;
    const col = left ? x + 3 + i : x + w - 4 - i;
    ctx.fillRect(col, cy - i, 1, len);
  }
}

// 발밑 그림자를 그리지 않는 캐릭터: 물에 몸이 잠겨 있다.
const NO_SHADOW = new Set(['ch_carp']);

// 발밑 그림자: 픽셀 타원 3줄(가운데 줄이 가장 넓음). 캐릭터 폭의 70%쯤, 반투명 외곽선 색.
function drawShadow(ctx, cx, footY, width) {
  const w = Math.max(8, Math.round(width * 0.7));
  ctx.save();
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = UI.outline;
  const rows = [
    [Math.round(w * 0.7), -2],
    [w, -1],
    [Math.round(w * 0.7), 0]
  ];
  for (const [rw, dy] of rows) ctx.fillRect(Math.round(cx - rw / 2), Math.round(footY) + dy, rw, 1);
  ctx.restore();
}

// talking: 지금 말하는 캐릭터 id (황구·라니 입 움직임)
function drawPlayer(ctx, p, time, talking) {
  const x = Math.round(p.x);
  const y = Math.round(p.y);
  const flip = p.facing < 0;
  // 라니는 황구 뒤를 따라온다.
  const rx = x - p.facing * RANI_GAP;
  drawCharacter(ctx, 'ch_rani', [rx - 10, y - 32, 20, 32], {
    color: CHARACTER.rani, eye: UI.outline, time, seed: 'rani', talking: talking === 'rani', flip
  });

  if (p.walking) {
    // 걷기 4장(초당 8장): 1 왼발 → 3 모음 → 2 오른발 → 4 모음.
    // 3·4번이 없으면 1·2번만 돌리고, 그것도 없으면 기본 그림을 통통 튀게.
    const order = getImage('assets/ch/ch_hwanggu_walk_3.png') && getImage('assets/ch/ch_hwanggu_walk_4.png') ? [1, 3, 2, 4] : [1, 2];
    const frame = order[Math.floor(time * 8) % order.length];
    const img = getImage(`assets/ch/ch_hwanggu_walk_${frame}.png`) || getImage('assets/ch/ch_hwanggu_idle.png');
    const bob = Math.floor(time * 8) % 2;
    drawShadow(ctx, x, y, img ? img.width : 28);
    if (img) {
      drawImage(ctx, img, Math.round(x - img.width / 2), y - img.height - bob, flip);
      return;
    }
    box(ctx, x - 14, y - 40 - bob, 28, 40, CHARACTER.hwanggu);
    ctx.fillStyle = CHARACTER.hwangguChest;
    ctx.fillRect(x - 13, y - 26 - bob, 26, 2);
    return;
  }
  drawCharacter(ctx, 'ch_hwanggu', [x - 14, y - 40, 28, 40], {
    color: CHARACTER.hwanggu, eye: UI.outline, time, seed: 'hwanggu', talking: talking === 'hwanggu', flip,
    hit: p.droop
  });
  // 색 상자일 때만 크림색 가슴 띠를 그린다.
  if (!getImage('assets/ch/ch_hwanggu_idle.png')) {
    ctx.fillStyle = CHARACTER.hwangguChest;
    ctx.fillRect(x - 13, y - 26 + breathOf(time, 'hwanggu'), 26, 2);
  }
}
