// 애셋 공장 서버: 선생님 PC에서만 돈다. 게임 코드는 이 서버도, AI API도 부르지 않는다.
// 실행:  node tools/asset-factory/server.mjs        → http://127.0.0.1:5199
// 시험:  set ASSET_DRY=1 후 실행하면 API를 부르지 않고 가짜 그림으로 흐름만 확인한다.
// 키는 tools/.env 의 GEMINI_API_KEY 에서 읽고 화면·기록에 내보내지 않는다.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, buildPlan, bgPrompt, sheetPrompt, statePrompt, itemPrompt, uiPrompt, UI_PALETTE, lookRefOf } from './catalog.mjs';

const HERE = import.meta.dirname;
// 시험할 때는 ASSET_OUT·ASSET_TARGET으로 다른 폴더에 쓰게 할 수 있다.
const OUT = process.env.ASSET_OUT ? path.resolve(process.env.ASSET_OUT) : path.join(HERE, 'output'); // .gitignore에 들어 있음
const RAW = path.join(OUT, 'raw');
const STATE_FILE = path.join(OUT, 'state.json');
const ASSETS = process.env.ASSET_TARGET ? path.resolve(process.env.ASSET_TARGET) : path.join(ROOT, 'public', 'assets');
const PORT = Number(process.env.ASSET_PORT || 5199);
const MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-3-pro-image';
const DRY = process.env.ASSET_DRY === '1';
// 한 장 예상 비용(달러). 바뀌면 ASSET_COST로 고친다. 정확한 값은 ai.google.dev/pricing에서 확인.
const COST = Number(process.env.ASSET_COST || (MODEL.includes('flash') ? 0.039 : 0.134));
// 서버를 한 번 켤 때 만들 수 있는 최대 장수(실수로 많이 부르는 것을 막는다)
const MAX_IMAGES = Number(process.env.ASSET_MAX_IMAGES || 200);

fs.mkdirSync(RAW, { recursive: true });

let made = 0;
const batches = new Map(); // 확인을 누른 묶음 id → 남은 장수

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return { picks: {}, saved: {} };
  }
}
function saveState(s) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
}

function apiKey() {
  const t = fs.readFileSync(path.join(ROOT, 'tools', '.env'), 'utf8').replace(/^﻿/, '');
  const m = t.match(/^\s*GEMINI_API_KEY\s*=\s*(.+?)\s*$/m);
  if (!m) throw new Error('tools/.env 에 GEMINI_API_KEY 가 없어요.');
  return m[1].replace(/^["']|["']$/g, '');
}

// 경로가 기준 폴더 안쪽인지 확인한다(형제 폴더 접두어 우회 방지).
function isInside(target, base) {
  const rel = path.relative(path.resolve(base), path.resolve(target));
  return Boolean(rel) && !rel.startsWith('..') && !path.isAbsolute(rel);
}

// 서버 주소(/output/raw/...)를 실제 파일 경로로
function rawPath(url) {
  if (!url?.startsWith('/output/raw/')) return null;
  const p = path.resolve(OUT, decodeURIComponent(url.slice('/output/'.length)));
  return isInside(p, RAW) && fs.existsSync(p) ? p : null;
}

function inline(file) {
  const ext = path.extname(file).toLowerCase();
  const mimeType = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.svg' ? 'image/svg+xml' : 'image/png';
  return { inlineData: { mimeType, data: fs.readFileSync(file).toString('base64') } };
}

// 만들 그림 한 장의 프롬프트·참고 그림·비율
function jobSpec(job, state, plan) {
  const style = rawPath(state.picks.style);
  if (job.type === 'style' || job.type === 'bg') {
    const id = job.type === 'style' ? 'map' : job.id;
    const bg = plan.backgrounds.find((b) => b.id === id);
    if (!bg) throw new Error(`모르는 장면: ${id}`);
    const refs = [];
    if (job.type === 'bg' && style) refs.push(style);
    // 같은 지역의 둘째·셋째 장면은 첫 장면을 참고한다.
    const first = plan.backgrounds.find((b) => b.region === bg.region && b.id !== id && b.id.endsWith('_1'));
    const firstRaw = first && rawPath(state.saved[first.file]);
    if (job.type === 'bg' && firstRaw) refs.push(firstRaw);
    return { prompt: bgPrompt(id, bg.palette, refs.length > 0), refs, aspect: '21:9', name: `bg_${id}` };
  }
  if (job.type === 'sheet') {
    // 생김새 참고 그림(탱구 기준 그림)이 있으면 그림체 참고 그림 뒤에 붙인다.
    const look = lookRefOf(job.id);
    const refs = [style, look].filter(Boolean);
    return { prompt: sheetPrompt(job.id, Boolean(style), Boolean(look)), refs, aspect: '16:9', name: `sheet_${job.id}` };
  }
  if (job.type === 'state') {
    const sheet = rawPath(state.picks[`sheet:${job.id}`]);
    if (!sheet) throw new Error(`${job.id}의 기준 시트를 먼저 골라 주세요.`);
    return { prompt: statePrompt(job.id, job.state), refs: [sheet], aspect: '1:1', name: `ch_${job.id}_${job.state}` };
  }
  if (job.type === 'item') {
    return { prompt: itemPrompt(job.id, Boolean(style)), refs: style ? [style] : [], aspect: '1:1', name: job.id };
  }
  if (job.type === 'ui') {
    const u = plan.ui.find((x) => x.id === job.id);
    if (!u) throw new Error(`모르는 UI: ${job.id}`);
    return { prompt: uiPrompt(job.id, Boolean(style)), refs: style ? [style] : [], aspect: u.aspect, name: job.id };
  }
  throw new Error(`모르는 종류: ${job.type}`);
}

// 시험용 가짜 그림(API를 부르지 않음)
function dryImage(spec) {
  const [w, h] = spec.aspect === '21:9' ? [1344, 576] : spec.aspect === '16:9' ? [1344, 768] : [1024, 1024];
  const hue = crypto.createHash('md5').update(spec.name).digest()[0] * 1.4;
  const bg = spec.name.startsWith('bg_') ? `hsl(${hue},40%,45%)` : '#FF00FF';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
<rect width="100%" height="100%" fill="${bg}"/>
<rect x="${w * 0.3}" y="${h * 0.2}" width="${w * 0.4}" height="${h * 0.7}" rx="40" fill="hsl(${(hue + 120) % 360},60%,60%)" stroke="#1A1420" stroke-width="12"/>
<circle cx="${w * 0.42}" cy="${h * 0.4}" r="${w * 0.03}" fill="#1A1420"/><circle cx="${w * 0.58}" cy="${h * 0.4}" r="${w * 0.03}" fill="#1A1420"/>
</svg>`;
  return { data: Buffer.from(svg), ext: '.svg' };
}

async function callGemini(spec) {
  const parts = spec.refs.map(inline);
  parts.push({ text: spec.prompt });
  const body = {
    contents: [{ role: 'user', parts }],
    generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: spec.aspect } }
  };
  const key = apiKey();
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body)
    });
    const txt = await r.text();
    if ((r.status === 429 || r.status >= 500) && attempt < 4) {
      await new Promise((s) => setTimeout(s, 4000 * attempt));
      continue;
    }
    if (!r.ok) throw new Error(`HTTP ${r.status}: ${txt.split(key).join('***').slice(0, 300)}`);
    const img = (JSON.parse(txt).candidates?.[0]?.content?.parts || []).find((p) => p.inlineData)?.inlineData;
    if (!img) {
      if (attempt < 3) continue;
      throw new Error('그림이 오지 않았어요: ' + txt.slice(0, 200));
    }
    return { data: Buffer.from(img.data, 'base64'), ext: img.mimeType === 'image/jpeg' ? '.jpg' : '.png' };
  }
}

async function generate(job, batchId) {
  const left = batches.get(batchId);
  if (!left) throw new Error('확인을 누른 묶음이 아니거나 장수를 다 썼어요.');
  if (made >= MAX_IMAGES) throw new Error(`이번 실행의 최대 장수(${MAX_IMAGES})를 넘었어요. 서버를 다시 켜 주세요.`);
  const state = loadState();
  const spec = jobSpec(job, state, buildPlan());
  batches.set(batchId, left - 1);
  made += 1;
  // 시험(DRY)일 때는 어떤 프롬프트와 참고 그림이 붙었는지 기록해 흐름을 확인할 수 있게 한다.
  if (DRY) {
    const log = { name: spec.name, refs: spec.refs.map((r) => path.relative(ROOT, r)), prompt: spec.prompt };
    fs.appendFileSync(path.join(OUT, 'dry-log.jsonl'), JSON.stringify(log) + '\n');
  }
  const out = DRY ? dryImage(spec) : await callGemini(spec);
  const sub = job.type;
  const dir = path.join(RAW, sub);
  fs.mkdirSync(dir, { recursive: true });
  const file = `${spec.name}_${Date.now().toString(36)}${out.ext}`;
  fs.writeFileSync(path.join(dir, file), out.data);
  return `/output/raw/${sub}/${file}`;
}

// ----- HTTP -----

const MIME = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json' };

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function serveFile(res, file, base) {
  const p = path.resolve(file);
  if (!isInside(p, base) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) return send(res, 404, { error: '없음' });
  send(res, 200, fs.readFileSync(p), MIME[path.extname(p).toLowerCase()] || 'application/octet-stream');
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

// 저장할 수 있는 곳: public/assets/{bg,ch,item,ui,fx}/ 아래, 파일 이름 규칙대로
const SAVE_RE = /^(bg\/bg_[a-z]+_\d{2}|ch\/ch_[a-z]+_(idle|blink|talk|hit|walk_[1-4])|item\/item_[a-z_]+|ui\/ui_[a-z]+|fx\/fx_[a-z]+_\d{2}_[a-z]+)\.png$/;

// 다른 웹사이트에서 이 로컬 서버로 몰래 요청(POST)하는 것을 막는다.
function isAllowedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const u = new URL(origin);
    return (u.hostname === '127.0.0.1' || u.hostname === 'localhost') && u.port === String(PORT);
  } catch {
    return false;
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (req.method === 'GET') {
      if (url.pathname === '/') return serveFile(res, path.join(HERE, 'index.html'), HERE);
      if (url.pathname === '/app.js') return serveFile(res, path.join(HERE, 'app.js'), HERE);
      if (url.pathname.startsWith('/output/')) return serveFile(res, path.join(OUT, decodeURIComponent(url.pathname.slice(8))), OUT);
      if (url.pathname.startsWith('/assets/')) return serveFile(res, path.join(ASSETS, decodeURIComponent(url.pathname.slice(8))), ASSETS);
      if (url.pathname === '/api/plan') {
        const plan = buildPlan();
        const exists = (f) => fs.existsSync(path.join(ASSETS, f));
        const files = {};
        for (const b of plan.backgrounds) files[b.file] = exists(b.file);
        for (const c of plan.characters) for (const s of c.states) files[`ch/ch_${c.id}_${s}.png`] = exists(`ch/ch_${c.id}_${s}.png`);
        for (const it of plan.items) files[it.file] = exists(it.file);
        for (const u of plan.ui) files[u.file] = exists(u.file);
        // 지금까지 만든 원본 그림 목록(후보 고르기·다시 보기에 쓴다)
        const raws = {};
        for (const sub of fs.existsSync(RAW) ? fs.readdirSync(RAW) : []) {
          raws[sub] = fs.readdirSync(path.join(RAW, sub)).sort().map((f) => `/output/raw/${sub}/${f}`);
        }
        return send(res, 200, { plan, uiPalette: UI_PALETTE, state: loadState(), files, raws, model: MODEL, cost: COST, dry: DRY, made, max: MAX_IMAGES });
      }
      return send(res, 404, { error: '없음' });
    }
    if (req.method === 'POST') {
      if (!isAllowedOrigin(req)) return send(res, 403, { error: '허용되지 않은 출처예요.' });
      const body = await readBody(req);
      if (url.pathname === '/api/batch') {
        const count = Math.floor(Number(body.count));
        if (!(count > 0) || count > MAX_IMAGES - made) return send(res, 400, { error: `장수가 맞지 않아요(남은 장수 ${MAX_IMAGES - made}).` });
        const id = crypto.randomUUID();
        batches.set(id, count);
        return send(res, 200, { batchId: id });
      }
      if (url.pathname === '/api/generate') return send(res, 200, { raw: await generate(body.job, body.batchId) });
      if (url.pathname === '/api/pick') {
        const state = loadState();
        if (!/^(style|sheet:[a-z]+)$/.test(body.key) || !rawPath(body.raw)) return send(res, 400, { error: '고를 수 없어요.' });
        state.picks[body.key] = body.raw;
        saveState(state);
        return send(res, 200, { ok: true });
      }
      if (url.pathname === '/api/save') {
        if (!SAVE_RE.test(body.file)) return send(res, 400, { error: `파일 이름 규칙에 맞지 않아요: ${body.file}` });
        const out = path.join(ASSETS, body.file);
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, Buffer.from(String(body.png).replace(/^data:image\/png;base64,/, ''), 'base64'));
        const state = loadState();
        state.saved[body.file] = body.raw ?? null;
        saveState(state);
        return send(res, 200, { ok: true });
      }
    }
    send(res, 404, { error: '없음' });
  } catch (e) {
    send(res, 500, { error: e.message });
  }
});

// 이 PC 안에서만 열리게 127.0.0.1에만 붙는다.
server.listen(PORT, '127.0.0.1', () => {
  console.log(`애셋 공장: http://127.0.0.1:${PORT}  (모델 ${MODEL}${DRY ? ', 시험 모드: API 안 부름' : ''})`);
});
