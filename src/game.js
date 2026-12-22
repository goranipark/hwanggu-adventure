// 게임 전체 흐름: 시작 화면 → 장면 이동(황구 걷기 → 장면 밀어 넣기), 대화, 물건, 저장
import { drawScene, FX_TIME, RANI_GAP, SCENE_W, SCENE_H, allImagePaths } from './engine/scene.js';
import { preloadImages, getImage } from './engine/assets.js';
import { Hotspots } from './engine/hotspots.js';
import { UI } from './engine/palette.js';
import { Hud } from './ui/hud.js';
import { showStart } from './ui/start.js';
import { Dialogue } from './systems/dialogue.js';
import { speech } from './systems/speech.js';
import { talkTo, useItemOn } from './systems/talk.js';
import { placeItems, itemsInScene } from './systems/inventory.js';
import { newState, writeSave, loadSettings, saveSettings } from './systems/save.js';
import { PuzzlePanel } from './puzzles/panel.js';
import { fillNames } from './engine/names.js';
import { Notebook } from './ui/notebook.js';
import { Ending } from './ui/ending.js';
import { MissionPanel } from './ui/mission.js';
import { badgeProgress, missionDone, missionReminder } from './systems/missions.js';
import { challengeMinion } from './systems/duel.js';
import { computeResult } from './systems/final.js';
import { el, place } from './engine/screen.js';
import { sound } from './systems/sound.js';

// 결투 무대 자리 (논리 좌표, 발이 바닥선 GROUND_Y=91 근처)
const DUEL_PLAYER = { x: 92, y: 92, facing: 1, walking: false };
const DUEL_RECT = { minion: [208, 58, 36, 32], boss: [196, 20, 52, 72] };

const WALK_TIME = 0.6; // 황구가 화면 밖으로 걸어 나가는 시간
const SLIDE_TIME = 0.4; // 새 장면이 옆에서 밀려 들어오는 시간
const AUTOSAVE_SEC = 10; // 걸린 시간 기록을 위해 주기적으로 저장
const INVENTORY_SIZE = 5;

export class Game {
  constructor(data, screen) {
    this.data = data;
    this.screen = screen;
    this.ctx = screen.canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.scenes = new Map(data.scenes.scenes.map((s) => [s.id, s]));
    this.player = { x: 160, y: 124, facing: 1, walking: false };
    this.fx = new Map(); // 진행 중인 클릭 반응: id → { action, t0 }
    this.mode = 'start';
    this.time = 0;
    this.selectedItem = null;
    this.settings = loadSettings({ readAloud: data.config.options.readAloud, sfx: data.config.options.sfx });
    speech.enabled = this.settings.readAloud;
    sound.init({ enabled: this.settings.sfx, volume: data.config.options.volume });
    // 시작 화면 뒤에 보일 장면
    this.state = { scene: data.scenes.start || 'map', orbs: [], inventory: [], picked: [], itemSlots: {}, puzzles: {} };

    this.hotspots = new Hotspots(screen.overlay, data, this);
    this.hud = new Hud(screen.overlay, data, this, INVENTORY_SIZE);
    this.dialogue = new Dialogue(screen.overlay, this);
    this.puzzle = new PuzzlePanel(screen.overlay, this);
    this.mission = new MissionPanel(screen.overlay, this);
    this.puzzleRunner = (id) => this.puzzle.open(id);
    this.hud.sniffBtn.addEventListener('click', () => this.onSniff());
    this.hud.raniBtn.addEventListener('click', () => this.onRani());
    this.notebook = new Notebook(screen.overlay, this);
    this.ending = new Ending(screen.overlay, this);
    this.saveNotice = el('div', 'save-notice');
    this.saveNotice.setAttribute('role', 'status');
    this.saveNotice.hidden = true;
    screen.overlay.append(this.saveNotice);
    this.hud.notebookBtn.addEventListener('click', () => this.onNotebook());
    // 결투 점수판 (결투 중에만 보임)
    this.scoreBox = el('div', 'duel-score');
    place(this.scoreBox, [4, 18, 312, 14]);
    this.scoreBox.hidden = true;
    screen.overlay.insertBefore(this.scoreBox, this.dialogue.catcher);

    // 클릭할 게 없는 곳을 누르면 가끔 황구가 꼬리를 쫓는다.
    screen.canvas.addEventListener('click', (e) => this.onEmptyClick(e));
  }

  // 아직 그림을 다 불러오지 못했으면 진행 상황을 보여 주며 기다린다(느린 망에서도 최대 20초).
  async waitForImages(loading, getProgress) {
    const box = el('div', 'loading-box');
    place(box, [80, 80, 160, 20]);
    this.screen.overlay.append(box);
    const show = () => {
      const [n, total] = getProgress();
      box.textContent = fillNames(this.data.dialogue.ui.loadingImages, { n, total });
    };
    show();
    const timer = setInterval(show, 100);
    await Promise.race([loading, new Promise((r) => setTimeout(r, 20000))]);
    clearInterval(timer);
    box.remove();
  }

  get scene() {
    return this.scenes.get(this.state.scene);
  }

  async start() {
    this.enterScene(this.state.scene, null);
    this.hud.update(this.state, this.settings);
    this.hud.setVisible(false);
    this.hotspots.setVisible(false);
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));

    // 시작 화면을 보는 동안 그림을 미리 불러온다.
    let progress = [0, 0];
    let loaded = false;
    const loading = preloadImages(allImagePaths(this.data), (n, total) => (progress = [n, total])).then(() => (loaded = true));
    const { player, save, skipSave } = await showStart(this.screen.overlay, this.data);
    this.skipSave = skipSave;
    if (!loaded) await this.waitForImages(loading, () => progress);
    this.state = save ?? newState(player, this.data, placeItems(this.data));
    this.state.duels ??= {};
    this.state.round ??= 1;
    const recovered = this.completeRound();
    // 대장 승리 직후 연출을 기다리다 끊겼으면 맑은 연못에서 이어 간다.
    if (this.state.finishedAt && this.state.scene === 'pond_1') this.state.scene = 'pond_2';
    // 시험용 지름길(?orbs=)은 개발 서버에서만 작동한다.
    if (import.meta.env.DEV) applyDevOrbs(this.state);
    if (!this.scenes.has(this.state.scene)) this.state.scene = this.data.scenes.start || 'map';
    this.enterScene(this.state.scene, null);
    this.mode = 'idle';
    this.hud.setVisible(true);
    this.hotspots.setVisible(true);
    this.refreshHud();
    this.save();

    if (recovered) await this.ending.showRecord();
    if (!this.state.openingSeen) {
      // 오프닝: 흐린 연못에서 잉어 할머니가 이야기하고 매연대장이 잠깐 나타난다.
      const openingScene = this.data.scenes.opening;
      if (openingScene && this.scenes.has(openingScene)) this.enterScene(openingScene, 'map');
      this.setCameo('smog');
      await this.dialogue.say(this.data.dialogue.opening);
      this.dialogue.close();
      this.setCameo(null);
      this.state.openingSeen = true;
      this.save();
    }
  }

  // ----- 상태 -----

  // unlock: 필요한 구슬의 지역 id. "all"이면 구슬 4개가 모두 있어야 열린다(마지막 연못).
  isLocked(h) {
    if (!h.unlock) return false;
    if (h.unlock === 'all') return !this.data.config.regionOrder.every((r) => this.state.orbs.includes(r));
    return !this.state.orbs.includes(h.unlock);
  }

  isSolved(puzzleId) {
    return Boolean(puzzleId && this.state.puzzles[puzzleId]?.done);
  }

  itemName(itemId) {
    return this.data.puzzles.items.find((it) => it.id === itemId)?.name ?? itemId;
  }

  save() {
    if (!this.state.player) return;
    // 읽기 실패 뒤 시작한 임시 게임은 기존 기록을 덮어쓰지 않는다.
    const status = this.skipSave ? 'failed' : writeSave(this.state);
    if (this.saveStatus === status) return;
    this.saveStatus = status;
    const ui = this.data.dialogue.ui;
    this.saveNotice.hidden = status === 'saved';
    this.saveNotice.textContent = { failed: ui.saveFailed, savedWithoutLast: ui.lastFailed }[status] ?? '';
  }

  refreshHud() {
    this.hud.update(this.state, this.settings);
  }

  // 소리(효과음·배경음악) 켜기·끄기
  toggleSound() {
    this.settings.sfx = !this.settings.sfx;
    sound.setEnabled(this.settings.sfx);
    saveSettings(this.settings);
    this.refreshHud();
  }

  toggleReadAloud() {
    this.settings.readAloud = !this.settings.readAloud;
    speech.enabled = this.settings.readAloud;
    if (!speech.enabled) speech.stop();
    saveSettings(this.settings);
    this.refreshHud();
  }

  learnRebuttal(id) {
    if (!id || this.state.rebuttals.includes(id)) return;
    this.state.rebuttals.push(id);
    sound.sfx('learn');
    this.hud.flashNotebook();
    this.save();
  }

  solvePuzzle(puzzleId, itemId) {
    const p = (this.state.puzzles[puzzleId] ??= { tries: 0, hints: 0 });
    p.done = true;
    this.state.inventory = this.state.inventory.filter((it) => it !== itemId);
    if (this.selectedItem === itemId) this.selectedItem = null;
    this.rebuildHotspots();
    this.refreshHud();
    const completed = this.completeRound();
    this.save();
    return completed;
  }

  // 정답·승리와 함께 기록을 확정한다. 대사 도중 끊긴 옛 저장에도 같은 규칙을 적용한다.
  completeRound() {
    const s = this.state;
    if (s.result) return false;
    if ((s.round ?? 1) === 1) {
      if (!s.duels?.boss?.won) return false;
      s.finishedAt ??= new Date().toISOString();
    } else {
      if (!this.data.puzzles.puzzles.every((p) => this.isSolved(p.id))) return false;
      s.roundFinishedAt ??= new Date().toISOString();
    }
    s.result = computeResult(this);
    return true;
  }

  // 한 번 더 도전: 엔딩 뒤에 퍼즐 12개를 아직 안 본 다른 버전으로 다시 푼다.
  // 구슬·받아칠 말은 그대로 두고, 물건은 새로 숨긴다. 앞 판 기록은 rounds에 남긴다.
  async startNextRound() {
    const s = this.state;
    if (!s.result) {
      // 지금 판을 아직 다 풀지 않았으면 남은 퍼즐 수만 알려 준다.
      const left = this.data.puzzles.puzzles.filter((p) => !this.isSolved(p.id)).length;
      await this.dialogue.say([{ speaker: 'rani', text: fillNames(this.data.dialogue.ui.againNotYet, { n: left }) }]);
      this.dialogue.close();
      return;
    }
    s.badges = badgeProgress(this).filter((b) => b.earned).map((b) => b.id);
    s.rounds = [...(s.rounds ?? []), s.result];
    s.round = (s.round ?? 1) + 1;
    s.roundStartSeconds = s.playSeconds;
    const puzzles = {};
    for (const def of this.data.puzzles.puzzles) {
      const prev = s.puzzles[def.id]?.version;
      const others = def.versions.filter((v) => v.id !== prev);
      const pool = others.length ? others : def.versions;
      puzzles[def.id] = { tries: 0, hints: 0, done: false, version: pool[Math.floor(Math.random() * pool.length)].id };
    }
    s.puzzles = puzzles;
    s.inventory = [];
    s.picked = [];
    s.itemSlots = placeItems(this.data);
    s.roundFinishedAt = null;
    s.result = null;
    this.selectItem(null);
    this.enterScene('map', null);
    this.save();
    this.refreshHud();
    const ui = this.data.dialogue.ui;
    await this.dialogue.say([{ speaker: 'rani', text: fillNames(ui.againStart, { round: s.round }) }]);
    this.dialogue.close();
  }

  // 한 번 더 도전에서 퍼즐을 모두 풀면 그 판의 기록을 보여 준다.
  async showRoundResult() {
    const s = this.state;
    const ui = this.data.dialogue.ui;
    await this.dialogue.say([{ speaker: 'rani', text: fillNames(ui.againDone, { round: s.round }) }]);
    this.dialogue.close();
    await this.ending.showRecord();
  }

  // 지역 퍼즐 3개를 다 풀었는지
  regionPuzzlesDone(region) {
    const ids = this.data.puzzles.items.filter((it) => it.region === region).map((it) => it.puzzle);
    return ids.length > 0 && ids.every((id) => this.isSolved(id));
  }

  // 부하는 지역 퍼즐과 특별 임무를 마치면 나타나고, 구슬을 되찾으면 사라진다.
  // 잠깐 등장하는 캐릭터(cameo)는 그 장면이 연출 중일 때만 보인다.
  isHidden(h) {
    if (h.cameo) return this.cameo !== h.cameo;
    return Boolean(h.duel) && (this.state.orbs.includes(h.duel) ||
      !this.regionPuzzlesDone(h.duel) || !missionDone(this, h.duel));
  }

  setCameo(id) {
    this.cameo = id;
    this.rebuildHotspots();
  }

  // 장면을 서서히 겹쳐 바꾼다(연못이 맑아질 때). 끝나면 풀린다.
  fadeTo(sceneId, seconds) {
    this.fade = { from: this.visibleScene(), t0: this.time, sec: seconds };
    this.enterScene(sceneId, null);
    this.hotspots.setVisible(false);
    return new Promise((resolve) => {
      setTimeout(() => {
        this.fade = null;
        this.hotspots.setVisible(true);
        resolve();
      }, seconds * 1000);
    });
  }

  // 지금 보이는 클릭 영역만 남긴 장면
  visibleScene(scene = this.scene) {
    const hotspots = (scene.hotspots || []).filter((h) => !this.isHidden(h));
    return hotspots.length === (scene.hotspots || []).length ? scene : { ...scene, hotspots };
  }

  // 부하가 있는 장면 이름 (그 장면으로 가는 출구의 이름표)
  minionPlace(region) {
    const scenes = [...this.scenes.values()];
    const home = scenes.find((sc) => (sc.hotspots || []).some((h) => h.duel === region));
    if (!home) return '';
    const exit = scenes.flatMap((sc) => sc.hotspots || []).find((h) => h.type === 'exit' && h.to === home.id);
    return exit?.label ?? '';
  }

  minionLine(region) {
    const minion = this.data.dialogue.duels[region]?.speaker;
    const name = this.data.config.characters[minion] ?? minion;
    return fillNames(this.data.dialogue.ui.raniDuel, { place: this.minionPlace(region), minion: name });
  }

  // 지도 핀이 가리키는 지역의 구슬을 되찾았으면 그 지역 id
  orbAt(h) {
    if (h.style !== 'pin') return undefined;
    const region = this.scenes.get(h.to)?.region;
    return this.state.orbs.includes(region) ? region : undefined;
  }

  gainOrb(region) {
    if (!this.state.orbs.includes(region)) this.state.orbs.push(region);
    this.flashT0 = this.time; // 화면이 한 번 환해진다
    sound.sfx('orb');
    this.rebuildHotspots();
    this.refreshHud();
    this.save();
  }

  // ----- 결투 무대 -----

  enterDuel(kind, speaker) {
    this.selectItem(null);
    this.mode = 'duel';
    const rect = kind === 'boss' ? DUEL_RECT.boss : DUEL_RECT.minion;
    const sprite = `ch_${speaker}`;
    this.duel = {
      kind,
      opponent: { type: 'npc', id: speaker, sprite, rect, villain: true },
      score: { win: 0, lose: 0 },
      toWin: 2,
      maxLoses: 1,
      anim: null
    };
    this.hotspots.build({ ...this.scenes.get('duel'), hotspots: [] });
    sound.music('duel');
    this.scoreBox.hidden = false;
    this.renderScore();
  }

  leaveDuel() {
    this.duel = null;
    this.scoreBox.hidden = true;
    sound.musicForRegion(this.scene.region);
    this.mode = 'idle';
    this.rebuildHotspots();
    this.hotspots.setVisible(true);
  }

  duelHit(ok) {
    this.duel.anim = { ok, t0: this.time };
    if (ok) this.shakeT0 = this.time;
    sound.sfx(ok ? 'correct' : 'wrong');
    this.renderScore();
  }

  // ● 이긴 판, ✕ 진 판, ○ 남은 판
  renderScore() {
    const d = this.duel;
    if (!d) return;
    const names = this.data.config.characters;
    const marks = (filled, total, cls) => {
      const box = el('span', 'marks');
      for (let i = 0; i < total; i++) {
        const m = el('span', i < filled ? cls : null, i < filled ? (cls === 'lost' ? '✕' : '●') : '○');
        box.append(m);
      }
      return box;
    };
    const left = el('span', null, `${names.hwanggu} `);
    left.append(marks(d.score.win, d.toWin, 'won'));
    const right = el('span');
    right.append(marks(d.score.lose, d.maxLoses, 'lost'), ` ${names[d.opponent.id] ?? d.opponent.id}`);
    this.scoreBox.replaceChildren(left, right);
  }

  // 결투 상대의 움직임: 맞히면 좌우로 휘청, 틀리면 위아래로 통통
  duelOffset() {
    const a = this.duel?.anim;
    if (!a) return [0, 0];
    const t = this.time - a.t0;
    if (t > 0.5) return [0, 0];
    if (a.ok) return [Math.floor(t / 0.08) % 2 === 0 ? 3 : -3, 0];
    return [0, -Math.round(Math.abs(Math.sin((t / 0.25) * Math.PI)) * 4)];
  }

  // 방금 맞혔으면(0.5초) 상대가 휘청임 그림, 틀렸으면 황구가 휘청임 그림
  duelAnimActive(ok) {
    const a = this.duel?.anim;
    return Boolean(a && a.ok === ok && this.time - a.t0 < 0.5);
  }

  // 퍼즐 실행 자리. 4단계에서 퍼즐 창이 이 함수를 바꿔 끼운다.
  async runPuzzle(puzzleId) {
    if (this.puzzleRunner) return this.puzzleRunner(puzzleId);
    console.warn('퍼즐 창이 아직 없어서 바로 푼 것으로 처리해요:', puzzleId);
    return true;
  }

  // ----- 킁킁과 라니 -----

  // 킁킁(언제나 무료): 클릭할 수 있는 곳이 잠깐 반짝인다.
  onSniff() {
    if (this.mode === 'start' || this.dialogue.active) return;
    if (this.puzzle.isOpen) {
      this.puzzle.sniff();
      return;
    }
    if (this.mode !== 'idle') return;
    this.sniffStart = this.time;
  }

  // 라니에게 묻기: 퍼즐 중에는 개념 한 줄(힌트 수에 기록), 평소에는 다음에 할 일을 알려준다.
  onRani() {
    if (this.mode === 'start' || this.dialogue.active) return;
    if (this.puzzle.isOpen) {
      this.puzzle.hint();
      return;
    }
    if (this.mode !== 'idle') return;
    const ui = this.data.dialogue.ui;
    const region = this.scene.region;
    let text = ui.raniTalk;
    if (this.scene.noPlayer) text = ui.raniMap;
    else {
      const usable = this.state.inventory.find((it) => {
        const item = this.data.puzzles.items.find((x) => x.id === it);
        return item && !this.isSolved(item.puzzle);
      });
      const hidden = Object.entries(this.state.itemSlots)
        .filter(([sceneId]) => this.scenes.get(sceneId)?.region === region)
        .some(([, list]) => list.some((p) => !this.state.picked.includes(p.item)));
      const regionRebuttals = this.data.rebuttals.rebuttals.filter((rb) => rb.region === region);
      const readyToDuel = regionRebuttals.every((rb) => this.state.rebuttals.includes(rb.id));
      if (usable) text = fillNames(ui.raniUseItem, { item: this.itemName(usable) });
      else if (hidden) text = ui.raniFindItems;
      else if (this.regionPuzzlesDone(region) && !this.state.orbs.includes(region)) {
        if (!missionDone(this, region)) text = missionReminder(this, region);
        else text = readyToDuel ? this.minionLine(region) : ui.raniDuelShort;
      } else if (this.state.orbs.includes(region)) text = ui.raniRegionDone;
    }
    this.dialogue.say([{ speaker: 'rani', text }]).then(() => this.dialogue.close());
  }

  // 받아칠 말 수첩 열기·닫기
  onNotebook() {
    if (this.notebook.isOpen) {
      this.notebook.close();
      return;
    }
    if (this.mode !== 'idle' || this.dialogue.active) return;
    this.selectItem(null);
    this.notebook.open();
  }

  // ----- 장면 -----

  enterScene(id, fromId) {
    const scene = this.scenes.get(id);
    this.state.scene = id;
    const spawn = scene.spawn || {};
    const pos = spawn[`from_${fromId}`] || Object.values(spawn)[0] || [160, 124];
    this.player.x = pos[0];
    this.player.y = pos[1];
    this.player.facing = pos[0] > SCENE_W / 2 ? -1 : 1;
    this.player.walking = false;
    this.fx.clear();
    this.rebuildHotspots();
    if (!this.duel) sound.musicForRegion(scene.region);
  }

  // 숨은 물건까지 포함해 클릭 영역을 다시 깐다.
  rebuildHotspots() {
    const items = itemsInScene(this.state, this.scene).map((p) => ({
      type: 'item',
      id: p.item,
      item: p.item,
      rect: p.rect
    }));
    this.hotspots.build(this.visibleScene(), items);
  }

  onHotspot(h) {
    if (this.mode !== 'idle' || this.dialogue.active) return;
    // 물건을 골라 둔 채 누르면 그 물건을 쓴다.
    if (this.selectedItem && (h.type === 'npc' || h.type === 'item')) {
      const itemId = this.selectedItem;
      this.selectItem(null);
      if (h.type === 'npc') {
        this.useItem(h, itemId);
        return;
      }
    }
    if (h.type === 'exit') this.useExit(h);
    else if (h.type === 'fx') this.playFx(h);
    else if (h.type === 'npc' && h.duel) this.runAction(challengeMinion(this, h));
    else if (h.type === 'npc') this.runAction(talkTo(this, h));
    else if (h.type === 'item') this.pickUp(h);
  }

  // 비동기 대화·결투 중 오류가 나도 대화 잠금(catcher)이 풀리지 않는 일이 없게 한다.
  runAction(promise) {
    promise
      .then(() => this.save())
      .catch((err) => {
        console.error(err);
        if (this.duel) this.leaveDuel();
        if (this.dialogue.active) this.dialogue.close();
      });
  }

  selectItem(itemId) {
    this.selectedItem = this.selectedItem === itemId ? null : itemId;
    this.refreshHud();
  }

  useItem(h, itemId) {
    if (this.mode !== 'idle' || this.dialogue.active) return;
    this.runAction(useItemOn(this, h, itemId));
  }

  pickUp(h) {
    // 지역이 모두 열려 있어 여러 지역 물건을 한꺼번에 주울 수 있다. 칸이 다 차면 라니가 알려 준다.
    if (this.state.inventory.length >= INVENTORY_SIZE) {
      this.dialogue.say([{ speaker: 'rani', text: this.data.dialogue.ui.bagFull }]).then(() => this.dialogue.close());
      return;
    }
    this.state.picked.push(h.item);
    this.state.inventory.push(h.item);
    // 주운 물건이 황구 머리 위로 떠오른다.
    this.pickup = { item: h.item, t0: this.time };
    sound.sfx('item');
    this.rebuildHotspots();
    this.refreshHud();
    this.save();
  }

  playFx(h) {
    const key = this.scene.id + '.' + h.id;
    const observed = (this.state.observed ??= []);
    if (!observed.includes(key)) {
      observed.push(key);
      this.save();
    }
    this.fx.set(h.id, { action: h.action, t0: this.time });
    sound.sfx('click');
  }

  // 빈 곳을 누르면 셋 중 한 번꼴로 꼬리 쫓기 개그
  onEmptyClick(e) {
    if (this.mode !== 'idle' || this.dialogue.active || this.scene.noPlayer) return;
    if (e.target !== this.screen.canvas) return;
    if (Math.random() > 0.34) return;
    const lines = this.data.dialogue.tailLines || [];
    if (!lines.length) return;
    this.player.spinUntil = this.time + 0.8;
    const text = lines[Math.floor(Math.random() * lines.length)];
    this.dialogue.say([{ speaker: 'hwanggu', text }]).then(() => this.dialogue.close());
  }

  useExit(h) {
    if (this.isLocked(h)) {
      this.hotspots.showTip(h);
      return;
    }
    // 게임을 끝낸 뒤에는 맑은 연못으로 간다.
    const to = h.to === 'pond_1' && this.state.finishedAt ? 'pond_2' : h.to;
    if (!this.scenes.has(to)) {
      console.warn('아직 없는 장면이에요:', to);
      return;
    }
    this.selectItem(null);
    sound.sfx('move');
    const dir = h.rect[0] + h.rect[2] / 2 < SCENE_W / 2 ? -1 : 1;
    this.pending = { to, from: this.state.scene, dir };
    this.hotspots.setVisible(false);
    if (this.scene.noPlayer) {
      this.startSlide();
      return;
    }
    this.mode = 'walk';
    this.t = 0;
    this.walkFrom = this.player.x;
    this.walkTo = dir < 0 ? -30 : SCENE_W + 30;
    this.player.facing = dir;
    this.player.walking = true;
  }

  startSlide() {
    this.mode = 'slide';
    this.t = 0;
    this.prevScene = this.scene;
    this.prevItems = itemsInScene(this.state, this.prevScene);
    this.enterScene(this.pending.to, this.pending.from);
    this.hotspots.setVisible(false);
    this.save();
  }

  // 대사를 띄울 자리(말하는 캐릭터 머리 위, 논리 좌표)
  // 결투 무대에 그려진 황구·라니·상대의 자리 [x, y, 너비, 높이] (논리 좌표, 그림 크기 기준)
  duelBodies() {
    const size = (sprite, w, h) => {
      const img = getImage(`assets/ch/${sprite}_idle.png`);
      return img ? [img.width, img.height] : [w, h];
    };
    const { x, y } = DUEL_PLAYER;
    const [hw, hh] = size('ch_hwanggu', 28, 40);
    const [rw, rh] = size('ch_rani', 20, 32);
    const o = this.duel.opponent;
    const [ow, oh] = size(o.sprite, o.rect[2], o.rect[3]);
    return [
      [x - hw / 2, y - hh, hw, hh],
      [x - RANI_GAP - rw / 2, y - rh, rw, rh],
      [o.rect[0] + (o.rect[2] - ow) / 2, o.rect[1] + o.rect[3] - oh, ow, oh]
    ];
  }

  // 결투 무대에서 황구 오른쪽 끝과 상대 왼쪽 끝 사이의 빈 가로 구간 [왼쪽, 오른쪽] (논리 좌표)
  duelGap() {
    const [hwanggu, , opponent] = this.duelBodies();
    return [Math.ceil(hwanggu[0] + hwanggu[2]) + 2, Math.floor(opponent[0]) - 2];
  }

  anchorOf(speaker) {
    // 퍼즐 창이 열려 있거나 지도 화면이면 라니는 하단의 라니 버튼에서 말한다.
    if (speaker === 'rani' && (this.puzzle?.isOpen || this.scene.noPlayer)) return [62, 140];
    if (this.duel) {
      const o = this.duel.opponent;
      // 대장은 키가 커서 머리 위에 띄우면 점수판을 가리므로 무대 가운데 쪽 낮은 자리에 띄운다.
      if (speaker === o.id && this.duel.kind === 'boss') return [128, 56];
      if (speaker === o.id) return [o.rect[0] + o.rect[2] / 2, o.rect[1]];
      if (speaker === 'hwanggu') return [DUEL_PLAYER.x, DUEL_PLAYER.y - 42];
      if (speaker === 'rani') return [DUEL_PLAYER.x - RANI_GAP, DUEL_PLAYER.y - 34];
    }
    const npc = (this.scene.hotspots || []).find((h) => h.type === 'npc' && h.id === speaker);
    if (npc) return [npc.rect[0] + npc.rect[2] / 2, npc.rect[1]];
    if (!this.scene.noPlayer) {
      if (speaker === 'hwanggu') return [this.player.x, this.player.y - 42];
      if (speaker === 'rani') return [this.player.x - this.player.facing * RANI_GAP, this.player.y - 34];
    }
    return [160, 40];
  }

  // ----- 루프 -----

  loop(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    this.update(dt);
    this.draw();
    requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    for (const [id, anim] of this.fx) {
      if (this.time - anim.t0 > (FX_TIME[anim.action] ?? 0.4)) this.fx.delete(id);
    }
    if (this.mode !== 'start' && this.state.player) {
      this.state.playSeconds += dt;
      this.saveTimer = (this.saveTimer ?? 0) + dt;
      if (this.saveTimer > AUTOSAVE_SEC) {
        this.saveTimer = 0;
        this.save();
      }
    }
    // 꼬리 쫓기: 제자리에서 좌우로 빙글빙글
    if (this.player.spinUntil && this.time < this.player.spinUntil) {
      this.player.facing = Math.floor(this.time * 10) % 2 === 0 ? 1 : -1;
    }
    if (this.mode === 'walk') {
      this.t += dt;
      const p = Math.min(1, this.t / WALK_TIME);
      this.player.x = this.walkFrom + (this.walkTo - this.walkFrom) * p;
      if (p >= 1) this.startSlide();
    } else if (this.mode === 'slide') {
      this.t += dt;
      if (this.t >= SLIDE_TIME) {
        this.mode = 'idle';
        this.hotspots.setVisible(true);
      }
    }
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, SCENE_W, 180);
    const player = this.scene.noPlayer ? null : this.player;
    const view = {
      player,
      fx: this.fx,
      time: this.time,
      talking: this.dialogue.speaking,
      items: itemsInScene(this.state, this.scene),
      isLocked: (h) => this.isLocked(h),
      orbAt: (h) => this.orbAt(h),
      pickup: this.pickup
    };

    if (this.duel) {
      // 결투 무대: 왼쪽 황구·라니, 오른쪽 상대. 맞히면 화면이 0.2초 동안 1px 흔들린다.
      const shake = this.shakeT0 !== undefined && this.time - this.shakeT0 < 0.2;
      const ox = shake ? (Math.floor(this.time / 0.05) % 2 === 0 ? 1 : -1) : 0;
      const stage = { ...this.scenes.get('duel'), hotspots: [this.duel.opponent] };
      drawScene(ctx, stage, ox, {
        ...view,
        player: { ...DUEL_PLAYER, droop: this.duelAnimActive(false) },
        items: [],
        pickup: null,
        npcOffset: () => this.duelOffset(),
        npcHit: () => this.duelAnimActive(true)
      });
    } else if (this.mode === 'slide') {
      const p = Math.min(1, this.t / SLIDE_TIME);
      const dir = this.pending.dir;
      const ox = Math.round(dir * SCENE_W * (1 - p));
      const prev = { ...view, player: null, fx: new Map(), talking: null, items: this.prevItems };
      drawScene(ctx, this.prevScene, ox - dir * SCENE_W, prev);
      drawScene(ctx, this.scene, ox, view);
    } else {
      if (this.fade) {
        // 흐린 연못 위에 맑은 연못을 서서히 겹친다.
        const a = Math.min(1, (this.time - this.fade.t0) / this.fade.sec);
        drawScene(ctx, this.fade.from, 0, { ...view, player: this.player, items: [] });
        ctx.globalAlpha = a;
        drawScene(ctx, this.visibleScene(), 0, view);
        ctx.globalAlpha = 1;
      } else drawScene(ctx, this.visibleScene(), 0, view);
      this.drawSniff(ctx, view);
    }

    // 구슬을 되찾으면 화면이 한 번 환해진다(0.4초 동안 서서히 사라짐).
    if (this.flashT0 !== undefined && this.time - this.flashT0 < 0.4) {
      ctx.fillStyle = `rgba(255, 245, 210, ${0.7 * (1 - (this.time - this.flashT0) / 0.4)})`;
      ctx.fillRect(0, 0, SCENE_W, SCENE_H);
    }

    // 7층 하단 UI 바탕 (버튼과 글씨는 HTML). 나무 계기판 그림이 있으면 그림으로.
    const panel = getImage('assets/ui/ui_panel.png');
    if (panel) {
      ctx.drawImage(panel, 0, SCENE_H);
    } else {
      ctx.fillStyle = UI.bg;
      ctx.fillRect(0, SCENE_H, SCENE_W, 180 - SCENE_H);
      ctx.fillStyle = UI.gold;
      ctx.fillRect(0, SCENE_H, SCENE_W, 1);
    }

    if (this.mode !== 'slide' && !this.duel) this.hotspots.update(player);
  }

  // 킁킁 반짝임: 2.4초 동안 0.3초씩 켜졌다 꺼짐(초당 약 1.7회, 깜빡임 기준 3회 이하)
  drawSniff(ctx, view) {
    if (this.sniffStart === undefined) return;
    const t = this.time - this.sniffStart;
    if (t > 2.4) return;
    if (Math.floor(t / 0.3) % 2 !== 0) return;
    ctx.strokeStyle = UI.highlight;
    ctx.lineWidth = 1;
    const rects = [
      ...(this.visibleScene().hotspots || []).filter((h) => !this.isLocked(h)).map((h) => h.rect),
      ...view.items.map((it) => it.rect)
    ];
    for (const [x, y, w, h] of rects) ctx.strokeRect(x - 1.5, y - 1.5, w + 3, h + 3);
  }
}

// 개발용: 주소 끝에 ?orbs=sky,stream 을 붙이면 그 구슬을 가진 상태로 시작한다.
function applyDevOrbs(state) {
  const value = new URLSearchParams(location.search).get('orbs');
  if (!value) return;
  for (const id of value.split(',').filter(Boolean)) if (!state.orbs.includes(id)) state.orbs.push(id);
}
