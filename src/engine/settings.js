// 선생님 설정 링크: 선생님 설정 페이지(teacher.html)에서 바꾼 이름·반·옵션을 주소의 ?s= 뒤에 담는다.
// 게임은 config.json을 읽은 뒤 이 값을 덮어쓴다. 서버 없이 같은 사이트를 여러 학교가 함께 쓸 수 있다.
// 담는 방식: JSON → deflate 압축 → base64url, 맨 앞에 판 번호 한 글자('1')를 붙인다.

export const SETTINGS_PARAM = 's';
const VERSION = '1';

// 바꿀 수 있는 이름과 글자 수 한도. 지도 이름표가 한 줄이라 너무 길면 겹친다.
export const LIMITS = {
  title: 20,
  place: 10,
  person: 6,
  word: 5,
  prefix: 8,
  maxClasses: 15,
  minWords: 5,
  maxWords: 40
};
export const PLACE_KEYS = ['village', 'pond', 'sky', 'stream', 'lab', 'farm', 'skyOrb', 'streamOrb', 'labOrb', 'farmOrb'];

// 이름에 쓰면 안 되는 글자: 자리 표시 기호, 꺾쇠, 제어 문자
function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001f\u007f<>{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

// 줄임말 끝에 숫자가 있어도 학년·반 경계가 분명하도록 구분한다.
export function buildClasses({ prefix, grade, count }, format = '{grade}-{n}') {
  const p = cleanPrefix(prefix);
  const g = clampInt(grade, 1, 6, 4);
  const n = clampInt(count, 1, LIMITS.maxClasses, 1);
  return Array.from({ length: n }, (_, i) => ({
    code: `${p}-${g}-${i + 1}`,
    label: format.replace('{grade}', g).replace('{n}', i + 1)
  }));
}

export function cleanPrefix(prefix) {
  return String(prefix ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, LIMITS.prefix);
}

export function validClassCount(n) {
  return Number.isInteger(n) && n >= 1 && n <= LIMITS.maxClasses;
}

export function validHintCount(n) {
  return Number.isInteger(n) && n >= 1 && n <= 5;
}

function clampInt(value, min, max, fallback) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

// 링크 설정을 config에 덮어쓴 새 config를 돌려준다. 모르는 칸과 잘못된 값은 버리고 원래 값을 둔다.
export function applySettings(config, s, classNameFormat) {
  const out = structuredClone(config);
  if (!s || typeof s !== 'object') return out;

  const title = cleanText(s.title, LIMITS.title);
  if (title) out.title = title;

  // 원래 이름이 한도보다 길면(예: 매연대장 스모그) 그 길이까지는 받아 준다.
  const room = (limit, old) => Math.max(limit, String(old ?? '').length);
  for (const key of PLACE_KEYS) {
    const v = cleanText(s.names?.[key], room(LIMITS.place, out.names[key]));
    if (v) out.names[key] = v;
  }
  // 주인공 이름은 대사 속 {hero}와 이름표(characters.hwanggu) 두 곳에 함께 쓴다.
  const hero = cleanText(s.names?.hero, LIMITS.person);
  if (hero) {
    out.names.hero = hero;
    out.characters.hwanggu = hero;
  }
  for (const key of Object.keys(out.characters)) {
    if (key === 'hwanggu') continue;
    const v = cleanText(s.characters?.[key], room(LIMITS.person, out.characters[key]));
    if (v) out.characters[key] = v;
  }

  if (s.classes && cleanPrefix(s.classes.prefix)) out.classes = buildClasses(s.classes, classNameFormat);

  const parts = s.nickname?.parts;
  if (Array.isArray(parts) && parts.length === 3) {
    const cleaned = parts.map((list) =>
      [...new Set((Array.isArray(list) ? list : []).map((w) => cleanText(w, LIMITS.word).replace(/ /g, '')).filter(Boolean))].slice(
        0,
        LIMITS.maxWords
      )
    );
    if (cleaned.every((list) => list.length >= LIMITS.minWords)) out.nickname = { ...out.nickname, parts: cleaned };
  }

  const o = s.options ?? {};
  if (typeof o.sfx === 'boolean') out.options.sfx = o.sfx;
  if (typeof o.readAloud === 'boolean') out.options.readAloud = o.readAloud;
  if (o.hintAfterWrong !== undefined) out.options.hintAfterWrong = clampInt(o.hintAfterWrong, 1, 5, out.options.hintAfterWrong);
  return out;
}

// ----- 링크 글자로 바꾸기 / 되돌리기 -----

function toBase64Url(bytes) {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function pipe(bytes, stream) {
  const res = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}

export async function encodeSettings(settings) {
  if (typeof CompressionStream === 'undefined') {
    throw new Error('이 브라우저는 설정 링크를 지원하지 않아요. 최신 크롬 브라우저로 열어 주세요.');
  }
  const bytes = new TextEncoder().encode(JSON.stringify(settings));
  try {
    return VERSION + toBase64Url(await pipe(bytes, new CompressionStream('deflate-raw')));
  } catch {
    throw new Error('이 브라우저는 설정 링크를 지원하지 않아요. 최신 크롬 브라우저(103 이상)로 열어 주세요.');
  }
}

export async function decodeSettings(text) {
  if (!text || text[0] !== VERSION) throw new Error('모르는 설정 판');
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('이 브라우저는 설정 링크를 지원하지 않아요. 최신 크롬 브라우저(103 이상)로 열어 주세요.');
  }
  const bytes = await pipe(fromBase64Url(text.slice(1)), new DecompressionStream('deflate-raw'));
  return JSON.parse(new TextDecoder().decode(bytes));
}

// 지금 주소에 설정이 있으면 풀어서 돌려준다. 없으면 null.
export async function readLinkSettings(search = location.search) {
  const text = new URLSearchParams(search).get(SETTINGS_PARAM);
  if (!text) return null;
  return decodeSettings(text);
}
