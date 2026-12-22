// 주민과 대화하기, 주민에게 물건 쓰기
// 선택지 action: puzzle(고민 듣기) · teach(과학 질문 → 받아칠 말 배우기) · joke(엉뚱한 농담) · end(그만 이야기하기)
import { fillNames } from '../engine/names.js';
import { runFinal } from './final.js';
import { missionDone, missionReminder } from './missions.js';

async function regionalProgress(game, speaker, offer) {
  const region = game.scene.region;
  const def = game.data.missions[region];
  const dlg = game.dialogue;
  if (offer && def.host === speaker && !missionDone(game, region)) {
    if (!game.state.missions?.[region]) await dlg.say([{ speaker, text: def.intro }]);
    dlg.close();
    await game.mission.open(region);
  }
  if (game.regionPuzzlesDone(region) && !game.state.orbs.includes(region)) {
    const text = missionDone(game, region) ? game.minionLine(region) : missionReminder(game, region);
    await dlg.say([{ speaker: 'rani', text }]);
  }
  dlg.close();
}

function findDialogue(game, h) {
  const d = game.data.dialogue.npcs.find((x) => x.id === h.dialogue);
  if (!d) console.warn('대화가 없어요:', h.dialogue);
  return d;
}

function puzzleOf(d) {
  return d.choices.find((c) => c.action === 'puzzle')?.puzzle;
}

export async function talkTo(game, h) {
  const d = findDialogue(game, h);
  if (!d) return;
  const dlg = game.dialogue;
  const speaker = d.speaker;
  const puzzleId = puzzleOf(d);
  const solved = () => game.isSolved(puzzleId);

  await dlg.say([{ speaker, text: solved() ? d.afterSolved : d.greet }]);

  for (;;) {
    const options = d.choices
      .filter((c) => !(c.action === 'puzzle' && solved()))
      .map((c) => ({ label: c.label, value: c }));
    const region = game.scene.region;
    if (solved() && game.data.missions[region]?.host === speaker && !missionDone(game, region)) {
      options.unshift({ label: game.data.missions.ui.resume, value: { action: 'mission' } });
    }
    const choice = await dlg.choose(options);

    if (choice.action === 'mission') return regionalProgress(game, speaker, true);

    if (choice.action === 'end') break;

    if (choice.action === 'puzzle') {
      await dlg.say([{ speaker, text: d.needLine }]);
      // 필요한 물건을 갖고 있으면 라니가 주민에게 끌어다 주라고 알려준다.
      if (game.state.inventory.includes(d.needItem)) {
        const hint = fillNames(game.data.dialogue.ui.dragHint, { item: game.itemName(d.needItem) });
        await dlg.say([{ speaker: 'rani', text: hint }]);
      }
      break;
    }

    if (choice.action === 'teach') {
      await dlg.say(choice.lines.map((text) => ({ speaker, text })));
      game.learnRebuttal(choice.rebuttal);
      continue;
    }

    if (choice.action === 'joke') {
      await dlg.say(choice.lines.map((text) => ({ speaker, text })));
      const jokes = (game.state.jokes ??= []);
      if (!jokes.includes(d.id)) {
        jokes.push(d.id);
        game.save();
      }
    }

    // 잉어 할머니: 구슬 4개가 모이면 최종장
    if (choice.action === 'final') {
      const all = game.data.config.regionOrder.every((r) => game.state.orbs.includes(r));
      if (!all) {
        await dlg.say([{ speaker, text: d.notReady }]);
        continue;
      }
      dlg.close();
      await runFinal(game);
      return;
    }

    // 맑아진 연못: 기록 다시 보기, 만든 사람
    if (choice.action === 'again') {
      dlg.close();
      await game.startNextRound();
      return;
    }

    if (choice.action === 'record' || choice.action === 'credits') {
      dlg.close();
      if (choice.action === 'record') await game.ending.showRecord();
      else await game.ending.showCredits();
      return;
    }
  }
  dlg.close();
}

// 인벤토리 물건을 주민에게 썼을 때
export async function useItemOn(game, h, itemId) {
  const dlg = game.dialogue;
  const d = h.type === 'npc' ? findDialogue(game, h) : null;
  if (!d || d.needItem !== itemId || game.isSolved(puzzleOf(d))) {
    await dlg.say([{ speaker: 'hwanggu', text: game.data.dialogue.ui.wrongItem }]);
    dlg.close();
    return;
  }
  const puzzleId = puzzleOf(d);
  dlg.close();
  const ok = await game.runPuzzle(puzzleId);
  if (!ok) return;
  // 퍼즐을 풀면 물건은 지역 안에서 소모되어 사라진다.
  const completed = game.solvePuzzle(puzzleId, itemId);
  await dlg.say([{ speaker: d.speaker, text: d.afterSolved }]);
  await regionalProgress(game, d.speaker, !game.state.orbs.includes(game.scene.region));
  if (completed) await game.showRoundResult();
}
