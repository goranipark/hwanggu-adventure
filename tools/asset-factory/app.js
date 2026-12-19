// 애셋 공장 화면: 후보를 고르고, 나머지를 만들고, 픽셀 보정해서 public/assets에 저장한다.
// 그림을 만들기 전에는 늘 장수와 예상 비용을 보여 주고 확인을 받는다.

const OUTLINE = [0x1a, 0x14, 0x20];
const STYLE_COUNT = 4; // 그림체 후보 장수
let data = null; // /api/plan 결과
let tab = 'style';

const $ = (sel) => document.querySelector(sel);
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(Infinity).filter((k) => k != null));
  return e;
};
const log = (t, warn) => {
  $('#log').textContent = t;
  $('#log').className = warn ? 'warn' : '';
};

async function api(p, body) {
  const r = await fetch(p, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || r.status);
  return j;
}

async function refresh() {
  data = await api('/api/plan');
  $('#info').textContent = `모델 ${data.model} · 한 장 약 $${data.cost} · 이번 실행 ${data.made}/${data.max}장${data.dry ? ' · 시험 모드(API 안 부름)' : ''}`;
  render();
}

// ----- 생성: 확인 → 묶음 → 몇 장씩 동시에 -----

async function runJobs(jobs, what, onDone) {
  if (!jobs.length) return log('만들 것이 없어요.');
  const cost = (jobs.length * data.cost).toFixed(2);
  const ok = confirm(`${what}: ${jobs.length}장을 만들어요.\n예상 비용 약 $${cost} (${data.model}${data.dry ? ', 시험 모드라 실제로는 0원' : ''}).\n계속할까요?`);
  if (!ok) return log('취소했어요.');
  const { batchId } = await api('/api/batch', { count: jobs.length });
  let done = 0;
  let failed = 0;
  const queue = [...jobs];
  const worker = async () => {
    while (queue.length) {
      const job = queue.shift();
      try {
        const { raw } = await api('/api/generate', { batchId, job });
        await onDone?.(job, raw);
        done += 1;
      } catch (e) {
        failed += 1;
        console.error(job, e);
        log(`실패: ${job.type} ${job.id}${job.state ? ' ' + job.state : ''} — ${e.message}`, true);
      }
      log(`${what}: ${done + failed}/${jobs.length}장 (실패 ${failed})`, failed > 0);
    }
  };
  await Promise.all([worker(), worker()]);
  await refresh();
  log(`${what} 끝: ${done}장 성공, ${failed}장 실패`, failed > 0);
}

// ----- 픽셀 보정 -----

function loadImage(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('그림을 못 읽었어요: ' + src));
    img.src = src;
  });
}

function canvas(w, h2) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h2;
  return c;
}

// 여러 번 반씩 줄여서 부드럽게 작게 만든다(가장 가까운 픽셀 하나만 뽑으면 지저분해진다).
function shrink(src, sx, sy, sw, sh, w, h2) {
  let c = canvas(sw, sh);
  c.getContext('2d').drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh);
  while (c.width / 2 >= w && c.height / 2 >= h2) {
    const n = canvas(Math.round(c.width / 2), Math.round(c.height / 2));
    const x = n.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(c, 0, 0, n.width, n.height);
    c = n;
  }
  const out = canvas(w, h2);
  const x = out.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(c, 0, 0, w, h2);
  return out;
}

// 중앙값 자르기로 색 수를 줄인다.
function medianCut(pixels, n) {
  let boxes = [pixels];
  while (boxes.length < n) {
    let best = -1;
    let bestRange = 0;
    let bestCh = 0;
    boxes.forEach((b, i) => {
      if (b.length < 2) return;
      for (let ch = 0; ch < 3; ch++) {
        let lo = 255;
        let hi = 0;
        for (const p of b) {
          if (p[ch] < lo) lo = p[ch];
          if (p[ch] > hi) hi = p[ch];
        }
        if (hi - lo > bestRange) {
          bestRange = hi - lo;
          best = i;
          bestCh = ch;
        }
      }
    });
    if (best < 0) break;
    const b = boxes[best].sort((a, c) => a[bestCh] - c[bestCh]);
    const mid = b.length >> 1;
    boxes.splice(best, 1, b.slice(0, mid), b.slice(mid));
  }
  return boxes.map((b) => {
    const s = [0, 0, 0];
    for (const p of b) for (let ch = 0; ch < 3; ch++) s[ch] += p[ch];
    return s.map((v) => Math.round(v / b.length));
  });
}

const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// 색을 n개로 줄이고, 지역 팔레트와 가까운 색은 팔레트 색으로 맞춘다.
function quantize(c, n, palette) {
  const x = c.getContext('2d');
  const img = x.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const pixels = [];
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0) pixels.push([d[i], d[i + 1], d[i + 2]]);
  if (!pixels.length) return c;
  const pal = palette.map(hex);
  const colors = medianCut(pixels, n).map((col) => {
    const near = pal.reduce((a, p) => (dist(p, col) < dist(a, col) ? p : a), pal[0]);
    return near && dist(near, col) < 30 ? near : col;
  });
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const p = [d[i], d[i + 1], d[i + 2]];
    let best = colors[0];
    for (const col of colors) if (dist(col, p) < dist(best, p)) best = col;
    [d[i], d[i + 1], d[i + 2]] = best;
  }
  x.putImageData(img, 0, 0);
  return c;
}

// 배경: 320×136으로 가운데를 잘라 줄이고 28색 이내로
async function processBg(raw, item) {
  const img = await loadImage(raw);
  const [w, h2] = item.size;
  const ratio = w / h2;
  let sw = img.width;
  let sh = Math.round(sw / ratio);
  if (sh > img.height) {
    sh = img.height;
    sw = Math.round(sh * ratio);
  }
  // top이면 위쪽 띠를 쓴다(계기판의 금색 테두리와 못이 남게).
  const c = shrink(img, (img.width - sw) / 2, item.top ? 0 : (img.height - sh) / 2, sw, sh, w, h2);
  return quantize(c, 28, item.palette);
}

// 캐릭터·물건: 자홍색 배경 지우기 → 잘라 내기 → 줄이기 → 투명은 0/1로 → 16색 → 1px 외곽선
async function processSprite(raw, { height, box, palette }) {
  const img = await loadImage(raw);
  const W = Math.min(img.width, 768);
  const H = Math.round((img.height * W) / img.width);
  const c = canvas(W, H);
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0, W, H);
  const im = x.getImageData(0, 0, W, H);
  const d = im.data;
  const key = [255, 0, 255];
  // 가장자리에서 시작해 배경색과 비슷한 곳만 지운다.
  const bg = new Uint8Array(W * H);
  const stack = [];
  for (let i = 0; i < W; i++) stack.push(i, (H - 1) * W + i);
  for (let j = 0; j < H; j++) stack.push(j * W, j * W + W - 1);
  const far = (p) => dist([d[p * 4], d[p * 4 + 1], d[p * 4 + 2]], key);
  while (stack.length) {
    const p = stack.pop();
    if (bg[p] || far(p) > 170) continue;
    bg[p] = 1;
    const px = p % W;
    if (px > 0) stack.push(p - 1);
    if (px < W - 1) stack.push(p + 1);
    if (p >= W) stack.push(p - W);
    if (p < W * (H - 1)) stack.push(p + W);
  }
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let p = 0; p < W * H; p++) {
    if (bg[p] || far(p) < 110) d[p * 4 + 3] = 0;
    else {
      const px = p % W;
      const py = (p / W) | 0;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
  }
  if (maxX < 0) throw new Error('지울 배경만 있고 그림이 없어요.');
  x.putImageData(im, 0, 0);
  const sw = maxX - minX + 1;
  const sh = maxY - minY + 1;
  // 외곽선 1px씩을 남기고 크기를 맞춘다.
  let tw, th;
  if (box) {
    const s = Math.min((box[0] - 2) / sw, (box[1] - 2) / sh);
    tw = Math.max(1, Math.round(sw * s));
    th = Math.max(1, Math.round(sh * s));
  } else {
    th = height - 2;
    tw = Math.max(1, Math.round((sw * th) / sh));
  }
  const small = shrink(c, minX, minY, sw, sh, tw, th);
  const sx = small.getContext('2d');
  const si = sx.getImageData(0, 0, tw, th);
  for (let i = 3; i < si.data.length; i += 4) si.data[i] = si.data[i] >= 128 ? 255 : 0;
  sx.putImageData(si, 0, 0);
  quantize(small, 16, palette);
  const ow = box ? box[0] : tw + 2;
  const oh = box ? box[1] : th + 2;
  const out = canvas(ow, oh);
  const ox = out.getContext('2d');
  const offX = Math.floor((ow - tw) / 2);
  const offY = box ? Math.floor((oh - th) / 2) : 1;
  ox.drawImage(small, offX, offY);
  // 외곽선: 그림에 맞닿은 빈 칸을 짙은 보라 검정으로
  const oi = ox.getImageData(0, 0, ow, oh);
  const od = oi.data;
  const solid = (px, py) => px >= 0 && py >= 0 && px < ow && py < oh && od[(py * ow + px) * 4 + 3] === 255;
  const edge = [];
  for (let py = 0; py < oh; py++)
    for (let px = 0; px < ow; px++)
      if (!solid(px, py) && (solid(px - 1, py) || solid(px + 1, py) || solid(px, py - 1) || solid(px, py + 1))) edge.push(py * ow + px);
  for (const p of edge) {
    od.set(OUTLINE, p * 4);
    od[p * 4 + 3] = 255;
  }
  ox.putImageData(oi, 0, 0);
  return out;
}

async function saveCanvas(file, c, raw) {
  await api('/api/save', { file, png: c.toDataURL('image/png'), raw });
}

// 캐릭터 공통 색: 외곽선, 탱구(털·그림자·크림·귀 안쪽·눈코), 라니, 잉어, 흰색, 악당 눈
const CH_PALETTE = ['#1A1420', '#D9B07A', '#C49A63', '#F3E2C4', '#E8A9A0', '#1E1712', '#D23C3C', '#C49A6C', '#8A6440', '#FF8A3D', '#FFFFFF', '#B7FF4A'];

async function processAndSave(job, raw) {
  const { plan } = data;
  if (job.type === 'bg' || job.type === 'style') {
    const bg = plan.backgrounds.find((b) => b.id === (job.type === 'style' ? 'map' : job.id));
    if (job.type === 'style') return; // 후보는 고를 때 저장한다
    await saveCanvas(bg.file, await processBg(raw, bg), raw);
  } else if (job.type === 'state') {
    const ch = plan.characters.find((c) => c.id === job.id);
    const pal = [...(regionPalette(ch.region)), ...CH_PALETTE];
    const c = await processSprite(raw, { height: ch.height, palette: pal });
    await saveCanvas(`ch/ch_${ch.id}_${job.state}.png`, c, raw);
  } else if (job.type === 'ui') {
    const u = plan.ui.find((i) => i.id === job.id);
    const c = u.opaque
      ? await processBg(raw, { size: u.size, top: u.top, palette: data.uiPalette })
      : await processSprite(raw, { box: u.size, palette: [...data.uiPalette, '#1A1420'] });
    await saveCanvas(u.file, c, raw);
  } else if (job.type === 'item') {
    const it = plan.items.find((i) => i.id === job.id);
    const c = await processSprite(raw, { box: it.size, palette: [...regionPalette(it.region), '#1A1420'] });
    await saveCanvas(it.file, c, raw);
  }
}

function regionPalette(region) {
  return data.plan.backgrounds.find((b) => b.region === region)?.palette ?? [];
}

// ----- 화면 -----

function cands(list, pickedUrl, onPick) {
  return h(
    'div',
    { class: 'cands' },
    list.map((u) =>
      h('div', { class: `cand ${u === pickedUrl ? 'picked' : ''}`, title: '이걸로 고르기', onclick: () => onPick(u) }, h('img', { src: u, loading: 'lazy' }))
    )
  );
}

function rawsOf(sub, prefix) {
  return (data.raws[sub] || []).filter((u) => u.split('/').pop().startsWith(prefix + '_'));
}

function renderStyle() {
  const list = rawsOf('style', 'bg_map');
  const picked = data.state.picks.style;
  return [
    h('p', { class: 'note' }, '같은 장면(마을 지도)을 후보로 만들어요. 고른 한 장이 모든 그림의 「그림체 기준」이 되고, 마을 지도 배경으로도 저장돼요.'),
    h('button', { class: 'primary', onclick: () => runJobs(Array.from({ length: STYLE_COUNT }, () => ({ type: 'style' })), '그림체 후보') }, `후보 ${STYLE_COUNT}장 만들기`),
    h('div', { style: 'margin-top:12px' }, list.length ? cands(list, picked, pickStyle) : h('p', { class: 'note' }, '아직 후보가 없어요.'))
  ];
}

async function pickStyle(u) {
  await api('/api/pick', { key: 'style', raw: u });
  const map = data.plan.backgrounds.find((b) => b.id === 'map');
  await saveCanvas(map.file, await processBg(u, map), u);
  log('그림체를 골랐어요. 마을 지도 배경으로도 저장했어요.');
  refresh();
}

function renderChars() {
  const n = Number(localStorage.getItem('af:sheetCount') || 3);
  const missing = data.plan.characters.filter((c) => !data.state.picks[`sheet:${c.id}`]);
  const sheetJobs = (chars) => chars.flatMap((c) => Array.from({ length: n }, () => ({ type: 'sheet', id: c.id })));
  return [
    h('p', { class: 'note' }, '캐릭터마다 기준 시트(앞·옆·뒤, 표정 3가지) 후보를 만들고 하나를 골라요. 고른 시트를 참고해서 상태 그림을 만들어요.'),
    !data.state.picks.style ? h('p', { class: 'warn' }, '그림체를 먼저 고르면 모든 캐릭터가 같은 그림체로 나와요.') : null,
    h(
      'div',
      {},
      '캐릭터마다 후보 ',
      h('select', { onchange: (e) => (localStorage.setItem('af:sheetCount', e.target.value), render()) }, [2, 3, 4].map((v) => h('option', { value: v, selected: v === n }, `${v}장`))),
      ' ',
      h('button', { class: 'primary', disabled: !missing.length, onclick: () => runJobs(sheetJobs(missing), '기준 시트 후보') }, `아직 안 고른 ${missing.length}명 모두 만들기 (${missing.length * n}장)`)
    ),
    data.plan.characters.map((c) =>
      h(
        'div',
        { class: 'row' },
        h('h3', {}, `${c.label}`, h('div', { class: 'note' }, `${c.id} · 키 ${c.height}px`), h('button', { onclick: () => runJobs(sheetJobs([c]), `${c.label} 후보`) }, `후보 ${n}장`)),
        cands(rawsOf('sheet', `sheet_${c.id}`), data.state.picks[`sheet:${c.id}`], async (u) => {
          await api('/api/pick', { key: `sheet:${c.id}`, raw: u });
          log(`${c.label}의 기준 시트를 골랐어요.`);
          refresh();
        })
      )
    )
  ];
}

// 아직 없는 그림 목록(자동 생성 대상)
function pendingJobs() {
  const { plan, files, state } = data;
  const jobs = [];
  for (const b of plan.backgrounds) if (b.id !== 'map' && !files[b.file]) jobs.push({ type: 'bg', id: b.id });
  for (const c of plan.characters) {
    if (!state.picks[`sheet:${c.id}`]) continue;
    for (const s of c.states) if (!files[`ch/ch_${c.id}_${s}.png`]) jobs.push({ type: 'state', id: c.id, state: s });
  }
  for (const it of plan.items) if (!files[it.file]) jobs.push({ type: 'item', id: it.id });
  // 같은 지역 첫 장면을 먼저 만들어야 둘째·셋째 장면이 참고할 수 있다.
  return jobs.sort((a, b) => (a.type === 'bg' && a.id.endsWith('_1') ? -1 : 0) - (b.type === 'bg' && b.id.endsWith('_1') ? -1 : 0));
}

function renderAuto() {
  const jobs = pendingJobs();
  const noSheet = data.plan.characters.filter((c) => !data.state.picks[`sheet:${c.id}`]).map((c) => c.label);
  const count = (t) => jobs.filter((j) => j.type === t).length;
  return [
    h('p', { class: 'note' }, '아직 없는 배경·캐릭터 상태 그림·물건을 만들고, 실제 크기로 줄이기·팔레트 맞추기·배경 지우기를 거쳐 public/assets에 저장해요.'),
    h('p', {}, `배경 ${count('bg')}장 · 캐릭터 상태 ${count('state')}장 · 물건 ${count('item')}장 = 모두 ${jobs.length}장 (약 $${(jobs.length * data.cost).toFixed(2)})`),
    noSheet.length ? h('p', { class: 'warn' }, `기준 시트를 아직 안 고른 캐릭터는 빠져요: ${noSheet.join(', ')}`) : null,
    h('button', { class: 'primary', disabled: !jobs.length, onclick: () => runJobs(pendingJobs(), '자동 생성', processAndSave) }, '만들기'),
    h('p', { class: 'note' }, '이미 저장한 그림을 다시 보정만 하려면 검토하기 화면의 「다시 보정」을 쓰세요(API 안 부름).')
  ];
}

function renderReview() {
  const { plan, files, state } = data;
  const tiles = [];
  const tile = (file, label, job, scale) => {
    const has = files[file];
    const box = h('input', { type: 'checkbox', 'data-job': JSON.stringify(job) });
    return h(
      'div',
      { class: `tile ${has ? '' : 'missing'}` },
      h('label', {}, box, label),
      has ? h('img', { class: 'pix', src: `/assets/${file}?t=${Date.now()}`, style: `zoom:${scale}` }) : h('div', { class: 'note' }, '아직 없음'),
      h('div', { class: 'note' }, file)
    );
  };
  for (const b of plan.backgrounds) if (b.id !== 'map') tiles.push(tile(b.file, b.label, { type: 'bg', id: b.id }, 0.5));
  for (const c of plan.characters) for (const s of c.states) tiles.push(tile(`ch/ch_${c.id}_${s}.png`, `${c.label} ${s}`, { type: 'state', id: c.id, state: s }, 2));
  for (const it of plan.items) tiles.push(tile(it.file, it.label, { type: 'item', id: it.id }, 4));
  const checked = () => [...document.querySelectorAll('[data-job]:checked')].map((e) => JSON.parse(e.dataset.job));
  return [
    h('p', { class: 'note' }, '마음에 안 드는 것만 체크하고 다시 만들어요. 마을 지도는 그림체 고르기에서 바꿔요.'),
    h('button', { class: 'primary', onclick: () => runJobs(checked(), '다시 만들기', processAndSave) }, '체크한 것 다시 만들기'),
    ' ',
    h(
      'button',
      {
        onclick: async () => {
          let n = 0;
          for (const job of checked()) {
            const file = job.type === 'bg' ? plan.backgrounds.find((b) => b.id === job.id).file : job.type === 'item' ? `item/${job.id}.png` : `ch/ch_${job.id}_${job.state}.png`;
            const raw = state.saved[file];
            if (raw) {
              await processAndSave(job, raw);
              n += 1;
            }
          }
          log(`${n}장을 다시 보정했어요(API 안 부름).`);
          refresh();
        }
      },
      '체크한 것 다시 보정'
    ),
    h('div', { class: 'grid', style: 'margin-top:12px' }, tiles)
  ];
}

function render() {
  document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  const view = { style: renderStyle, chars: renderChars, auto: renderAuto, review: renderReview }[tab]();
  $("#main").replaceChildren(...[view].flat(Infinity).filter(Boolean));
}

document.querySelectorAll('nav button').forEach((b) =>
  b.addEventListener('click', () => {
    tab = b.dataset.tab;
    render();
  })
);
refresh().catch((e) => log(e.message, true));

// 서버로 바로 만든 원본을 이 화면에서 보정·저장할 때 쓴다(API는 부르지 않음).
window.factory = {
  // 원하는 키로 다시 보정할 때(API는 부르지 않음)
  async processSpriteAs(raw, height, file) {
    if (!data) await refresh();
    const pal = [...regionPalette('map'), ...CH_PALETTE];
    await saveCanvas(file, await processSprite(raw, { height, palette: pal }), raw);
  },
  async processAll(results) {
    if (!data) await refresh();
    const failed = [];
    for (const { job, raw } of results) {
      try {
        await processAndSave(job, raw);
      } catch (e) {
        failed.push({ job, error: e.message });
      }
    }
    await refresh();
    return failed;
  }
};

// 클릭 반응 조각: 배경 그림에서 오려 낸다(API는 부르지 않음).
// 반짝임은 네모 그대로, 흔들기·튀어 오르기는 타원으로 오려 모서리가 보이지 않게 한다.
async function cutFx(item) {
  const bg = await loadImage(`/assets/bg/${item.bg}?${Date.now()}`);
  const [x0, y0, w, h2] = item.rect;
  const c = canvas(w, h2);
  const x = c.getContext('2d');
  x.drawImage(bg, x0, y0, w, h2, 0, 0, w, h2);
  if (item.action === 'sparkle') return { c, kept: 1 };
  const im = x.getImageData(0, 0, w, h2);
  const d = im.data;
  let kept = 0;
  for (let py = 0; py < h2; py++)
    for (let px = 0; px < w; px++) {
      const nx = (px + 0.5 - w / 2) / (w / 2);
      const ny = (py + 0.5 - h2 / 2) / (h2 / 2);
      if (nx * nx + ny * ny > 1) d[(py * w + px) * 4 + 3] = 0;
      else kept += 1;
    }
  x.putImageData(im, 0, 0);
  return { c, kept: kept / (w * h2) };
}

window.factory.cutFx = async function (list) {
  const report = [];
  for (const item of list) {
    const { c, kept } = await cutFx(item);
    await saveCanvas(item.file, c, null);
    report.push({ file: item.file, action: item.action, kept: Math.round(kept * 100) });
  }
  return report;
};
