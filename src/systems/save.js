// 진행 저장과 이어하기: 크롬북(브라우저) 안의 localStorage에 저장한다.
// 학생마다 「반 코드 + 번호」로 따로 저장한다. 실명은 저장하지 않는다.

const PREFIX = 'hwanggu:';

function keyOf(cls, number) {
  return `${PREFIX}save:${cls}:${number}`;
}

export function loadSave(cls, number) {
  try {
    const raw = localStorage.getItem(keyOf(cls, number));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeSave(state) {
  try {
    const { class: cls, number } = state.player;
    localStorage.setItem(keyOf(cls, number), JSON.stringify(state));
    localStorage.setItem(`${PREFIX}last`, JSON.stringify(state.player));
  } catch (err) {
    console.warn('저장하지 못했어요:', err);
  }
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
