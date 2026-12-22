// 말싸움 결투
// - 부하: 자기 지역 주장 2개를 모두 받아치면 이긴다(한 번 틀리면 그 판은 짐).
// - 대장: 주장 8개 중 5개를 꺼내 먼저 3판을 이기는 쪽이 이긴다.
// - 보기 4개 = 정답 1 + 다른 받아칠 말 3. 이미 배운 말 → 같은 지역의 다른 말 → 뒤 지역의 말 순서로 채운다.
// - 지면 주장 순서를 다시 섞어 바로 재도전하거나 나중에 할 수 있다.
import { fillNames } from '../engine/names.js';
import { sound } from './sound.js';

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

// 정답 하나에 섞을 보기 3개를 고른다.
export function buildChoices(correct, all, learned, regionOrder, count = 4) {
  const others = all.filter((rb) => rb.id !== correct.id);
  const rank = (rb) => regionOrder.indexOf(rb.region);
  const learnedOthers = shuffle(others.filter((rb) => learned.includes(rb.id)));
  const sameRegion = shuffle(others.filter((rb) => !learned.includes(rb.id) && rb.region === correct.region));
  const later = shuffle(others.filter((rb) => !learned.includes(rb.id) && rank(rb) > rank(correct)));
  const rest = shuffle(others.filter((rb) => !learned.includes(rb.id) && rank(rb) < rank(correct)));
  const picked = [...new Set([...learnedOthers, ...sameRegion, ...later, ...rest])].slice(0, count - 1);
  return shuffle([correct, ...picked]);
}

// 이 결투에 나올 주장 목록 (지역 id 또는 'boss')
function drawClaims(game, kind) {
  const { rules, rebuttals } = game.data.rebuttals;
  if (kind === 'boss') {
    return shuffle(rebuttals)
      .slice(0, rules.boss.claimsPerDuel)
      .map((rb) => ({ rb, text: rb.bossClaim }));
  }
  return shuffle(rebuttals.filter((rb) => rb.region === kind)).map((rb) => ({ rb, text: rb.minionClaim }));
}

export function duelRules(game, kind) {
  const { rules } = game.data.rebuttals;
  return kind === 'boss' ? rules.boss : rules.minion;
}

// 결투를 한 번(재도전 포함) 치르고, 이겼으면 true를 돌려준다.
export async function runDuel(game, kind) {
  const lines = game.data.dialogue.duels[kind];
  const ui = game.data.dialogue.ui;
  const dlg = game.dialogue;
  const speaker = lines.speaker;
  const all = game.data.rebuttals.rebuttals;
  const rules = duelRules(game, kind);
  const record = (game.state.duels[kind] ??= { tries: 0, won: false, seen: [], firstTryCorrect: 0 });
  const say = (who, texts) => dlg.say(texts.map((text) => ({ speaker: who, text })));

  game.enterDuel(kind, speaker);
  await say(speaker, lines.start);

  for (;;) {
    record.tries += 1;
    const claims = drawClaims(game, kind);
    const needWins = Math.min(rules.toWin, claims.length);
    const maxLoses = claims.length - needWins + 1;
    const score = { win: 0, lose: 0 };
    game.duel.score = score;
    game.duel.toWin = needWins;
    game.duel.maxLoses = maxLoses;
    game.renderScore();
    game.save();

    for (const claim of claims) {
      if (score.win >= needWins || score.lose >= maxLoses) break;
      await say(speaker, [claim.text]);
      const options = buildChoices(claim.rb, all, game.state.rebuttals, game.data.config.regionOrder, rules.choices);
      const chosen = await dlg.choose(
        options.map((rb) => ({ label: rb.text, value: rb })),
        { layout: 'duel' }
      );
      await say('hwanggu', [chosen.text]);
      const ok = chosen.id === claim.rb.id;
      // 처음 나온 주장을 한 번에 받아쳤는지 기록한다.
      if (!record.seen.includes(claim.rb.id)) {
        record.seen.push(claim.rb.id);
        if (ok) record.firstTryCorrect += 1;
      }
      if (ok) score.win += 1;
      else score.lose += 1;
      game.duelHit(ok);
      if (score.win >= needWins) {
        record.won = true;
        if (kind === 'boss') game.completeRound();
      }
      game.save();
      await say(speaker, [pick(ok ? lines.hit : lines.miss)]);
    }

    if (score.win >= needWins) {
      sound.sfx('win');
      await say(speaker, lines.win);
      dlg.close();
      game.leaveDuel();
      return true;
    }

    sound.sfx('lose');
    await say(speaker, lines.lose);
    await say('rani', lines.raniLose);
    const again = await dlg.choose([
      { label: ui.duelRetry, value: true },
      { label: ui.duelLater, value: false }
    ]);
    if (!again) {
      dlg.close();
      game.leaveDuel();
      return false;
    }
  }
}

// 부하를 눌렀을 때: 받아칠 말을 다 배웠는지 보고 결투 → 이기면 구슬
export async function challengeMinion(game, h) {
  const region = h.duel;
  const lines = game.data.dialogue.duels[region];
  const ui = game.data.dialogue.ui;
  const dlg = game.dialogue;
  await dlg.say(lines.appear.map((text) => ({ speaker: lines.speaker, text })));

  const needed = game.data.rebuttals.rebuttals.filter((rb) => rb.region === region);
  if (!needed.every((rb) => game.state.rebuttals.includes(rb.id))) {
    await dlg.say([{ speaker: 'rani', text: ui.duelNotReady }]);
    dlg.close();
    return;
  }
  dlg.close();
  const won = await runDuel(game, region);
  if (!won) return;
  game.gainOrb(region);
  const orb = game.data.config.names[`${region}Orb`] ?? region;
  // 다음에 갈 곳을 라니가 알려준다: 아직 구슬을 못 찾은 지역 중 하나, 다 모았으면 연못으로.
  // (지역은 처음부터 모두 열려 있어서 순서는 정해져 있지 않다.)
  const order = game.data.config.regionOrder;
  const next = order.find((r) => !game.state.orbs.includes(r));
  const place = next ? game.data.config.names[next] : game.data.config.names.pond;
  await dlg.say([
    { speaker: 'hwanggu', text: fillNames(ui.orbGet, { orb }) },
    { speaker: 'rani', text: fillNames(ui.raniNextRegion, { place }) }
  ]);
  dlg.close();
}
