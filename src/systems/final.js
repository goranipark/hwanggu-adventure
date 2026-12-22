// 최종장: 구슬 놓기 → 매연대장 등장 → 대장 결투 → 연못이 맑아짐 → 엔딩 기록
import { fillNames } from '../engine/names.js';
import { runDuel } from './duel.js';

// 엔딩에 보여주고 나중에 리더보드로 보낼 기록 (03_data.md의 리더보드 기록 항목)
// round가 2 이상(한 번 더 도전)이면 결투 없이 그 판의 퍼즐과 시간만 센다.
export function computeResult(game) {
  const s = game.state;
  const round = s.round ?? 1;
  const puzzles = Object.entries(s.puzzles);
  const duels = round > 1 ? [] : Object.values(s.duels || {});
  const firstTryPuzzles = puzzles.filter(([, p]) => p.done && p.firstTry).length;
  const firstTryDuels = duels.reduce((n, d) => n + (d.firstTryCorrect || 0), 0);
  const asked = duels.reduce((n, d) => n + (d.seen?.length || 0), 0);
  return {
    class: s.player.class,
    number: s.player.number,
    nickname: s.player.nickname,
    firstTryCorrect: firstTryPuzzles + firstTryDuels,
    totalQuestions: puzzles.filter(([, p]) => p.done).length + asked,
    hintsUsed: puzzles.reduce((n, [, p]) => n + (p.hints || 0), 0),
    playSeconds: Math.round(s.playSeconds - (s.roundStartSeconds ?? 0)),
    round,
    wrongPuzzles: puzzles.filter(([, p]) => (p.tries || 0) >= 2).map(([id]) => id),
    finishedAt: round > 1 ? s.roundFinishedAt ?? null : s.finishedAt
  };
}

export async function runFinal(game) {
  const dlg = game.dialogue;
  const fin = game.data.dialogue.final;
  const names = game.data.config.names;

  await dlg.say(fin.beforeDuel);
  // 구슬을 하나씩 연못에 놓는다: 놓을 때마다 화면이 한 번 환해진다.
  for (const region of game.data.config.regionOrder) {
    game.flashT0 = game.time;
    await dlg.say([{ speaker: 'hwanggu', text: fillNames(fin.placeOrb, { orb: names[`${region}Orb`] }) }]);
  }

  game.setCameo('smog');
  await dlg.say(fin.smogAppear);
  dlg.close();

  const won = await runDuel(game, 'boss');
  if (!won) {
    game.setCameo(null);
    await dlg.say([{ speaker: 'carp', text: fin.later }]);
    dlg.close();
    return;
  }

  // 대장의 패배 대사는 결투(duels.boss.win)에서 이미 나왔다.
  game.setCameo(null);
  await game.fadeTo('pond_2', 3);
  await dlg.say(fin.clear);
  dlg.close();

  game.state.finishedAt = new Date().toISOString();
  game.state.result = computeResult(game);
  game.save();
  await game.ending.showRecord();
}
