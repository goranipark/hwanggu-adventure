// 진행 저장과 이어하기: 크롬북(브라우저) 안의 localStorage에 저장한다.
// 학생마다 「반 코드 + 번호」로 따로 저장한다. 실명은 저장하지 않는다.

const PREFIX = 'hwanggu:';

function keyOf(cls, number) {
  return `${PREFIX}save:${cls}:${number}`;
}

// 새 반 코드로 처음 들어왔을 때만 예전 기록도 찾는다. 원본은 그대로 둔다.
export function readSave(cls, number) {
  try {
    let raw = localStorage.getItem(keyOf(cls, number));
    let source = cls;
    if (raw === null && /^[a-z0-9]{2,8}-[1-6]-(?:[1-9]|1[0-5])$/.test(cls)) {
      source = cls.replaceAll('-', '');
      raw = localStorage.getItem(keyOf(source, number));
    }
    if (raw === null) return { save: null };
    const save = JSON.parse(raw);
    if (save?.player?.class !== source || save.player.number !== number) return { failed: true };
    if (!Array.isArray(save.inventory) || !Array.isArray(save.orbs) || !Array.isArray(save.picked) ||
        !Array.isArray(save.rebuttals) || !save.itemSlots || !save.puzzles) return { failed: true };
    if (source !== cls) {
      save.player.class = cls;
      for (const record of [...(save.rounds ?? []), save.result]) {
        if (record) record.class = cls;
      }
    }
    // 예: test411은 test 4학년 11반과 test4 1학년 1반 양쪽 모두 가능하다.
    const ambiguous = source !== cls && /^[a-z0-9]{2,7}[1-6]1[1-5]$/.test(source);
    return { save, ambiguous };
  } catch {
    return { failed: true };
  }
}

export function writeSave(state) {
  try {
    const { class: cls, number } = state.player;
    localStorage.setItem(keyOf(cls, number), JSON.stringify(state));
  } catch {
    return 'failed';
  }
  try {
    localStorage.setItem(`${PREFIX}last`, JSON.stringify(state.player));
  } catch {
    return 'savedWithoutLast';
  }
  return 'saved';
}

// 마지막으로 한 학생의 반·번호·별명 (시작 화면에 미리 채워 둠)
export function lastPlayer() {
  try {
    return JSON.parse(localStorage.getItem(`${PREFIX}last`) || 'null');
  } catch {
    return null;
  }
}

// 읽어주기·효과음 같은 설정
export function loadSettings(defaults) {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(`${PREFIX}settings`) || '{}') };
  } catch {
    return { ...defaults };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(`${PREFIX}settings`, JSON.stringify(settings));
  } catch {
    // 저장이 막혀 있어도 게임은 계속한다.
  }
}

// 새 게임 상태 (03_data.md의 진행 저장 구조)
export function newState(player, data, itemSlots) {
  return {
    player,
    scene: data.scenes.start || 'map',
    inventory: [],
    picked: [],
    orbs: [],
    rebuttals: [],
    puzzles: {},
    duels: {},
    itemSlots,
    openingSeen: false,
    startedAt: new Date().toISOString(),
    playSeconds: 0
  };
}
