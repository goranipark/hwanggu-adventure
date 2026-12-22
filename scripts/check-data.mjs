// 데이터·그림·소리 정합성 검사 스크립트
// 실행: npm run check  (또는 node scripts/check-data.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { SONGS } from '../src/systems/sound.js';
import { RANI_GAP, SCENE_W } from '../src/engine/scene.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA_DIR = path.join(ROOT, 'public', 'data');
const ASSETS_DIR = path.join(ROOT, 'public', 'assets');

const errors = [];
const fail = (msg) => errors.push(msg);

const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), 'utf8'));

function pngSize(file) {
  const buf = fs.readFileSync(file);
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

function overlaps(a, b) {
  return a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
}

const config = readJson('config');
const scenes = readJson('scenes');
const puzzles = readJson('puzzles');
const rebuttals = readJson('rebuttals');
const dialogue = readJson('dialogue');
const missions = readJson('missions');
const credits = readJson('credits');

// 1. 그림 파일 누락·미사용 및 크기 검사
const expected = new Set();
const states = (villain) => (villain ? ['idle', 'blink', 'talk', 'hit'] : ['idle', 'blink', 'talk']);
const addCh = (sprite, villain) => states(villain).forEach((s) => expected.add(`ch/${sprite}_${s}.png`));
addCh('ch_hwanggu', true);
addCh('ch_rani', false);
for (let i = 1; i <= 4; i++) expected.add(`ch/ch_hwanggu_walk_${i}.png`);

for (const sc of scenes.scenes) {
  if (sc.bg) expected.add(`bg/${sc.bg}`);
  const [region, num = '1'] = sc.id.split('_');
  const code = `${region}_${num.padStart(2, '0')}`;
  for (const h of sc.hotspots || []) {
    if (h.type === 'npc') addCh(h.sprite, Boolean(h.duel || h.villain));
    if (h.type === 'fx') expected.add(`fx/fx_${code}_${h.id}.png`);
  }
}
for (const it of puzzles.items) expected.add(`item/${it.id}.png`);
for (const u of ['panel', 'sniff', 'notebook', 'slot']) expected.add(`ui/ui_${u}.png`);

for (const rel of expected) {
  if (!fs.existsSync(path.join(ASSETS_DIR, rel))) fail(`빠진 그림 파일: public/assets/${rel}`);
}

for (const dir of ['bg', 'ch', 'fx', 'item', 'ui']) {
  for (const f of fs.readdirSync(path.join(ASSETS_DIR, dir))) {
    if (f === '.gitkeep') continue;
    const rel = `${dir}/${f}`;
    if (!expected.has(rel)) fail(`쓰이지 않는 그림 파일: public/assets/${rel}`);
    if (dir === 'bg' && f.endsWith('.png')) {
      const sz = pngSize(path.join(ASSETS_DIR, rel));
      if (!sz || sz[0] !== 320 || sz[1] !== 136) fail(`배경 크기 이상(${rel}): ${sz?.join('x')}`);
    }
    if (dir === 'item' && f.endsWith('.png')) {
      const sz = pngSize(path.join(ASSETS_DIR, rel));
      if (!sz || sz[0] !== 16 || sz[1] !== 16) fail(`물건 그림 크기 이상(${rel}): ${sz?.join('x')}`);
    }
  }
}

const UI_SIZES = {
  'ui/ui_panel.png': [320, 44],
  'ui/ui_sniff.png': [36, 36],
  'ui/ui_notebook.png': [44, 36],
  'ui/ui_slot.png': [28, 28]
};
for (const [rel, [ew, eh]] of Object.entries(UI_SIZES)) {
  const full = path.join(ASSETS_DIR, rel);
  if (!fs.existsSync(full)) continue;
  const sz = pngSize(full);
  if (!sz || sz[0] !== ew || sz[1] !== eh) fail(`UI 그림 크기 이상(${rel}): ${sz?.join('x')} (기대 ${ew}x${eh})`);
}

// 2. 장면·대화·퍼즐·결투 참조 검사
const sceneIds = new Set(scenes.scenes.map((s) => s.id));
const puzzleIds = new Set(puzzles.puzzles.map((p) => p.id));
const itemIds = new Set(puzzles.items.map((it) => it.id));
const rbIds = new Set(rebuttals.rebuttals.map((r) => r.id));
const dlgIds = new Set(dialogue.npcs.map((d) => d.id));
const charIds = new Set(Object.keys(config.characters));

// 서 있는 캐릭터가 물건을 가리지 않도록 모든 입구에서 검사한다.
function idleSize(id) {
  const file = path.join(ASSETS_DIR, 'ch', `ch_${id}_idle.png`);
  const size = fs.existsSync(file) && pngSize(file);
  if (!size) fail(`기본 그림 크기 확인 불가: ${id}`);
  return size;
}
const heroSize = idleSize('hwanggu');
const raniSize = idleSize('rani');
function standingRect(x, y, [w, h]) {
  return [Math.round(x - w / 2), y - h - 1, w, h + 1];
}

for (const sc of scenes.scenes) {
  const hs = sc.hotspots || [];
  for (const h of hs) {
    if (h.type === 'exit' && !sceneIds.has(h.to)) fail(`없는 출구 대상: ${sc.id}.${h.id} -> ${h.to}`);
    if (h.type === 'npc') {
      if (!charIds.has(h.id)) fail(`캐릭터 이름 누락: ${sc.id}.${h.id}`);
      if (h.dialogue && !dlgIds.has(h.dialogue)) fail(`없는 대화 id: ${sc.id}.${h.id} -> ${h.dialogue}`);
      if (h.duel && !dialogue.duels[h.duel]) fail(`없는 결투 id: ${sc.id}.${h.id} -> ${h.duel}`);
    }
  }
  for (const k of Object.keys(sc.spawn || {})) {
    const from = k.replace(/^from_/, '');
    if (!sceneIds.has(from)) fail(`없는 spawn 출발 장면: ${sc.id}.${k}`);
  }
  for (const [si, slot] of (sc.itemSlots || []).entries()) {
    for (const [entrance, [x, y]] of Object.entries(sc.spawn ?? {})) {
      const rx = x + (x > SCENE_W / 2 ? RANI_GAP : -RANI_GAP);
      if ((heroSize && overlaps(slot, standingRect(x, y, heroSize))) ||
          (raniSize && overlaps(slot, standingRect(rx, y, raniSize)))) {
        fail(`캐릭터가 물건을 가림: ${sc.id}.itemSlots[${si}] (${entrance})`);
      }
    }
    for (const h of hs) {
      if (overlaps(slot, h.rect)) fail(`물건 자리 겹침: ${sc.id}.itemSlots[${si}] ↔ ${h.type}:${h.id}`);
    }
  }
  for (let i = 0; i < hs.length; i++) {
    for (let j = i + 1; j < hs.length; j++) {
      const a = hs[i];
      const b = hs[j];
      if (a.cameo || b.cameo || a.duel || b.duel) continue;
      if (overlaps(a.rect, b.rect)) fail(`핫스팟 겹침: ${sc.id} ${a.type}:${a.id} ↔ ${b.type}:${b.id}`);
    }
  }
}

for (const n of dialogue.npcs) {
  if (n.needItem && !itemIds.has(n.needItem)) fail(`없는 필요 물건: ${n.id} -> ${n.needItem}`);
  for (const c of n.choices) {
    if (c.action === 'puzzle' && !puzzleIds.has(c.puzzle)) fail(`없는 퍼즐 참조: ${n.id} -> ${c.puzzle}`);
    if (c.action === 'teach' && !rbIds.has(c.rebuttal)) fail(`없는 받아칠 말 참조: ${n.id} -> ${c.rebuttal}`);
  }
}
for (const rb of rebuttals.rebuttals) {
  if (!charIds.has(rb.teacher)) fail(`받아칠 말 스승 이름 누락: ${rb.id} -> ${rb.teacher}`);
}
for (const it of puzzles.items) {
  if (!puzzleIds.has(it.puzzle)) fail(`물건이 가리키는 퍼즐 없음: ${it.id} -> ${it.puzzle}`);
}

// 3. 퍼즐 데이터 무결성 검사
for (const p of puzzles.puzzles) {
  const vids = new Set();
  for (const v of p.versions) {
    if (vids.has(v.id)) fail(`중복 퍼즐 버전: ${p.id}.${v.id}`);
    vids.add(v.id);
    if (v.type === 'order') {
      const cids = new Set(v.cards.map((c) => c.id));
      if (v.answer.length !== v.cards.length) fail(`order 정답 길이 불일치: ${p.id}.${v.id}`);
      for (const a of v.answer) if (!cids.has(a)) fail(`order 없는 카드 id: ${p.id}.${v.id} -> ${a}`);
    }
    if (v.type === 'sort') {
      const bids = new Set(v.buckets.map((b) => b.id));
      for (const c of v.cards) if (!bids.has(c.bucket)) fail(`sort 없는 바구니: ${p.id}.${v.id}.${c.id}`);
    }
    if (v.type === 'select') {
      const ok = v.cards.filter((c) => c.correct).length;
      if (ok === 0 || ok === v.cards.length) fail(`select 정답 수 이상: ${p.id}.${v.id} (${ok}/${v.cards.length})`);
    }
    if (v.type === 'match') {
      const rids = new Set(v.right.map((r) => r.id));
      for (const l of v.left) if (!rids.has(v.pairs[l.id])) fail(`match 짝 오류: ${p.id}.${v.id}.${l.id}`);
    }
    if (v.type === 'find') {
      const ok = v.spots.filter((s) => s.correct).length;
      if (ok === 0) fail(`find 정답 없음: ${p.id}.${v.id}`);
      for (let i = 0; i < v.spots.length; i++) {
        for (let j = i + 1; j < v.spots.length; j++) {
          const a = v.spots[i];
          const b = v.spots[j];
          if (a.label && b.label) {
            if (overlaps([a.x, a.y, a.w, a.h], [b.x, b.y, b.w, b.h])) {
              fail(`find 칸 겹침: ${p.id}.${v.id} ${a.id} ↔ ${b.id}`);
            }
          } else {
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (d < 12) fail(`find 별 너무 가까움: ${p.id}.${v.id} ${a.id} ↔ ${b.id} (${d.toFixed(1)})`);
          }
        }
      }
    }
    if (v.type === 'choose') {
      const ok = v.options.filter((o) => o.correct).length;
      if (ok !== 1) fail(`choose 정답 개수 이상: ${p.id}.${v.id} (${ok})`);
      if (v.options.length < 3) fail(`choose 보기 너무 적음: ${p.id}.${v.id} (${v.options.length})`);
    }
  }
}

// 특별 임무는 진행에 꼭 필요하므로 담당 주민과 정답을 실제로 고를 수 있는지 검사한다.
for (const key of [...config.regionOrder, 'pond']) {
  const def = missions[key];
  if (!def?.steps?.length) {
    fail(`특별 임무 누락: ${key}`);
    continue;
  }
  const host = scenes.scenes.filter((s) => s.region === key)
    .flatMap((s) => s.hotspots ?? []).find((h) => h.id === def.host);
  const npc = dialogue.npcs.find((d) => d.id === host?.dialogue);
  if (!npc || !npc.choices.some((c) => c.action === (key === 'pond' ? 'final' : 'puzzle'))) {
    fail(`특별 임무 담당 주민 확인: ${key}.${def.host}`);
  }
  for (const [i, step] of def.steps.entries()) {
    const valid = (list, index) => Number.isInteger(index) && Boolean(list?.[index]);
    if (key === 'stream' && (!valid(def.nodes, step.from) || !valid(def.nodes, step.to) || step.from === step.to)) {
      fail(`먹이 그물 연결 오류: ${i}`);
    }
    if (key === 'lab' && (!valid(def.water, step.water) || !valid(def.sizes, step.size))) fail(`풍선 실험 조건 오류: ${i}`);
    if (key === 'farm' && !valid(step.reasons, step.reason)) fail(`농장 대책 이유 오류: ${i}`);
    if (['pond', 'lab', 'farm'].includes(key) && !valid(step.choices, step.answer)) fail(`특별 임무 보기 오류: ${key}.${i}`);
  }
}
if (missions.sky?.steps?.map((s) => s.orbit).sort().join() !== '1,2,3,4,5,6,7,8') fail('행성 궤도 번호 오류');
if (missions.pond?.steps?.map((s) => s.id).sort().join() !== [...config.regionOrder].sort().join()) fail('정화 구슬 누락 또는 중복');

// 4. 이름 자리 표시 검사
const PLACEHOLDER_RE = /\{(\w+)(?::[^/{}]+\/[^{}]+)?\}/g;
const knownKeys = new Set([
  ...Object.keys(config.names),
  'rani',
  'n', 'total', 'round', 'place', 'minion', 'item', 'orb', 'min', 'sec', 'm',
  'class', 'number', 'nickname', 'hints', 'got', 'all', 'teacher', 'grade', 'consumer', 'residents', 'objects'
]);
function scanPlaceholders(val, where) {
  if (typeof val === 'string') {
    for (const m of val.matchAll(PLACEHOLDER_RE)) {
      if (!knownKeys.has(m[1])) fail(`모르는 자리 표시(${where}): ${m[0]}`);
    }
  } else if (Array.isArray(val)) val.forEach((v, i) => scanPlaceholders(v, `${where}[${i}]`));
  else if (val && typeof val === 'object') for (const [k, v] of Object.entries(val)) scanPlaceholders(v, `${where}.${k}`);
}
for (const [name, obj] of Object.entries({ config, scenes, puzzles, missions, rebuttals, dialogue, credits })) {
  scanPlaceholders(obj, name);
}

// 5. 배경음악 멜로디·베이스 길이 일치 검사
for (const [name, song] of Object.entries(SONGS)) {
  const mLen = song.melody.trim().split(/\s+/).length;
  const bLen = song.bass.trim().split(/\s+/).length;
  if (mLen !== bLen) fail(`배경음악 박자 불일치(${name}): 멜로디 ${mLen}, 베이스 ${bLen}`);
}

if (errors.length) {
  console.error(`검사 실패 (${errors.length}건):`);
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
}
console.log('데이터·그림·소리 정합성 검사 통과!');
