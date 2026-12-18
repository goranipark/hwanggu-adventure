// 물건 숨기기: 새 게임을 시작할 때 지역마다 물건 3개를 그 지역 장면들의 itemSlots 중
// 서로 다른 자리에 무작위로 숨긴다. 결과: { 장면 id: [{ item, slot }] }

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function placeItems(data) {
  const result = {};
  for (const region of data.config.regionOrder) {
    const items = shuffle(data.puzzles.items.filter((it) => it.region === region));
    // 가능한 자리를 모두 모아, 장면이 고르게 섞이도록 장면 순서대로 돌아가며 고른다.
    const scenes = shuffle(data.scenes.scenes.filter((s) => s.region === region && s.itemSlots?.length));
    if (!scenes.length) continue;
    const slotsByScene = scenes.map((s) => shuffle(s.itemSlots.map((_, i) => i)));
    items.forEach((it, n) => {
      const k = n % scenes.length;
      const slot = slotsByScene[k].pop();
      if (slot === undefined) return;
      (result[scenes[k].id] ??= []).push({ item: it.id, slot });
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
