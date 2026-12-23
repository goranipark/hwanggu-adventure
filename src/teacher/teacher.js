// 선생님 설정 페이지: 이름·반·옵션을 바꾸고 학생용 링크(?s=…)나 config.json을 만든다.
// 바꾼 값은 링크 안에 담기고 서버로 보내지 않는다. 쓰던 값은 이 브라우저에만 기억해 둔다.
import './teacher.css';
import { loadFonts } from '../engine/fonts.js';
import { fillNames } from '../engine/names.js';
import {
  LIMITS,
  SETTINGS_PARAM,
  applySettings,
  cleanPrefix,
  decodeSettings,
  encodeSettings,
  validClassCount,
  validHintCount
} from '../engine/settings.js';

const DRAFT_KEY = 'hwanggu:teacher:draft';
// 기억해 둔 값의 판. 공용 버전(2판) 전에 기억한 값은 학교 줄임말을 비운다(예전 기본값 hjes가 되살아나지 않게).
const DRAFT_VERSION = 2;
const REGIONS = [
  ['sky', '천문대'],
  ['stream', '개울'],
  ['lab', '과학관'],
  ['farm', '농장']
];
// 미리보기를 그리는 배율: 크롬북에서 흔한 3배로 그려야 이름표 겹침을 제대로 본다.
const SCALE = 3;

const $ = (id) => document.getElementById(id);
const form = $('form');
const field = (name) => form.elements[name];

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

async function loadJson(name) {
  const res = await fetch(`${import.meta.env.BASE_URL}data/${name}.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`data/${name}.json (${res.status})`);
  return res.json();
}

const [config, dialogue, scenes, missions] = await Promise.all([loadJson('config'), loadJson('dialogue'), loadJson('scenes'), loadJson('missions'), loadFonts()]);
const classNameFormat = dialogue.ui.classNameFormat;
const mapScene = scenes.scenes.find((s) => s.id === scenes.start) ?? scenes.scenes[0];

// ----- 처음 값 (지금 config.json) -----

function defaultSettings() {
  const m = (config.classes[0]?.code ?? '').match(/([1-6])-?1$/);
  return {
    title: config.title,
    names: { ...config.names },
    characters: { ...config.characters },
    // 학교 줄임말은 비워 둔다. 선생님이 직접 적어야 다른 학교와 반 코드가 섞이지 않는다.
    classes: { prefix: '', grade: m ? Number(m[1]) : 4, count: config.classes.length || 1 },
    nickname: { parts: config.nickname.parts.map((l) => [...l]) },
    options: {
      sfx: config.options.sfx,
      readAloud: config.options.readAloud,
      hintAfterWrong: config.options.hintAfterWrong
    }
  };
}

// ----- 입력 칸 만들기 -----

// 원래 이름이 한도보다 길면 그 길이까지는 쓸 수 있게 한다.
function input(name, max, old) {
  const i = el('input');
  i.name = name;
  i.maxLength = Math.max(max, String(old ?? '').length);
  return i;
}

function buildFields() {
  for (let g = 1; g <= 6; g++) field('grade').append(new Option(`${g}학년`, g));
  const regions = $('regions');
  for (const [key, kind] of REGIONS) {
    const a = el('label', null, `지역 (${kind})`);
    a.append(input(key, LIMITS.place, config.names[key]));
    const b = el('label', null, `${kind} 구슬`);
    b.append(input(`${key}Orb`, LIMITS.place, config.names[`${key}Orb`]));
    regions.append(a, b);
  }
  const chars = $('characters');
  for (const [key, name] of Object.entries(config.characters)) {
    if (key === 'hwanggu') continue;
    const l = el('label', null, name);
    l.append(input(`ch_${key}`, LIMITS.person, name));
    chars.append(l);
  }
}

function fillForm(s) {
  field('prefix').value = s.classes.prefix;
  field('grade').value = s.classes.grade;
  field('count').value = s.classes.count;
  field('title').value = s.title;
  for (const key of ['hero', 'village', 'pond', ...REGIONS.flatMap(([k]) => [k, `${k}Orb`])]) field(key).value = s.names[key] ?? '';
  for (const key of Object.keys(config.characters)) if (key !== 'hwanggu') field(`ch_${key}`).value = s.characters[key] ?? '';
  s.nickname.parts.forEach((list, i) => (field(`nick${i}`).value = list.join(', ')));
  field('sfx').checked = s.options.sfx;
  field('readAloud').checked = s.options.readAloud;
  field('hintAfterWrong').value = s.options.hintAfterWrong;
}

const words = (text) =>
  text
    .split(/[,\n]/)
    .map((w) => w.trim())
    .filter(Boolean);

function readForm() {
  const names = {};
  for (const key of ['hero', 'village', 'pond', ...REGIONS.flatMap(([k]) => [k, `${k}Orb`])]) names[key] = field(key).value.trim();
  const characters = {};
  for (const key of Object.keys(config.characters)) if (key !== 'hwanggu') characters[key] = field(`ch_${key}`).value.trim();
  return {
    title: field('title').value.trim(),
    names,
    characters,
    classes: { prefix: cleanPrefix(field('prefix').value), grade: Number(field('grade').value), count: Number(field('count').value) },
    nickname: { parts: [0, 1, 2].map((i) => words(field(`nick${i}`).value)) },
    options: {
      sfx: field('sfx').checked,
      readAloud: field('readAloud').checked,
      hintAfterWrong: Number(field('hintAfterWrong').value)
    }
  };
}

// ----- 미리보기와 확인 -----

function drawMap(cfg, warns) {
  const map = $('map');
  map.replaceChildren();
  map.style.width = `${320 * SCALE}px`;
  map.style.height = `${136 * SCALE}px`;
  const img = el('img');
  img.src = `${import.meta.env.BASE_URL}assets/bg/${mapScene.bg}`;
  img.alt = '';
  map.append(img);
  const boxes = [];
  for (const h of mapScene.hotspots.filter((x) => x.style === 'pin')) {
    const [x, y, w] = h.rect;
    const label = el('div', 't-label', fillNames(h.label, cfg.names));
    label.style.left = `${(x + w / 2) * SCALE}px`;
    label.style.top = `${(y - 1) * SCALE}px`;
    map.append(label);
    boxes.push(label);
  }
  // 이름표끼리 겹치거나 지도 밖으로 나가면 알려 준다.
  const area = map.getBoundingClientRect();
  const rects = boxes.map((b) => [b.textContent, b.getBoundingClientRect()]);
  rects.forEach(([name, r], i) => {
    if (r.left < area.left || r.right > area.right) warns.push(`지도 이름표 「${name}」가 지도 밖으로 나가요. 이름을 줄여 주세요.`);
    for (const [other, o] of rects.slice(i + 1)) {
      if (r.left < o.right && o.left < r.right && r.top < o.bottom && o.top < r.bottom)
        warns.push(`지도 이름표 「${name}」와 「${other}」가 겹쳐요. 둘 중 하나를 줄여 주세요.`);
    }
  });
}

function drawLines(cfg) {
  const names = cfg.names;
  const box = $('lines');
  box.replaceChildren();
  const who = (id) => cfg.characters[id] ?? id;
  const said = (speaker, text) => {
    const p = el('p');
    p.append(el('b', null, `${who(speaker)}: `), document.createTextNode(fillNames(text, names)));
    box.append(p);
  };
  for (const line of dialogue.opening.slice(0, 2)) said(line.speaker, line.text);
  said('rani', fillNames(dialogue.ui.raniNextRegion, { place: names.stream }));
  for (const [key] of REGIONS) said('carp', fillNames(missions.pond.place, { orb: names[`${key}Orb`] }));
}

// 링크 없이 열 때 쓰는 반 코드의 줄임말(지금은 class). 같은 크롬북에서 저장이 겹치니 쓰지 못하게 한다.
const DEFAULT_PREFIX = (config.classes[0]?.code ?? '').replace(/-?[1-6]-?1$/, '');
const prefixOk = (raw) => {
  const p = String(raw ?? '').trim();
  return /^[a-z0-9]{2,8}$/.test(p) && p !== DEFAULT_PREFIX;
};

function check(s, warns, rawPrefix, rawCount, rawHint) {
  const trimmedPrefix = String(rawPrefix ?? '').trim();
  if (DEFAULT_PREFIX && trimmedPrefix === DEFAULT_PREFIX) {
    warns.push(`「${DEFAULT_PREFIX}」는 링크 없이 열 때 쓰는 반 코드라 쓸 수 없어요. 학교 이름으로 적어 주세요.`);
  } else if (!prefixOk(trimmedPrefix)) {
    warns.push('학교 줄임말은 영어 소문자·숫자 2~8자로 적어 주세요.');
  }
  if (!validClassCount(rawCount)) {
    warns.push(`반 수는 1~${LIMITS.maxClasses} 사이의 정수로 적어 주세요.`);
  }
  if (!validHintCount(rawHint)) {
    warns.push('라니 설명 횟수는 1~5 사이의 정수로 적어 주세요.');
  }
  s.nickname.parts.forEach((list, i) => {
    const title = ['하는 일', '모습', '동물'][i];
    const noSpace = list.map((w) => w.replace(/ /g, ''));
    const long = noSpace.filter((w) => w.length > LIMITS.word);
    if (long.length) warns.push(`별명 「${title}」에서 5자가 넘는 낱말은 빠져요: ${long.join(', ')}`);
    const valid = noSpace.filter((w) => w.length > 0 && w.length <= LIMITS.word);
    const unique = [...new Set(valid)];
    if (unique.length < valid.length) warns.push(`별명 「${title}」에 같은 낱말이 겹쳐 있어 하나만 써요.`);
    if (unique.length < LIMITS.minWords) warns.push(`별명 「${title}」 낱말이 ${LIMITS.minWords}개보다 적어서 원래 낱말을 써요.`);
    if (unique.length > LIMITS.maxWords) warns.push(`별명 「${title}」은 앞의 ${LIMITS.maxWords}개만 써요.`);
  });
  const empty = Object.entries(s.names).filter(([, v]) => !v);
  if (empty.length) warns.push('비어 있는 이름 칸은 원래 이름을 써요.');
}

let current = null;
let updateSeq = 0;
function clearOutput() {
  updateSeq++;
  current = null;
  $('copy').disabled = true;
  $('download').disabled = true;
  $('link').value = '';
  $('open').removeAttribute('href');
  $('status').textContent = '설정을 확인하고 있어요.';
}

async function update() {
  clearOutput();
  const seq = updateSeq;
  const rawPrefix = field('prefix').value;
  const rawCount = Number(field('count').value);
  const rawHint = Number(field('hintAfterWrong').value);
  const s = readForm();
  const warns = [];
  check(s, warns, rawPrefix, rawCount, rawHint);
  const cfg = applySettings(config, s, classNameFormat);
  const ready = prefixOk(rawPrefix) && validClassCount(rawCount) && validHintCount(rawHint);
  $('codes').textContent = ready ? `반 코드: ${cfg.classes.map((c) => `${c.label} ${c.code}`).join(' · ')}` : '';
  drawMap(cfg, warns);
  drawLines(cfg);
  $('warn').replaceChildren(...warns.map((w) => el('li', null, w)));

  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...s, v: DRAFT_VERSION }));
  } catch {
    // 기억해 두지 못해도 링크는 만들어진다.
  }

  if (!ready) {
    $('status').textContent = warns[0];
    return;
  }
  current = cfg;
  $('download').disabled = false;

  // 별명 낱말을 그대로 두었으면 링크에 넣지 않아 링크를 짧게 한다.
  const same = JSON.stringify(s.nickname.parts) === JSON.stringify(config.nickname.parts);
  let code;
  try {
    code = await encodeSettings(same ? { ...s, nickname: undefined } : s);
  } catch (err) {
    if (seq !== updateSeq) return;
    $('status').textContent = err?.message ?? '링크를 만들지 못했어요.';
    return;
  }
  if (seq !== updateSeq) return;
  const url = new URL('./', location.href);
  url.searchParams.set(SETTINGS_PARAM, code);
  $('link').value = url.href;
  $('open').href = url.href;
  $('copy').disabled = false;
  $('status').textContent = `링크 길이 ${url.href.length}자`;
}

// 미리보기 지도를 화면 폭에 맞춘다.
function fitMap() {
  const wrap = document.querySelector('.t-map-wrap');
  const k = Math.min(1, wrap.clientWidth / (320 * SCALE));
  $('map').style.transform = `scale(${k})`;
  wrap.style.height = `${136 * SCALE * k}px`;
}

// ----- 단추 -----

$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('link').value);
    $('status').textContent = '링크를 복사했어요. 클래스룸에 붙여 넣어 주세요.';
  } catch {
    $('link').select();
    $('status').textContent = '복사가 막혀 있어요. 링크 칸에서 Ctrl+C를 눌러 주세요.';
  }
});

$('download').addEventListener('click', () => {
  if (!current) return;
  const blob = new Blob([JSON.stringify(current, null, 2) + '\n'], { type: 'application/json' });
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'config.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$('load').addEventListener('click', async () => {
  const text = $('paste').value.trim();
  try {
    const code = new URL(text, location.href).searchParams.get(SETTINGS_PARAM);
    const s = await decodeSettings(code);
    fillForm(merge(defaultSettings(), s));
    $('paste').value = '';
    await update();
    if ($('link').value) $('status').textContent = '링크의 설정을 불러왔어요.';
  } catch {
    $('status').textContent = '링크를 읽지 못했어요. 학생용 링크 전체를 붙여 넣어 주세요.';
  }
});

$('reset').addEventListener('click', () => {
  fillForm(defaultSettings());
  update();
});

// 예전에 기억해 둔 값이나 불러온 값에 빠진 칸이 있으면 처음 값으로 채운다.
function merge(base, s) {
  return {
    ...base,
    ...s,
    names: { ...base.names, ...s?.names },
    characters: { ...base.characters, ...s?.characters },
    classes: { ...base.classes, ...s?.classes },
    nickname: s?.nickname?.parts?.length === 3 ? s.nickname : base.nickname,
    options: { ...base.options, ...s?.options }
  };
}

buildFields();
let draft = null;
try {
  draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
  if (draft && draft.v !== DRAFT_VERSION) draft.classes = { ...draft.classes, prefix: '' };
  if (draft) delete draft.v;
} catch {
  draft = null;
}
fillForm(merge(defaultSettings(), draft));
let timer;
form.addEventListener('input', () => {
  clearOutput();
  clearTimeout(timer);
  timer = setTimeout(update, 150);
});
// 스크롤 막대가 생기는 등 미리보기 칸 폭이 바뀔 때마다 다시 맞춘다.
new ResizeObserver(fitMap).observe(document.querySelector('.t-map-wrap'));
await update();
fitMap();
