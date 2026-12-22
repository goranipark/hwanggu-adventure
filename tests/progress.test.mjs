import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/game.js';
import { runDuel } from '../src/systems/duel.js';
import { newState, readSave, writeSave } from '../src/systems/save.js';
import { applySettings, buildClasses, validClassCount, validHintCount } from '../src/engine/settings.js';
import { randomNickname } from '../src/ui/start.js';
import { PuzzlePanel } from '../src/puzzles/panel.js';

const data = {};
for (const name of ['config', 'puzzles', 'scenes', 'dialogue', 'rebuttals']) {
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
