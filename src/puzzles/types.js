// 퍼즐 조작 방식: 순서 놓기(order), 나눠 담기(sort), 골라 담기(select), 잇기(match),
// 장면에서 찾기(find), 실험 고르기(choose)
// 모든 방식은 { el, needsCheck, evaluate(arg) → { ok, incomplete, wrong[] }, markWrong(ids) } 를 돌려준다.
import { el } from '../engine/screen.js';
import { makeMovable } from './drag.js';
import { iconFor } from './icons.js';

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function cardEl(card, className = 'card') {
  const node = el('div', className);
  node.dataset.card = card.id;
  node.setAttribute('role', 'button');
  node.tabIndex = 0;
  node.setAttribute('aria-pressed', 'false');
  const icon = iconFor(card.icon);
  if (icon) node.append(icon);
  node.append(el('span', 'card-label', card.label));
  return node;
}

// ----- 카드 판: 순서 놓기·나눠 담기·골라 담기가 같이 쓴다 -----
// zones: [{ id, label, className, capacity }]  ('pool'은 처음 카드가 놓인 곳)
function cardBoard(cards, zones, arrange) {
  const root = el('div', 'board');
  const place = new Map(cards.map((c) => [c.id, 'pool']));
  const nodes = new Map();
  const zoneNodes = new Map();
  let selected = null;

  for (const z of zones) {
    const zone = el('div', `zone ${z.className ?? ''}`.trim());
    zone.dataset.drop = z.id;
    zone.tabIndex = 0;
    zone.setAttribute('role', 'button');
    zone.setAttribute('aria-label', z.label ?? '처음 자리');
    if (z.label) zone.append(el('div', 'zone-label', z.label));
    const body = el('div', 'zone-body');
    zone.append(body);
    // 카드를 고른 뒤 놓을 곳을 누르거나 Enter/Space를 누르면 옮긴다.
    zone.addEventListener('click', (e) => {
      if (selected && !e.target.closest('.card')) move(selected, z.id);
    });
    zone.addEventListener('keydown', (e) => {
      if (!selected || e.target !== zone) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        move(selected, z.id);
      }
    });
    zoneNodes.set(z.id, { zone, body, z });
  }
  arrange(root, zoneNodes);

  function move(cardId, zoneId) {
    if (!zoneNodes.has(zoneId)) return;
    const { z } = zoneNodes.get(zoneId);
    const from = place.get(cardId);
    if (z.capacity) {
      // 칸에 이미 카드가 있으면 서로 자리를 바꾼다.
      const occupant = [...place].find(([id, p]) => p === zoneId && id !== cardId);
      if (occupant) place.set(occupant[0], from);
    }
    place.set(cardId, zoneId);
    selected = null;
    clearMarks();
    render();
  }

  function render() {
    for (const card of cards) {
      const node = nodes.get(card.id);
      zoneNodes.get(place.get(card.id)).body.append(node);
      const isSelected = selected === card.id;
      node.classList.toggle('selected', isSelected);
      node.setAttribute('aria-pressed', String(isSelected));
    }
  }

  function clearMarks() {
    for (const node of nodes.values()) node.classList.remove('wrong');
  }

  for (const card of cards) {
    const node = cardEl(card);
    const toggle = () => {
      selected = selected === card.id ? null : card.id;
      render();
    };
    makeMovable(node, {
      onTap: toggle,
      onDrop: (zoneId) => move(card.id, zoneId)
    });
    node.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    });
    nodes.set(card.id, node);
  }
  render();

  return {
    root,
    place,
    markWrong(ids) {
      for (const id of ids) nodes.get(id)?.classList.add('wrong');
    }
  };
}

function poolZone() {
  return { id: 'pool', className: 'pool' };
}

// 순서 놓기: 카드를 칸에 차례대로
function order(v) {
  const cards = shuffle(v.cards);
  const slots = v.answer.map((_, i) => ({
    id: `slot:${i}`,
    label: v.slotLabels?.[i] ?? String(i + 1),
    className: 'slot-zone',
    capacity: 1
  }));
  const board = cardBoard(cards, [poolZone(), ...slots], (root, zones) => {
    root.append(zones.get('pool').zone);
    const row = el('div', 'slot-row');
    slots.forEach((s, i) => {
      if (i > 0 && v.arrows) row.append(el('div', 'arrow', '→'));
      row.append(zones.get(s.id).zone);
    });
    root.append(row);
  });
  return {
    el: board.root,
    needsCheck: true,
    evaluate() {
      const filled = slots.every((s) => [...board.place.values()].includes(s.id));
      if (!filled) return { incomplete: true };
      const wrong = v.answer
        .map((id, i) => (board.place.get(id) === `slot:${i}` ? null : id))
        .filter(Boolean);
      return { ok: wrong.length === 0, wrong };
    },
    markWrong: board.markWrong
  };
}

// 나눠 담기: 카드를 바구니 중 하나로
function sort(v) {
  const cards = shuffle(v.cards);
  const buckets = v.buckets.map((b) => ({ id: b.id, label: b.label, className: 'bucket' }));
  const board = cardBoard(cards, [poolZone(), ...buckets], (root, zones) => {
    root.append(zones.get('pool').zone);
    const row = el('div', 'bucket-row');
    for (const b of buckets) row.append(zones.get(b.id).zone);
    root.append(row);
  });
  return {
    el: board.root,
    needsCheck: true,
    evaluate() {
      if ([...board.place.values()].includes('pool')) return { incomplete: true };
      const wrong = v.cards.filter((c) => board.place.get(c.id) !== c.bucket).map((c) => c.id);
      return { ok: wrong.length === 0, wrong };
    },
    markWrong: board.markWrong
  };
}

// 골라 담기: 알맞은 카드만 상자에 (나머지는 그대로 둔다)
function select(v) {
  const cards = shuffle(v.cards);
  const box = { id: 'pick', label: v.boxLabel, className: 'bucket' };
  const board = cardBoard(cards, [poolZone(), box], (root, zones) => {
    root.append(zones.get('pool').zone);
    const row = el('div', 'bucket-row');
    row.append(zones.get('pick').zone);
    root.append(row);
  });
  return {
    el: board.root,
    needsCheck: true,
    evaluate() {
      if (![...board.place.values()].includes('pick')) return { incomplete: true };
      const wrong = v.cards
        .filter((c) => board.place.get(c.id) === 'pick' && !c.correct)
        .map((c) => c.id);
      const ok = v.cards.every((c) => (board.place.get(c.id) === 'pick') === Boolean(c.correct));
      return { ok, wrong };
    },
    markWrong: board.markWrong
  };
}

// 잇기: 왼쪽 하나를 누르고 오른쪽 하나를 누르면 화살표로 이어진다.
function match(v) {
  const root = el('div', 'match');
  const leftCol = el('div', 'match-col');
  const rightCol = el('div', 'match-col');
  const lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  lines.setAttribute('class', 'match-lines');
  root.append(leftCol, lines, rightCol);

  const pairs = new Map(); // 왼쪽 id → 오른쪽 id
  const nodes = new Map();
  let picked = null; // { side, id }

  const make = (item, side, col) => {
    const node = cardEl(item, 'card match-item');
    node.dataset.side = side;
    node.addEventListener('click', () => pick(side, item.id));
    node.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        pick(side, item.id);
      }
    });
    col.append(node);
    nodes.set(`${side}:${item.id}`, node);
  };
  v.left.forEach((it) => make(it, 'left', leftCol));
  shuffle(v.right).forEach((it) => make(it, 'right', rightCol));

  function pick(side, id) {
    for (const n of nodes.values()) n.classList.remove('wrong');
    if (!picked || picked.side === side) {
      // 이미 이어진 것을 다시 누르면 연결을 끊는다.
      if (side === 'left' && pairs.has(id) && !picked) pairs.delete(id);
      if (side === 'right' && !picked) {
        for (const [l, r] of pairs) if (r === id) pairs.delete(l);
      }
      picked = picked && picked.id === id ? null : { side, id };
    } else {
      const left = side === 'left' ? id : picked.id;
      const right = side === 'right' ? id : picked.id;
      for (const [l, r] of pairs) if (r === right) pairs.delete(l);
      pairs.set(left, right);
      picked = null;
    }
    render();
  }

  function render() {
    for (const [key, node] of nodes) {
      const [side, id] = key.split(':');
      const isSelected = picked?.side === side && picked?.id === id;
      node.classList.toggle('selected', isSelected);
      node.setAttribute('aria-pressed', String(isSelected));
      const linked = side === 'left' ? pairs.has(id) : [...pairs.values()].includes(id);
      node.classList.toggle('linked', linked);
    }
    requestAnimationFrame(drawLines);
  }

  function drawLines() {
    const box = lines.getBoundingClientRect();
    if (!box.width) return;
    lines.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    lines.innerHTML =
      '<defs><marker id="arrowhead" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">' +
      '<path d="M0,0 L8,4 L0,8 Z" fill="#FFD34E"/></marker></defs>';
    for (const [l, r] of pairs) {
      const a = nodes.get(`left:${l}`).getBoundingClientRect();
      const b = nodes.get(`right:${r}`).getBoundingClientRect();
      const y1 = a.top + a.height / 2 - box.top;
      const y2 = b.top + b.height / 2 - box.top;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      Object.entries({ x1: 2, y1, x2: box.width - 4, y2, stroke: '#FFD34E', 'stroke-width': 3 }).forEach(([k, val]) =>
        line.setAttribute(k, val)
      );
      line.setAttribute('marker-end', 'url(#arrowhead)');
      lines.append(line);
    }
  }
  const observer = new ResizeObserver(render);
  observer.observe(root);
  render();

  return {
    el: root,
    needsCheck: true,
    evaluate() {
      if (v.left.some((it) => !pairs.has(it.id))) return { incomplete: true };
      const wrong = v.left.filter((it) => pairs.get(it.id) !== v.pairs[it.id]).map((it) => it.id);
      return { ok: wrong.length === 0, wrong };
    },
    markWrong(ids) {
      for (const id of ids) nodes.get(`left:${id}`)?.classList.add('wrong');
    },
    relayout: render,
    destroy: () => observer.disconnect()
  };
}

// 찾기 칸 글자 맞추기: 띄어쓰기에서만 줄을 바꾸고, 그래도 칸을 넘치면 11px로 줄인다.
// 갈무리는 11px의 정수배에서만 선명해서(디자인 가이드) 22px 다음은 11px뿐이다.
const LABEL_SIZES = [22, 11];
function fitLabel(node, text) {
  for (const size of LABEL_SIZES) {
    node.style.fontSize = `${size}px`;
    if (text.offsetWidth <= node.clientWidth && text.offsetHeight <= node.clientHeight) return;
  }
}

// 장면에서 찾기: 그림 위의 알맞은 곳을 누른다. 정답이 하나면 누르는 즉시 확인한다.
function find(v, ctx) {
  const [w, h] = v.view ?? [200, 110];
  // 별자리처럼 선·거리가 뜻이 있는 판은 비율을 지키고, 글자 칸만 있는 판은 창 가로폭을 다 써서 칸을 넓힌다.
  const wide = !v.lines?.length && v.spots.every((s) => s.label);
  const root = el('div', `find ${v.night ? 'night' : 'day'}${wide ? ' wide' : ''}`);
  if (!wide) root.style.aspectRatio = `${w} / ${h}`;
  if (v.lines?.length) {
    const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svgEl.setAttribute('preserveAspectRatio', 'none');
    svgEl.setAttribute('class', 'find-lines');
    for (const [x1, y1, x2, y2] of v.lines) {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', x1);
      line.setAttribute('y1', y1);
      line.setAttribute('x2', x2);
      line.setAttribute('y2', y2);
      svgEl.append(line);
    }
    root.append(svgEl);
  }
  const need = v.spots.filter((s) => s.correct).length;
  const chosen = new Set();
  const nodes = new Map();
  const labels = [];
  for (const s of v.spots) {
    const node = el('button', s.label ? 'spot spot-box' : 'spot spot-star');
    node.type = 'button';
    node.dataset.card = s.id;
    if (s.label) {
      const text = el('span', 'spot-label', s.label);
      node.append(text);
      labels.push([node, text]);
      Object.assign(node.style, {
        left: `${(s.x / w) * 100}%`,
        top: `${(s.y / h) * 100}%`,
        width: `${(s.w / w) * 100}%`,
        height: `${(s.h / h) * 100}%`
      });
    } else {
      // 별: 보이는 점 크기는 r, 누르는 영역은 넉넉하게
      node.style.left = `${(s.x / w) * 100}%`;
      node.style.top = `${(s.y / h) * 100}%`;
      node.style.setProperty('--r', s.r ?? 2);
      node.setAttribute('aria-label', '별');
    }
    node.addEventListener('click', () => {
      for (const n of nodes.values()) n.classList.remove('wrong');
      if (chosen.has(s.id)) chosen.delete(s.id);
      else chosen.add(s.id);
      node.classList.toggle('selected', chosen.has(s.id));
      if (need === 1 && chosen.has(s.id)) ctx.submit();
    });
    nodes.set(s.id, node);
    root.append(node);
  }
  // 판 크기는 화면 배율과 퍼즐 창 높이에 따라 바뀌므로, 창에 붙인 직후와 크기가 바뀔 때마다 글자를 칸에 다시 맞춘다.
  const fitAll = () => labels.forEach(([node, text]) => fitLabel(node, text));
  const observer = new ResizeObserver(fitAll);
  observer.observe(root);
  return {
    el: root,
    relayout: fitAll,
    destroy: () => observer.disconnect(),
    needsCheck: need > 1,
    evaluate() {
      if (chosen.size < need) return { incomplete: true };
      const wrong = [...chosen].filter((id) => !v.spots.find((s) => s.id === id)?.correct);
      const ok = wrong.length === 0 && chosen.size === need;
      if (need === 1) {
        // 하나만 고르는 문제는 틀린 선택을 지워서 다시 고를 수 있게 한다.
        chosen.clear();
        for (const n of nodes.values()) n.classList.remove('selected');
      }
      return { ok, wrong };
    },
    markWrong(ids) {
      for (const id of ids) nodes.get(id)?.classList.add('wrong');
    }
  };
}

// 실험 고르기: 보기 중 하나를 누르면 바로 확인한다.
function choose(v, ctx) {
  const root = el('div', 'options');
  const nodes = new Map();
  for (const opt of shuffle(v.options)) {
    const btn = el('button', 'option');
    btn.type = 'button';
    const icon = iconFor(opt.icon);
    if (icon) btn.append(icon);
    btn.append(el('span', null, opt.label));
    btn.addEventListener('click', () => ctx.submit(opt.id));
    nodes.set(opt.id, btn);
    root.append(btn);
  }
  return {
    el: root,
    needsCheck: false,
    evaluate(id) {
      const opt = v.options.find((o) => o.id === id);
      return { ok: Boolean(opt?.correct), wrong: opt?.correct ? [] : [id] };
    },
    markWrong(ids) {
      for (const id of ids) nodes.get(id)?.classList.add('wrong');
    }
  };
}

export const PUZZLE_TYPES = { order, sort, select, match, find, choose };
