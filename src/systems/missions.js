import { fillNames } from '../engine/names.js';

export function missionDone(game, key) {
  return (game.state.missions?.[key]?.step ?? 0) >= game.data.missions[key].steps.length;
}

// 한 단계 안의 조작도 저장한다. 예상은 정답과 달라도 실험으로 확인할 수 있다.
export function advanceMission(key, def, progress, value) {
  const step = def.steps[progress.step];
  if (!step) return false;
  const phase = progress.phase;
  let targets;
  switch (key) {
    case 'sky': targets = [step.id, step.orbit]; break;
    case 'stream': targets = [step.from, step.to]; break;
    case 'lab':
      if (!phase && def.sizes[value] === undefined) return false;
      targets = [value, step.water, step.answer];
      break;
    case 'farm': targets = [step.id, step.answer, step.reason]; break;
    case 'pond': targets = [step.answer, step.id]; break;
    default: return false;
  }
  if (targets[phase] !== value) return false;
  if (key === 'lab' && !phase) progress.prediction = value;
  progress.phase++;
  if (progress.phase === targets.length) {
    progress.step++;
    progress.phase = 0;
    delete progress.prediction;
  }
  return true;
}

export function missionReminder(game, region) {
  const host = game.data.missions[region].host;
  const home = game.data.scenes.scenes.find((s) => s.hotspots?.some((h) => h.id === host));
  const exit = game.data.scenes.scenes.filter((s) => s.region === region)
    .flatMap((s) => s.hotspots ?? []).find((h) => h.to === home.id);
  return fillNames(game.data.missions.ui.return, {
    teacher: game.data.config.characters[host],
    place: exit?.label ?? game.data.config.names[region]
  });
}

// 지역마다 같은 이름의 바위나 구름이 있어 장면 번호와 함께 센다.
export function regionalLog({ data, state }, region) {
  const spots = data.scenes.scenes.filter((s) => s.region === region)
    .flatMap((s) => s.hotspots.map((h) => ({ ...h, key: s.id + '.' + h.id })));
  const people = spots.filter((h) => h.dialogue);
  const objects = spots.filter((h) => h.type === 'fx');
  return {
    jokes: people.filter((h) => state.jokes?.includes(h.dialogue)).length,
    residents: people.length,
    observed: objects.filter((h) => state.observed?.includes(h.key)).length,
    objects: objects.length
  };
}

// 2회차에 물건과 퍼즐이 초기화되어도 이미 받은 배지는 남는다.
export function badgeProgress({ data, state }) {
  const regions = data.config.regionOrder;
  const logs = regions.map((region) => regionalLog({ data, state }, region));
  const sum = (key) => logs.reduce((n, log) => n + log[key], 0);
  const count = (list, test) => [list.filter(test).length, list.length];
  const counts = {
    find: count(data.puzzles.items, (it) => state.picked.includes(it.id)),
    science: count(data.puzzles.puzzles, (p) => state.puzzles[p.id]?.done && state.puzzles[p.id].firstTry),
    duel: count([...regions, 'boss'], (id) => state.duels?.[id]?.won && state.duels[id].tries === 1),
    joke: [sum('jokes'), sum('residents')],
    nature: [sum('observed'), sum('objects')],
    quest: count(regions, (id) => missionDone({ data, state }, id))
  };
  return Object.entries(counts).map(([id, [n, total]]) => {
    const [name, goal] = data.missions.badges[id];
    return { id, name, goal, n, total, earned: n === total || state.badges?.includes(id) === true };
  });
}
