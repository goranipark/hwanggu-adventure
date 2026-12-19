// 디자인 가이드(02_design.md)의 색. 그림이 없을 때 색 상자를 칠하는 데 쓴다.

export const UI = {
  bg: '#1B1F3B',
  gold: '#E8C170',
  text: '#F4F1E8',
  highlight: '#FFD34E',
  correct: '#5BBF5B',
  wrong: '#E0524A',
  disabled: '#6B6F80',
  outline: '#1A1420'
};

// 장소별 [어두운 색, 중간 색, 밝은 색, 포인트 색]
export const REGION = {
  map: ['#7A5C3A', '#C9A66B', '#E9D8A6', '#D94F3D'],
  sky: ['#0B1030', '#24306B', '#7B8BE0', '#F5E6A8'],
  stream: ['#12331E', '#2F7A3E', '#8FD16A', '#5CC8D6'],
  lab: ['#2B2D42', '#5C6784', '#B8C4D6', '#F2A541'],
  farm: ['#3E6FA8', '#6FAF4E', '#7EC8E3', '#F7F3E8'],
  pond: ['#3D4744', '#6B7A74', '#9AA8A0', '#C9D2CC'],
  pondClear: ['#0E4C66', '#2E9CC4', '#8FE0F0', '#FFE08A'],
  duel: ['#2E2A33', '#5C5666', '#8E8A99', '#B7FF4A']
};

// 캐릭터별 대사 색
export const SPEECH_COLOR = {
  hwanggu: '#FFE08A',
  rani: '#FFB3C7',
  carp: '#FFA45C',
  smog: '#B7FF4A',
  cloud: '#C9C3D6',
  mud: '#C9C3D6',
  soot: '#C9C3D6',
  heat: '#C9C3D6',
  default: '#FFFFFF'
};

// 캐릭터 색 상자에 쓰는 색
export const CHARACTER = {
  hwanggu: '#D9B07A', // 탱구 털
  hwangguDark: '#C49A63',
  hwangguChest: '#F3E2C4', // 탱구 주둥이·가슴(목줄은 없다)
  rani: '#C49A6C',
  carp: '#FF8A3D',
  villain: '#C9C3D6', // 연기·오염 덩어리 (결투 무대 바탕과 구분되는 밝은 회색)
  villainEye: '#B7FF4A', // 악당은 모두 형광 연두 눈
  npc: '#E9E4D8'
};
