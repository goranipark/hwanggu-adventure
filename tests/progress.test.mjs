import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/game.js';
import { runDuel } from '../src/systems/duel.js';
import { newState, readSave, writeSave } from '../src/systems/save.js';
import { applySettings, buildClasses, validClassCount, validHintCount } from '../src/engine/settings.js';
import { randomNickname } from '../src/ui/start.js';
import { PuzzlePanel } from '../src/puzzles/panel.js';
import { advanceMission, badgeProgress, missionDone, missionReminder } from '../src/systems/missions.js';
import { talkTo, useItemOn } from '../src/systems/talk.js';
import { runFinal } from '../src/systems/final.js';

const data = {};
for (const name of ['config', 'puzzles', 'missions', 'scenes', 'dialogue', 'rebuttals']) {
  data[name] = JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'));
}

function mockStorage(t) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const entries = new Map();
  const storage = {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value)
  };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  return storage;
}

function gameForTest(cls = 'test-4-1') {
  const player = { class: cls, number: 7, nickname: '별보는 씩씩한 수달' };
  return Object.assign(Object.create(Game.prototype), {
    data,
    state: newState(player, data, {}),
    saveNotice: {},
    rebuildHotspots() {},
    refreshHud() {}
  });
}

test('모든 임무에서 잘못된 조작은 단계를 넘기지 않고, 저장한 단계부터 다시 풀 수 있다', (t) => {
  mockStorage(t);
  const game = gameForTest();
  const { player } = game.state;
  game.state.missions = {};
  const inputs = {
    sky: (s) => [s.id, s.orbit],
    stream: (s) => [s.from, s.to],
    lab: (s) => [1, s.water, s.answer], // 실제 결과와 다른 예상도 허용한다.
    farm: (s) => [s.id, s.answer, s.reason],
    pond: (s) => [s.answer, s.id]
  };
  for (const [key, answers] of Object.entries(inputs)) {
    const def = data.missions[key];
    game.state.missions[key] = { step: 0, phase: 0 };
    for (const [index, step] of def.steps.entries()) {
      for (const [phase, answer] of answers(step).entries()) {
        const rec = game.state.missions[key];
        assert.equal(missionDone(game, key), false);
        assert.equal(advanceMission(key, def, rec, -1), false);
        assert.equal(rec.step, index);
        assert.equal(rec.phase, phase);
        if (key === 'lab' && phase > 0) assert.equal(rec.prediction, 1);
        assert.equal(advanceMission(key, def, rec, answer), true);
        game.save();
        game.state = readSave(player.class, player.number).save;
      }
    }
    assert.ok(missionDone(game, key));
    assert.equal(advanceMission(key, def, game.state.missions[key], 0), false);
  }
  assert.deepEqual(game.state.puzzles, {});
  assert.deepEqual(game.state.duels, {});
});

test('퍼즐과 특별 임무를 모두 마쳐야 부하가 나타나며 기존 구슬은 그대로 인정한다', () => {
  const game = gameForTest();
  const state = game.state;
  for (const region of data.config.regionOrder) {
    const def = data.missions[region];
    const minion = { duel: region };
    const reminder = missionReminder(game, region);
    assert.ok(reminder.includes(data.config.characters[def.host]));
    assert.ok(!reminder.includes('{'));
    const items = data.puzzles.items.filter((it) => it.region === region);
    for (const it of items) state.puzzles[it.puzzle] = { done: true };
    assert.equal(game.isHidden(minion), true);
    (state.missions ??= {})[region] = { step: def.steps.length, phase: 0 };
    assert.equal(game.isHidden(minion), false);
    state.puzzles[items[0].puzzle].done = false;
    assert.equal(game.isHidden(minion), true);
    state.puzzles[items[0].puzzle].done = true;
    state.orbs.push(region);
    delete state.missions[region];
    assert.equal(game.isHidden(minion), true);
  }
  assert.equal(game.isLocked({ unlock: 'all' }), false);
});

test('담당 주민에게 물건을 주면 임무가 열리고 중단하면 같은 주민에게 이어 할 수 있다', async (t) => {
  mockStorage(t);
  const game = gameForTest();
  game.scenes = new Map(data.scenes.scenes.map((s) => [s.id, s]));
  game.state.scene = 'sky_2';
  const h = game.scene.hotspots.find((x) => x.id === 'squirrel');
  game.state.inventory = ['item_planet_box'];
  game.runPuzzle = async () => true;
  game.dialogue = {
    say() {}, close() {},
    choose(options) { return options.find((o) => o.value.action === 'mission').value; }
  };
  let opened = 0;
  game.mission = { open(key) {
    assert.equal(key, 'sky');
    opened++;
    return false;
  } };
  await useItemOn(game, h, 'item_planet_box');
  assert.equal(opened, 1);
  await talkTo(game, h);
  assert.equal(opened, 2);
  assert.deepEqual(game.state.inventory, []);
});

test('연못에서 중단하면 결투를 시작하지 않고 정화한 뒤에는 재도전 때 문제를 건너뛴다', async (t) => {
  mockStorage(t);
  const game = gameForTest();
  const s = game.state;
  s.scene = 'pond_1';
  s.orbs = [...data.config.regionOrder];
  s.rebuttals = data.rebuttals.rebuttals.map((r) => r.id);
  let attempts = 0;
  let claim;
  let win = false;
  game.dialogue = {
    say(lines) { claim = lines.at(-1).text; },
    close() {},
    choose(options) {
      if (options.some((o) => o.value === false)) return false;
      return options.find((o) => (o.value.bossClaim === claim) === win).value;
    }
  };
  game.mission = { open(key) {
    assert.equal(key, 'pond');
    attempts++;
    if (attempts === 1) return false;
    s.missions = { pond: { step: 4, phase: 0 } };
    return true;
  } };
  game.enterDuel = () => { game.duel = {}; };
  game.renderScore = game.duelHit = game.leaveDuel = () => {};
  game.fadeTo = (id) => { s.scene = id; };
  game.ending = { showRecord() {} };
  await runFinal(game);
  assert.equal(attempts, 1);
  assert.deepEqual(s.duels, {});
  await runFinal(game);
  assert.equal(s.duels.boss.won, false);
  assert.equal(s.scene, 'pond_1');
  win = true;
  await runFinal(game);
  assert.equal(attempts, 2);
  assert.equal(s.duels.boss.tries, 2);
  assert.equal(s.duels.boss.won, true);
  assert.equal(s.scene, 'pond_2');
  assert.ok(s.result);
});

test('배지는 중복 클릭을 세지 않고 도전 기록과 구분되며 다음 모험에도 유지된다', async (t) => {
  mockStorage(t);
  const game = gameForTest();
  const s = game.state;
  const regions = data.config.regionOrder;
  const scenes = data.scenes.scenes.filter((sc) => regions.includes(sc.region));
  assert.deepEqual(badgeProgress(game).map((b) => b.total), [12, 12, 5, 12, 36, 4]);
  s.jokes = ['d_owl', 'd_owl'];
  s.observed = ['sky_2.rock', 'sky_2.rock', 'sky_3.rock'];
  assert.deepEqual(badgeProgress(game).map((b) => b.n), [0, 0, 0, 1, 2, 0]);
  s.jokes = scenes.flatMap((sc) => sc.hotspots.map((h) => h.dialogue).filter(Boolean));
  s.observed = scenes.flatMap((sc) => sc.hotspots.filter((h) => h.type === 'fx').map((h) => sc.id + '.' + h.id));
  s.picked = data.puzzles.items.map((it) => it.id);
  for (const p of data.puzzles.puzzles) s.puzzles[p.id] = { done: true, firstTry: true };
  s.missions = Object.fromEntries(regions.map((k) => [k, { step: data.missions[k].steps.length, phase: 0 }]));
  for (const id of [...regions, 'boss']) s.duels[id] = { won: true, tries: 1 };
  s.duels.sky.tries = 2;
  assert.deepEqual(badgeProgress(game).filter((b) => !b.earned).map((b) => b.id), ['duel']);
  s.duels.sky.tries = 1;
  assert.equal(game.completeRound(), true);
  game.dialogue = { say() {}, close() {} };
  game.enterScene = (id) => { game.state.scene = id; };
  await game.startNextRound();
  assert.ok(badgeProgress(game).every((b) => b.earned));
  assert.equal(game.state.picked.length, 0);
});

test('두 번째 모험은 마지막 정답과 동시에 완료 기록을 저장하고 중복 계산하지 않는다', async (t) => {
  mockStorage(t);
  const game = gameForTest();
  const s = game.state;
  Object.assign(s, { round: 2, rounds: [{ round: 1 }], playSeconds: 200, roundStartSeconds: 120, duels: { boss: { won: true } } });
  for (const p of data.puzzles.puzzles) s.puzzles[p.id] = { done: true, firstTry: true };
  const item = data.puzzles.items.at(-1);
  s.inventory = [item.id];
  s.puzzles[item.puzzle].done = false;
  assert.equal(game.completeRound(), false);
  assert.equal(game.solvePuzzle(item.puzzle, item.id), true);
  const saved = readSave(s.player.class, s.player.number).save;
  assert.deepEqual(saved.inventory, []);
  assert.equal(saved.result.round, 2);
  assert.equal(saved.result.firstTryCorrect, 12);
  assert.equal(saved.result.playSeconds, 80);
  assert.ok(saved.result.finishedAt);
  s.playSeconds += 10;
  assert.equal(game.completeRound(), false);
  assert.deepEqual(s.result, saved.result);

  // 이전 버전에서 퍼즐만 완료된 채로 끊긴 경우
  game.state = { ...saved, roundFinishedAt: null, result: null };
  assert.equal(game.completeRound(), true);
  game.dialogue = { say() {}, close() {} };
  game.enterScene = (id) => { game.state.scene = id; };
  await game.startNextRound();
  assert.equal(game.state.round, 3);
  assert.deepEqual(game.state.rounds.map((r) => r.round), [1, 2]);
  assert.equal(game.completeRound(), false);
});

test('첫 모험은 대장 승리 대사를 읽기 전부터 기록을 불러올 수 있다', async (t) => {
  mockStorage(t);
  const game = gameForTest();
  const s = game.state;
  s.scene = 'pond_1';
  for (const p of data.puzzles.puzzles) s.puzzles[p.id] = { done: true, firstTry: true };
  assert.equal(game.completeRound(), false);
  let claim;
  let checked = false;
  game.enterDuel = () => { game.duel = {}; };
  game.renderScore = game.duelHit = game.leaveDuel = () => {};
  game.dialogue = {
    say(lines) {
      claim = lines.at(-1).text;
      if (!s.duels.boss.won || checked) return;
      const { save } = readSave(s.player.class, s.player.number);
      assert.ok(save.finishedAt);
      assert.equal(save.result.finishedAt, save.finishedAt);
      assert.equal(save.result.firstTryCorrect, 15);
      checked = true;
    },
    choose(options) {
      return options.find(({ value }) => value.bossClaim === claim).value;
    },
    close() {}
  };
  assert.equal(await runDuel(game, 'boss'), true);
  assert.ok(checked);
  s.result = s.finishedAt = null;
  s.scene = 'pond_2';
  assert.equal(game.completeRound(), true);
  assert.equal(s.result.totalQuestions, 15);
});

test('숫자로 끝나는 학교 줄임말과 두 자리 반을 구별하고 옛 기록을 보존한다', (t) => {
  mockStorage(t);
  const a = buildClasses({ prefix: 'test', grade: 4, count: 11 }).at(-1).code;
  const b = buildClasses({ prefix: 'test4', grade: 1, count: 1 })[0].code;
  assert.notEqual(a, b);
  const legacy = gameForTest('test411').state;
  legacy.rounds = [{ class: 'test411' }];
  legacy.result = { class: 'test411' };
  writeSave(legacy);
  const { save, ambiguous } = readSave(a, 7);
  assert.ok(ambiguous);
  assert.equal(save.player.class, a);
  assert.equal(save.result.class, a);
  assert.equal(save.rounds[0].class, a);
  assert.ok(readSave(b, 7).ambiguous);
  save.scene = 'sky_1';
  writeSave(save);
  writeSave(gameForTest(b).state);
  assert.equal(readSave(a, 7).save.scene, 'sky_1');
  assert.equal(readSave(b, 7).save.scene, 'map');
  assert.deepEqual(readSave('test411', 7).save, legacy);
  writeSave(gameForTest('test41').state);
  assert.equal(readSave('test-4-1', 7).ambiguous, false);
});

test('저장 실패와 마지막 사용자 기억 실패를 구분하고 정상 저장되면 안내를 지운다', (t) => {
  const storage = mockStorage(t);
  const game = gameForTest();
  const set = storage.setItem;
  const fail = () => { throw new Error('저장 제한'); };
  storage.setItem = fail;
  game.save();
  assert.equal(game.saveNotice.textContent, data.dialogue.ui.saveFailed);
  storage.setItem = (k, v) => k === 'hwanggu:last' ? fail() : set(k, v);
  game.save();
  assert.equal(game.saveNotice.textContent, data.dialogue.ui.lastFailed);
  assert.ok(readSave('test-4-1', 7).save);
  storage.setItem = set;
  game.save();
  assert.ok(game.saveNotice.hidden);
  set('hwanggu:save:test-4-1:7', JSON.stringify({ player: game.state.player }));
  assert.ok(readSave('test-4-1', 7).failed);
  storage.getItem = fail;
  assert.ok(readSave('test-4-1', 7).failed);
  game.skipSave = true;
  storage.setItem = () => assert.fail('임시 게임은 저장하지 않는다');
  game.save();
  assert.equal(game.saveNotice.hidden, false);
});

test('별명 낱말이 전부 다섯 글자여도 공백을 포함한 17자로 시작할 수 있다', () => {
  const words = ['고구마먹는', '목도리두른', '아기고양이', '도토리줍는', '동글동글한'];
  const { nickname } = applySettings(data.config, { nickname: { parts: [words, words, words] } });
  const name = randomNickname(nickname.parts, nickname.maxLength);
  assert.equal(name.length, 17);
  assert.ok(name.length <= nickname.maxLength);
});

test('교사용 반 수와 힌트 횟수는 정해진 범위의 정수만 허용한다', () => {
  for (const [valid, max] of [[validClassCount, 15], [validHintCount, 5]]) {
    for (const n of [0, -1, 1.5, NaN, max + 1]) assert.equal(valid(n), false);
    for (const n of [1, max]) assert.equal(valid(n), true);
  }
});

test('채점 동안 힌트 사용과 중복 제출을 막고 채점이 끝나면 잠금을 푼다', async () => {
  const panel = Object.assign(Object.create(PuzzlePanel.prototype), {
    body: {}, game: { hud: { raniBtn: {} } }, rec: { hints: 0 }
  });
  panel.setBusy(true);
  await panel.hint();
  await panel.check();
  assert.equal(panel.rec.hints, 0);
  assert.ok(panel.body.inert && panel.game.hud.raniBtn.disabled);
  panel.setBusy(false);
  assert.equal(panel.body.inert, false);
  assert.equal(panel.game.hud.raniBtn.disabled, false);
});
