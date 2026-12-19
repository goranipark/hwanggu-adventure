// 애셋 공장의 그림 목록과 프롬프트.
// 장면·캐릭터·물건 목록은 public/data/*.json에서 읽고, 그림 설명(영어 프롬프트)만 여기에 둔다.
// 프롬프트에는 기존 게임이나 캐릭터 이름을 넣지 않는다(디자인 가이드).
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '..', '..');
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', f), 'utf8'));

// 디자인 가이드의 지역 팔레트 [어두운, 중간, 밝은, 포인트]
export const REGION_PALETTE = {
  map: ['#7A5C3A', '#C9A66B', '#E9D8A6', '#D94F3D'],
  sky: ['#0B1030', '#24306B', '#7B8BE0', '#F5E6A8'],
  stream: ['#12331E', '#2F7A3E', '#8FD16A', '#5CC8D6'],
  lab: ['#2B2D42', '#5C6784', '#B8C4D6', '#F2A541'],
  farm: ['#3E6FA8', '#6FAF4E', '#7EC8E3', '#F7F3E8'],
  pond: ['#3D4744', '#6B7A74', '#9AA8A0', '#C9D2CC'],
  pondClear: ['#0E4C66', '#2E9CC4', '#8FE0F0', '#FFE08A'],
  duel: ['#2E2A33', '#5C5666', '#8E8A99', '#B7FF4A']
};
export const OUTLINE = '#1A1420';

// 장면 배경 설명
const SCENE_DESC = {
  map: 'a top-down cozy village map seen from above at a slight angle: a small observatory on a hill at top left, a forest stream at bottom left, a small science museum in the middle, a windmill farm hill at top right, and a round village pond at bottom center, dirt paths connecting them',
  sky_1: 'a small domed observatory on a grassy hilltop at night, a big telescope poking out of the dome, starry sky',
  sky_2: 'a quiet forest clearing on a mountain path at night, pine trees and a wooden bench, starry sky',
  sky_3: 'a mountain trail fork at night with a wooden signpost, rocks and grass, starry sky and a thin moon',
  stream_1: 'the entrance of a forest stream in daytime, tall trees, ferns, clear shallow water',
  stream_2: 'stepping stones crossing a forest stream in daytime, mossy rocks, reeds',
  stream_3: 'a calm willow pool in a forest stream, a willow tree hanging over the water, lily pads',
  lab_1: 'the lobby of a small friendly village science museum, display cases, a big poster of the solar system',
  lab_2: 'a colorful balloon shop counter inside the science museum, balloons tied to the counter, a helium tank',
  lab_3: 'a table tennis club room inside the science museum, a ping-pong table, a kettle of hot water on a shelf',
  farm_1:
    'a Korean countryside napa cabbage farm on a gentle green hill in daytime: neat rows of rich dark-brown tilled soil furrows (the ground is brown earth and green grass, never white or sand) with leafy green napa cabbages planted in them, a low wooden fence, a scarecrow with a straw hat, a small wooden farm shed and a hoe leaning on it, a windmill far away on the hill, blue sky with soft clouds',
  farm_2: 'the base of a big old wooden windmill on a sunny hill, toolboxes, blue sky',
  farm_3: 'a flower field on a sunny hill with bees, colorful flowers, a windmill far away',
  pond_1: 'a village pond made murky and grey by smog, dull grey water, wilted reeds, hazy sky',
  pond_2: 'the same village pond now crystal clear and sparkling, bright blue water, green reeds, warm golden light',
  duel: 'a simple comic stage for a word battle: a dark purple-grey smoky background with a spotlight on the floor, no characters'
};

// 캐릭터 설명 (디자인 가이드의 캐릭터 표)
const CHARACTER_DESC = {
  // 주인공 탱구(안쪽 id는 예전 이름 hwanggu). 생김새는 docs/06_탱구로_바꾸기.md
  hwanggu:
    'a small slender tan dog (fur #D9B07A and #C49A63) with very large upright pointed triangle ears with pink insides (#E8A9A0), big round shiny black eyes, a small black button nose, a light cream muzzle and chest (#F3E2C4) with a scruffy little cream beard under the chin, thin long legs, tail curled slightly upward, slightly wiry fluffy fur, no collar, calm and confident face',
  rani: 'a baby water deer (fur #C49A6C and #8A6440) with big eyes and two tiny fangs, wearing a small school backpack',
  carp: 'a kind old orange-and-white koi fish grandmother (#FF8A3D and #FFFFFF) with round glasses, only her head and upper body above the water',
  smog: 'a big grey smoke blob villain with a chimney-shaped hat, bright lime-green glowing eyes (#B7FF4A), short stubby arms, wavy edges',
  cloud: 'a small grumpy dark rain cloud villain with bright lime-green eyes (#B7FF4A), a few raindrops',
  mud: 'a small muddy water droplet villain, brown mud, bright lime-green eyes (#B7FF4A)',
  soot: 'a small fluffy black soot ball villain, coughing, bright lime-green eyes (#B7FF4A)',
  heat: 'a small wobbly red heat-haze flame villain, bright lime-green eyes (#B7FF4A)',
  owl: 'a wise owl professor holding a magnifying glass, small round glasses',
  squirrel: 'a cheerful little squirrel holding an acorn',
  hiker: 'a lost hiker with a big backpack and a hiking hat, holding a crumpled paper map',
  frog: 'a mountain frog with a big smile, sitting',
  otter: 'a playful river otter standing upright',
  minnow: 'a small silver freshwater minnow fish jumping out of the water',
  mole: 'a mole science museum director wearing a white lab coat and small goggles',
  parrot: 'a colorful parrot balloon shop owner holding a string of a balloon',
  raccoon: 'a raccoon table tennis club member holding a ping-pong paddle, wearing a sweatband',
  farmer: 'a kind old cabbage farmer grandfather with a straw hat and a hoe',
  robot: 'a small round windmill maintenance robot with a wrench arm and one antenna',
  bee: 'a tiny chubby honeybee with little wings'
};

// 물건 설명
const ITEM_DESC = {
  item_lens: 'a round telescope lens',
  item_planet_box: 'a small box with tiny planet models inside',
  item_star_map: 'a rolled star chart paper with constellations',
  item_magnifier: 'a magnifying glass',
  item_food_web: 'a small card with a food web diagram of animals and arrows',
  item_water_bottle: 'a glass bottle of clear water',
  item_pump: 'a small hand air pump',
  item_balloon: 'a single helium balloon on a string',
  item_pingpong: 'a dented white ping-pong ball',
  item_record: 'a small notebook of climate records',
  item_pinwheel: 'a pinwheel part',
  item_seeds: 'a paper envelope of flower seeds'
};

// 캐릭터 상태: 주민은 기본·눈 감음·입 벌림, 악당은 휘청임까지, 황구는 걷기 2장 더
const VILLAINS = ['smog', 'cloud', 'mud', 'soot', 'heat'];
const STATE_TEXT = {
  idle: 'standing in a relaxed default pose, eyes open, mouth closed',
  blink: 'exactly the same pose as the default, but with both eyes closed',
  talk: 'exactly the same pose as the default, but with the mouth open as if talking',
  hit: 'staggering backwards, dizzy, squinting, as if just hit by a clever argument',
  walk_1: 'walking to the right, left front leg forward',
  walk_2: 'walking to the right, right front leg forward',
  walk_3: 'walking to the right, mid-stride passing pose: legs gathered under the body, body slightly raised',
  walk_4: 'walking to the right, mid-stride passing pose: legs gathered under the body, body slightly raised, tail up'
};
// 탱구 전용: 결투에서 틀렸을 때(기준 그림의 「당황」 표정)
const HWANGGU_HIT =
  'flustered after losing an argument: both big ears flattened out sideways, small worried eyes, brows slanted up in the middle, wavy mouth, a single sweat drop near the head, still standing on all four legs';

// 생김새 참고 그림: 캐릭터 시트를 만들 때 그림체 참고 그림과 함께 붙인다.
// docs/는 비공개 저장소라 이 저장소에 복사하지 않고 그 자리에서 읽는다. 파일이 없는 PC에서는 붙이지 않는다.
const LOOK_REF = { hwanggu: path.join('docs', 'tanggu', 'tanggu_ref.png') };

export function lookRefOf(id) {
  const rel = LOOK_REF[id];
  if (!rel) return null;
  const file = path.join(ROOT, rel);
  return fs.existsSync(file) ? file : null;
}

function statesOf(id) {
  if (id === 'hwanggu') return ['idle', 'blink', 'talk', 'hit', 'walk_1', 'walk_2', 'walk_3', 'walk_4'];
  if (VILLAINS.includes(id)) return ['idle', 'blink', 'talk', 'hit'];
  return ['idle', 'blink', 'talk'];
}

const STYLE_TAIL =
  '16-bit pixel art, early 1990s point-and-click adventure game style, warm and friendly cartoon mood, clean pixel clusters, no anti-aliasing, no text, no letters, no watermark';

export function bgPrompt(sceneId, palette, withStyleRef) {
  return [
    withStyleRef
      ? 'The attached image is the style reference. Draw a NEW scene in exactly the same pixel art style, line weight and level of detail. Do not copy its layout.'
      : '',
    `${STYLE_TAIL}, side view background, wide scene, no characters.`,
    `Scene: ${SCENE_DESC[sceneId]}.`,
    `Limited palette built around these colors: ${palette.join(', ')}.`,
    sceneId === 'map' ? '' : 'Leave the lower third as open walkable ground with nothing tall blocking it.'
  ]
    .filter(Boolean)
    .join('\n');
}

// 참고 그림은 그림체(style) → 생김새(look) 순서로 붙인다.
export function sheetPrompt(id, withStyleRef, withLookRef = false) {
  const refText =
    withStyleRef && withLookRef
      ? 'The first attached image is the style reference. Use exactly the same pixel art style. The second attached image shows the character: use it only for the character\'s shape, proportions and colors, and keep the pixel art style of the style reference.'
      : withStyleRef
        ? 'The attached image is the style reference. Use exactly the same pixel art style.'
        : withLookRef
          ? 'The attached image shows the character: use it only for the character\'s shape, proportions and colors, and redraw it as 16-bit pixel art.'
          : '';
  return [
    refText,
    `16-bit pixel art character reference sheet, early 1990s adventure game style. Character: ${CHARACTER_DESC[id]}.`,
    'Show front, side and back views, plus three expressions: happy, surprised, thinking.',
    `1-pixel dark outline ${OUTLINE}, flat solid magenta #FF00FF background, no text, no labels.`
  ]
    .filter(Boolean)
    .join('\n');
}

export function statePrompt(id, state) {
  return [
    'The attached image is the character reference sheet. Draw the SAME character with the same colors, proportions and pixel art style.',
    `Character: ${CHARACTER_DESC[id]}.`,
    `Single full-body sprite, side view facing right, ${id === 'hwanggu' && state === 'hit' ? HWANGGU_HIT : STATE_TEXT[state]}.`,
    `1-pixel dark outline ${OUTLINE}. Background: perfectly flat solid magenta #FF00FF filling the whole image, no shadow. Do not use magenta in the character. No text.`
  ].join('\n');
}

export function itemPrompt(id, withStyleRef) {
  return [
    withStyleRef ? 'The attached image is the style reference. Use exactly the same pixel art style.' : '',
    `16-bit pixel art game inventory icon of ${ITEM_DESC[id]}, centered, filling most of a square frame, bold simple shapes readable at 16 pixels.`,
    `1-pixel dark outline ${OUTLINE}. Background: perfectly flat solid magenta #FF00FF, no shadow. No text.`
  ]
    .filter(Boolean)
    .join('\n');
}

// 하단 UI: 나무 계기판과 그림 버튼(장난감 같은 고전 어린이 어드벤처 느낌)
export const UI_PALETTE = ['#3B2416', '#5A3A22', '#8A5A32', '#B9814A', '#E0B070', '#E8C170', '#FFD34E', '#F4F1E8', '#C9B48A', '#7A8A4A', '#D23C3C', '#1A1420'];

const UI_DESC = {
  ui_panel:
    'a long horizontal wooden control board made of warm brown planks with visible wood grain, rounded golden brass nails at the corners and along the top edge, a thin gold trim line along the top, chunky and toy-like like a cozy treehouse dashboard. The board fills the ENTIRE image edge to edge with no background, no objects, no buttons, no holes, just the plain board',
  ui_sniff:
    'a cute cartoon dog nose icon seen from the front: a BIG rounded upside-down triangle nose in medium chocolate brown (not black) that fills about 80 percent of a round light-tan wooden coin with a thin golden rim, two large clearly separated dark nostrils, a big white shine spot on top, a few short sniff motion lines above it. Very bold simple shapes readable at 32 pixels',
  ui_notebook:
    'a small closed hardcover notebook with a warm red cover, a cream page edge, a yellow ribbon bookmark hanging out and a gold star sticker on the cover, slightly tilted, friendly and readable at 36 pixels',
  ui_slot:
    'an empty square pocket sewn from beige burlap cloth with brown dashed stitches around the edge and slightly darker inside, seen straight on, nothing inside it'
};

export function uiPrompt(id, withStyleRef) {
  const panel = id === 'ui_panel';
  return [
    withStyleRef ? 'The attached image is the style reference. Use exactly the same pixel art style.' : '',
    `${STYLE_TAIL}, game user interface piece.`,
    `Object: ${UI_DESC[id]}.`,
    `Limited palette built around these colors: ${UI_PALETTE.join(', ')}.`,
    panel ? '' : `1-pixel dark outline ${OUTLINE}. Background: perfectly flat solid magenta #FF00FF, no shadow. Do not use magenta in the object. No text.`
  ]
    .filter(Boolean)
    .join('\n');
}

// 게임 데이터에서 만들 그림 목록을 뽑는다.
export function buildPlan() {
  const scenes = readJson('scenes.json').scenes;
  const items = readJson('puzzles.json').items;
  const names = readJson('config.json').characters;

  const backgrounds = scenes.map((s) => ({
    kind: 'bg',
    id: s.id,
    file: `bg/${s.bg}`,
    region: s.region,
    palette: REGION_PALETTE[s.region] ?? REGION_PALETTE.map,
    size: [320, 136],
    aspect: '21:9',
    label: s.name || s.id
  }));

  // 캐릭터 키: 장면의 주민 사각형 높이(황구 40, 라니 32)
  const height = { hwanggu: 40, rani: 32 };
  const region = { hwanggu: 'map', rani: 'map' };
  for (const s of scenes) {
    for (const h of s.hotspots || []) {
      if (h.type !== 'npc') continue;
      const id = h.sprite.replace(/^ch_/, '');
      height[id] = Math.max(height[id] ?? 0, h.rect[3]);
      region[id] ??= s.region;
    }
  }
  const characters = Object.keys(CHARACTER_DESC).map((id) => ({
    kind: 'ch',
    id,
    label: names[id] ?? id,
    height: height[id] ?? 32,
    region: VILLAINS.includes(id) ? 'duel' : region[id] ?? 'map',
    states: statesOf(id)
  }));

  const itemList = items.map((it) => ({
    kind: 'item',
    id: it.id,
    file: `item/${it.id}.png`,
    label: it.name,
    region: it.region,
    size: [16, 16]
  }));

  const ui = [
    { kind: 'ui', id: 'ui_panel', file: 'ui/ui_panel.png', label: '하단 계기판', size: [320, 44], opaque: true, top: true, aspect: '21:9' },
    { kind: 'ui', id: 'ui_sniff', file: 'ui/ui_sniff.png', label: '킁킁 버튼', size: [36, 36], aspect: '1:1' },
    { kind: 'ui', id: 'ui_notebook', file: 'ui/ui_notebook.png', label: '수첩 버튼', size: [44, 36], aspect: '4:3' },
    { kind: 'ui', id: 'ui_slot', file: 'ui/ui_slot.png', label: '물건 칸', size: [28, 28], aspect: '1:1' }
  ];

  return { backgrounds, characters, items: itemList, ui };
}
