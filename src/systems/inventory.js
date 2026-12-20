// 물건 숨기기: 새 게임을 시작할 때 지역마다 물건 3개를 그 지역 장면들의 itemSlots에 숨긴다.
// 물건은 그 물건이 필요한 주민이 있는 장면이 아니라, 될 수 있는 한 먼 장면에 둔다.
// (예: 1번 장면 주민의 물건은 3번 장면에) 그래서 지역을 한 바퀴 돌아야 퍼즐을 풀 수 있다.
// 결과: { 장면 id: [{ item, slot }] }

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 장면 id 끝의 번호(sky_1 → 1). 번호 차이를 장면 사이의 거리로 쓴다.
function sceneNo(id) {
  return Number(String(id).match(/(\d+)$/)?.[1] ?? 0);
}

// 0..n-1의 모든 순서(장면이 몇 개 안 되어서 다 따져 볼 수 있다)
function permutations(n) {
  if (n <= 1) return [[...Array(n).keys()]];
  const out = [];
  for (const rest of permutations(n - 1)) {
    for (let i = 0; i <= rest.length; i++) out.push([...rest.slice(0, i), n - 1, ...rest.slice(i)]);
  }
  return out;
}

// 물건 id → 그 물건이 필요한 주민이 있는 장면 id
function needSceneOf(data) {
  const byDialogue = new Map((data.dialogue?.npcs || []).map((n) => [n.id, n.needItem]));
  const result = new Map();
  for (const sc of data.scenes.scenes) {
    for (const h of sc.hotspots || []) {
      const item = h.type === 'npc' && h.dialogue ? byDialogue.get(h.dialogue) : null;
      if (item) result.set(item, sc.id);
    }
  }
  return result;
}

export function placeItems(data) {
  const result = {};
  const needScene = needSceneOf(data);
  for (const region of data.config.regionOrder) {
    const items = shuffle(data.puzzles.items.filter((it) => it.region === region));
    const scenes = data.scenes.scenes.filter((s) => s.region === region && s.itemSlots?.length);
    if (!scenes.length) continue;
    const slotsByScene = new Map(scenes.map((s) => [s.id, shuffle(s.itemSlots.map((_, i) => i))]));

    // 물건을 장면에 짝짓는다: 주민과 같은 장면은 피하고, 거리 합이 가장 큰 짝짓기 중에서 무작위로 고른다.
    let targets;
    if (items.length <= scenes.length && scenes.length <= 6) {
      const dist = (it, sc) => {
        const need = needScene.get(it.id);
        if (!need) return 1;
        if (need === sc.id) return -100;
        return Math.abs(sceneNo(need) - sceneNo(sc.id));
      };
      let best = -Infinity;
      let bestSets = [];
      for (const perm of permutations(scenes.length)) {
        const score = items.reduce((sum, it, i) => sum + dist(it, scenes[perm[i]]), 0);
        if (score > best) {
          best = score;
          bestSets = [perm];
        } else if (score === best) bestSets.push(perm);
      }
      const perm = bestSets[Math.floor(Math.random() * bestSets.length)];
      targets = items.map((_, i) => scenes[perm[i]]);
    } else {
      // 장면보다 물건이 많으면 예전처럼 장면을 돌아가며 고른다.
      const order = shuffle(scenes);
      targets = items.map((_, n) => order[n % order.length]);
    }

    items.forEach((it, n) => {
      const sc = targets[n];
      const slot = slotsByScene.get(sc.id).pop();
      if (slot === undefined) return;
      (result[sc.id] ??= []).push({ item: it.id, slot });
    });
  }
  return result;
}

// 지금 장면에 놓여 있는(아직 줍지 않은) 물건과 그 자리
export function itemsInScene(state, scene) {
  return (state.itemSlots[scene.id] || [])
    .filter((p) => !state.picked.includes(p.item))
    .map((p) => ({ item: p.item, rect: scene.itemSlots[p.slot] }))
    .filter((p) => p.rect);
}
