// 자리 표시 바꿔 넣기: {village} 또는 조사가 붙는 {pond:이/가}
// 조사는 「받침 있을 때/받침 없을 때」 순서로 쓴다. 예: {pond:은/는}, {pond:으로/로}

const PLACEHOLDER = /\{(\w+)(?::([^/{}]+)\/([^{}]+))?\}/g;

// 낱말의 마지막 글자 받침을 보고 조사를 고른다.
export function pickParticle(word, withFinal, withoutFinal) {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0) - 0xac00;
  // 한글이 아니면(숫자·영어 등) 받침 없는 쪽으로 본다.
  if (code < 0 || code > 11171) return withoutFinal;
  const final = code % 28;
  if (final === 0) return withoutFinal;
  // 「으로/로」는 ㄹ 받침(8번)일 때도 「로」를 쓴다.
  if (withFinal === '으로' && final === 8) return withoutFinal;
  return withFinal;
}

// 문장 하나에 들어 있는 자리 표시를 모두 바꾼다. 모르는 이름은 그대로 둔다.
export function fillNames(text, names) {
  return text.replace(PLACEHOLDER, (whole, key, withFinal, withoutFinal) => {
    const name = names[key];
    if (name === undefined) return whole;
    if (withFinal === undefined) return name;
    return name + pickParticle(name, withFinal, withoutFinal);
  });
}

// JSON 전체를 돌며 모든 문자열의 자리 표시를 바꾼다.
export function fillDeep(value, names) {
  if (typeof value === 'string') return fillNames(value, names);
  if (Array.isArray(value)) return value.map((v) => fillDeep(v, names));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = fillDeep(v, names);
    return out;
  }
  return value;
}
