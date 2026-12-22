// 퍼즐 카드 그림: 그림 파일 없이 SVG로 그리는 달 모양과 천체.
// 카드의 icon 값 예: "moon:first-quarter", "planet:earth"

const NS = 'http://www.w3.org/2000/svg';

function svg(children) {
  const root = document.createElementNS(NS, 'svg');
  root.setAttribute('viewBox', '0 0 32 32');
  root.setAttribute('class', 'card-icon');
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = children;
  return root;
}

// 달 모양: 밝은 쪽 비율과 방향으로 그린다. (북반구에서 오른쪽부터 차오름)
const MOON = {
  'waxing-crescent': { side: 'right', bulge: -0.55 },
  'first-quarter': { side: 'right', bulge: 0 },
  full: { full: true },
  'last-quarter': { side: 'left', bulge: 0 },
  'waning-crescent': { side: 'left', bulge: -0.55 }
};

function moonIcon(phase) {
  const p = MOON[phase];
  if (!p) return null;
  const dark = '<circle cx="16" cy="16" r="12" fill="#2B2D42" stroke="#7B8BE0" stroke-width="1"/>';
  if (p.full) return svg(`${dark}<circle cx="16" cy="16" r="12" fill="#F5E6A8"/>`);
  // 밝은 반원 + 그늘 경계(타원 호)
  const right = p.side === 'right';
  const rx = Math.abs(p.bulge) * 12;
  const outer = right ? 1 : 0;
  // bulge가 음수면 초승달·그믐달처럼 가늘게, 0이면 반달
  const inner = p.bulge < 0 ? (right ? 0 : 1) : right ? 1 : 0;
  const d = `M16 4 A12 12 0 0 ${outer} 16 28 A${rx || 0.01} 12 0 0 ${inner} 16 4 Z`;
  return svg(`${dark}<path d="${d}" fill="#F5E6A8"/>`);
}

const BODY = {
  sun: '#FFD34E',
  mercury: '#9A9A9A',
  venus: '#E3C16F',
  earth: '#4A8FD9',
  mars: '#D2603A',
  jupiter: '#D8B48A',
  saturn: '#E6D08A',
  uranus: '#8FD6E0',
  neptune: '#4A6FD9',
  moon: '#CFCFCF',
  asteroid: '#8A7A6A'
};

function bodyIcon(name) {
  if (name === 'comet') {
    return svg('<path d="M4 26 L20 14 L22 18 Z" fill="#B8C4D6"/><circle cx="22" cy="14" r="5" fill="#E9E4D8"/>');
  }
  if (name === 'star') {
    return svg('<path d="M16 4 L19 13 L28 16 L19 19 L16 28 L13 19 L4 16 L13 13 Z" fill="#F5E6A8"/>');
  }
  const color = BODY[name];
  if (!color) return null;
  const detail = {
    earth: '<path fill="#86cc7b" d="M7 11l6-4 6 3-3 6-4 1-1 4-4-5ZM22 16l4 2-5 6-3-3Z"/>',
    jupiter: '<path stroke="#ad6b4b" stroke-width="3" d="M7 12h18M6 18h20"/><ellipse cx="20" cy="19" rx="4" ry="2" fill="#c05137"/>',
    saturn: '<ellipse cx="16" cy="16" rx="16" ry="4" fill="none" stroke="#ffedbd" stroke-width="2" transform="rotate(-22 16 16)"/>'
  };
  return svg(`<circle cx="16" cy="16" r="11" fill="${color}" stroke="#1A1420" stroke-width="1"/>${detail[name] ?? ''}`);
}

export function iconFor(icon) {
  if (!icon) return null;
  const [kind, name] = icon.split(':');
  if (kind === 'moon') return moonIcon(name);
  if (kind === 'planet') return bodyIcon(name);
  return null;
}
