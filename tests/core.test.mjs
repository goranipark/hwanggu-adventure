// 핵심 순수 함수 단위 테스트 (Node 내장 node:test 사용)
// 실행: npm test  (또는 node --test)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pickParticle, fillNames, fillDeep } from '../src/engine/names.js';
import { cleanPrefix, buildClasses, applySettings, encodeSettings, decodeSettings } from '../src/engine/settings.js';
import { placeItems, itemsInScene } from '../src/systems/inventory.js';
import { buildChoices } from '../src/systems/duel.js';
import { SONGS } from '../src/systems/sound.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', `${name}.json`), 'utf8'));

test('pickParticle: 받침 유무와 ㄹ 받침 예외를 고른다', () => {
  assert.equal(pickParticle('연못', '이', '가'), '이');
  assert.equal(pickParticle('바다', '이', '가'), '가');
  assert.equal(pickParticle('마을', '으로', '로'), '로');
  assert.equal(pickParticle('개울', '으로', '로'), '로');
  assert.equal(pickParticle('연못', '으로', '로'), '으로');
  assert.equal(pickParticle('탱구', '아', '야'), '야');
  assert.equal(pickParticle('하늘', '아', '야'), '아');
  assert.equal(pickParticle('ABC', '이', '가'), '가');
});

test('fillNames / fillDeep: 중첩 데이터에서 자리 표시를 바꾸고 모르는 키는 남긴다', () => {
  assert.equal(fillNames('{village}에서 {pond:으로/로} {unknown}', { village: '맑은샘', pond: '연못' }), '맑은샘에서 연못으로 {unknown}');
  const out = fillDeep({ a: ['{hero:아/야}', { b: '{hero}' }], n: 3 }, { hero: '탱구' });
  assert.deepEqual(out, { a: ['탱구야', { b: '탱구' }], n: 3 });
});

test('settings: cleanPrefix·buildClasses·applySettings 검증', () => {
  const config = readJson('config');
  assert.equal(cleanPrefix('Han-Bit 123456'), 'hanbit12');
  assert.deepEqual(buildClasses({ prefix: 'abc', grade: 4, count: 2 }, '{grade}학년 {n}반'), [
    { code: 'abc-4-1', label: '4학년 1반' },
    { code: 'abc-4-2', label: '4학년 2반' }
  ]);
  const updated = applySettings(
    config,
    {
      title: '  <새제목>{x}  ',
      names: { hero: '바둑이', village: '별마을' },
      classes: { prefix: 'star', grade: 5, count: 20 },
      nickname: {
        parts: [
          ['가', '가', '나', '다', '라'], // 중복 제거 후 4개 → 원래 목록 유지
          ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ'],
          ['하나', '둘', '셋', '넷', '다섯']
        ]
      },
      options: { sfx: false, hintAfterWrong: 9 }
    },
    '{grade}학년 {n}반'
  );
  assert.equal(updated.title, '새제목x');
  assert.equal(updated.names.hero, '바둑이');
  assert.equal(updated.characters.hwanggu, '바둑이');
  assert.equal(updated.names.village, '별마을');
  assert.equal(updated.classes.length, 15);
  assert.equal(updated.options.sfx, false);
  assert.equal(updated.options.hintAfterWrong, 5);
  assert.deepEqual(updated.nickname.parts, config.nickname.parts);
});

test('settings: encodeSettings / decodeSettings 왕복 변환', async () => {
  const sample = { title: '별빛 모험', classes: { prefix: 'hanbit', grade: 4, count: 3 }, options: { sfx: true, readAloud: false, hintAfterWrong: 2 } };
  const code = await encodeSettings(sample);
  assert.ok(code.startsWith('1'));
  assert.deepEqual(await decodeSettings(code), sample);
});

test('inventory: 물건은 필요한 주민과 다른 장면에 겹치지 않게 숨긴다', () => {
  const data = {
    config: readJson('config'),
    scenes: readJson('scenes'),
    puzzles: readJson('puzzles'),
    dialogue: readJson('dialogue')
  };
  const byDialogue = new Map(data.dialogue.npcs.map((n) => [n.id, n.needItem]));
  const needScene = new Map();
  for (const sc of data.scenes.scenes) {
    for (const h of sc.hotspots || []) {
      const item = h.type === 'npc' && h.dialogue ? byDialogue.get(h.dialogue) : null;
      if (item) needScene.set(item, sc.id);
    }
  }
  const placed = placeItems(data);
  const allPlaced = Object.entries(placed).flatMap(([sceneId, list]) => list.map((p) => ({ sceneId, ...p })));
  assert.equal(allPlaced.length, data.puzzles.items.length);
  for (const p of allPlaced) {
    assert.notEqual(p.sceneId, needScene.get(p.item));
  }
  const firstScene = data.scenes.scenes.find((s) => placed[s.id]?.length);
  const firstItem = placed[firstScene.id][0].item;
  const visible = itemsInScene({ itemSlots: placed, picked: [firstItem] }, firstScene);
  assert.ok(visible.every((x) => x.item !== firstItem));
});

test('duel: buildChoices는 중복 없이 정답과 배운 말을 우선 포함한다', () => {
  const { rebuttals } = readJson('rebuttals');
  const { regionOrder } = readJson('config');
  const target = rebuttals[0];
  const learned = [rebuttals[2].id, rebuttals[4].id];
  const choices = buildChoices(target, rebuttals, learned, regionOrder, 4);
  assert.equal(choices.length, 4);
  assert.equal(new Set(choices.map((c) => c.id)).size, 4);
  assert.ok(choices.some((c) => c.id === target.id));
  assert.ok(choices.some((c) => c.id === learned[0]));
  assert.ok(choices.some((c) => c.id === learned[1]));
});

test('sound: 모든 배경음악의 멜로디와 베이스 길이가 같다', () => {
  for (const [name, song] of Object.entries(SONGS)) {
    const mLen = song.melody.trim().split(/\s+/).length;
    const bLen = song.bass.trim().split(/\s+/).length;
    assert.equal(mLen, bLen, `${name}: melody(${mLen}) !== bass(${bLen})`);
  }
});

test('설정 페이지 미리보기가 읽는 문장은 데이터 파일에 모두 있다', () => {
  const source = fs.readFileSync(path.join(ROOT, 'src', 'teacher', 'teacher.js'), 'utf8');
  const data = { dialogue: readJson('dialogue'), missions: readJson('missions') };
  const refs = [...source.matchAll(/\b(dialogue|missions)((?:\.[A-Za-z]\w*)+)/g)];
  assert.ok(refs.length > 0);
  for (const [ref, file, keys] of refs) {
    const value = keys.slice(1).split('.').reduce((node, key) => node?.[key], data[file]);
    assert.notEqual(value, undefined, `${ref} 문장이 없어요`);
  }
});
