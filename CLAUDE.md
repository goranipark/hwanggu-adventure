# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 프로젝트

「탱구의 모험」: 초등 4학년 과학(달·별, 생태, 기체·온도, 기후) 내용을 퍼즐과 말싸움 결투로 푸는 픽셀 어드벤처. 교실 크롬북 브라우저에서 돈다. 프레임워크 없이 순수 JS(ES 모듈) + Vite. 코드 주석, 커밋 메시지, 화면 문구는 모두 한국어로 쓰고, 어려운 낱말 대신 쉬운 우리말을 쓴다.

## 명령

```powershell
npm run dev          # 개발 서버 http://localhost:5173
npm run build        # dist/ 로 빌드
npm run preview      # 빌드 결과 확인
npm run assets       # 애셋 공장 http://127.0.0.1:5199 (선생님 PC 전용, 아래 참고)
```

- 테스트·린트는 없다. 확인은 개발 서버에서 직접 해 본다.
- 개발 서버에서만: `?orbs=sky,stream` 처럼 구슬을 미리 얻은 상태로 시작하고, `window.__game`으로 게임 객체를 볼 수 있다.
- `main`에 푸시하면 GitHub Actions(`.github/workflows/deploy.yml`)가 빌드해서 GitHub Pages에 올린다. `vite.config.js`의 `base: './'`는 하위 주소 배포 때문이니 바꾸지 않는다.
- 페이지는 두 개다: 게임(`index.html`)과 선생님 설정(`teacher.html`, `src/teacher/`). 설정 페이지는 이름·반·옵션을 `?s=…` 학생용 링크로 만들고, 게임은 `src/engine/settings.js`로 그 값을 config.json 위에 덮어쓴다. 바꿀 수 있는 칸을 늘리면 `applySettings`와 설정 페이지를 함께 고친다.
- `setup.bat`은 Node가 없는 PC에서 설치부터 개발 서버 실행까지 해 주는 교사용 파일이다.

## 구조의 큰 그림

**데이터가 내용을 정하고, 코드는 엔진이다.** 장면, 대사, 퍼즐, 결투 문장은 모두 `public/data/*.json`에 있다. 교사가 JSON만 고쳐서 올려도 바뀌도록 `src/engine/data.js`가 캐시 없이 6개 파일(config, scenes, puzzles, rebuttals, dialogue, credits)을 불러온다. 새 내용은 먼저 JSON으로 풀 수 있는지 본다.

- **이름 자리 표시**: JSON 안의 모든 문자열은 불러올 때 `{village}`, `{pond:이/가}` 같은 자리 표시가 `config.names`로 바뀐다(`src/engine/names.js`). 조사는 「받침 있을 때/없을 때」 순서이고 받침을 보고 자동으로 고른다. 장소 이름을 문장에 직접 쓰지 말고 자리 표시를 쓴다.
- **화면**: 논리 해상도 320×180을 정수배로 키운다(`src/engine/screen.js`). 위 136px는 캔버스 장면(`src/engine/scene.js`가 배경 → 뒤 클릭 반응 → 주민·악당 → 탱구·라니 → 앞 장식 순으로 그림), 그 위 HTML 층(`#overlay`)에 핫스팟·말풍선·하단 계기판·퍼즐 창이 올라간다. HTML 요소는 `place(el, [x, y, w, h])`로 논리 좌표에 놓고 CSS 변수 `--s`(배율)로 따라간다.
- **흐름**: `src/main.js` → `Game`(`src/game.js`)이 시작 화면, 장면 이동(걸어 나가기 → 밀어 넣기), 핫스팟 클릭, 저장을 묶는다. 핫스팟 종류는 `exit`(장면 이동, `unlock`은 필요한 구슬), `npc`(대화·결투), `fx`(클릭 반응). 시스템은 `src/systems/`(대화, 결투, 최종장, 물건, 저장, 소리, 읽어주기), 퍼즐은 `src/puzzles/`, 화면 부품은 `src/ui/`에 있다.
- **진행 규칙**: 네 지역은 처음부터 모두 열려 있고, 연못 입구만 `"unlock": "all"`(구슬 4개)로 잠겨 있다. `config.regionOrder`(sky → stream → lab → farm)는 권장 순서와 구슬·수첩 표시 순서다. 지역마다 물건 3개를 새 게임 때 그 물건이 필요한 주민과 다른, 될 수 있는 한 먼 장면의 `itemSlots`에 숨기고(`inventory.js`), 물건으로 퍼즐 3개를 풀면 부하가 나타난다. 부하와의 결투에서 이기면 구슬을 얻는다. 결투 보기는 대화로 배운 「받아칠 말」(`rebuttals.json`)에서 만든다(`duel.js`의 `buildChoices`).
- **퍼즐**: 퍼즐마다 `versions`가 여러 개라서 틀리면 다른 버전으로 바뀐다. 조작 방식은 `src/puzzles/types.js`의 `order / sort / select / match / find / choose`이고, 모두 `{ el, needsCheck, evaluate, markWrong }` 모양을 돌려준다.
- **저장**: `localStorage`에 `hwanggu:save:{반 코드}:{번호}`로 학생마다 따로 저장한다. 실명은 받지도 저장하지도 않는다(반 코드 + 번호 + 뽑은 별명). 저장 모양은 `save.js`의 `newState`이므로, 바꾸면 예전 저장과 호환되는지 챙긴다(`game.js`의 `??=` 보정 참고).

## 그림과 소리

- **그림이 없어도 게임은 돈다.** `getImage`는 파일이 없으면 `null`을 돌려주고 그 자리에는 `palette.js` 색 상자를 그린다. 하단 UI는 `assets/ui` 그림이 하나라도 없으면 예전 남색·금색 UI로 돌아간다.
- 파일 이름은 코드가 규칙대로 만들어 찾는다(`scene.js`의 `allImagePaths`): `assets/bg/{scene.bg}`, `assets/ch/{sprite}_{idle|blink|talk|hit}.png`(`hit`은 탱구와 악당만), `ch_hwanggu_walk_1~4`, `assets/fx/fx_{지역}_{두 자리 번호}_{핫스팟 id}.png`(장면 `sky_1` → `sky_01`), `assets/item/{물건 id}.png`. 핫스팟이나 장면을 추가하면 이 이름에 맞는 그림이 있어야 한다.
- 주인공의 안쪽 id는 예전 이름 그대로 `hwanggu`다. 그림 파일(`ch_hwanggu_*`), 저장 키(`hwanggu:save:…`), `catalog.mjs`가 이 id를 쓰니 바꾸지 않는다. 화면에 보이는 이름은 `config.json`의 `names.hero`(대사 속 `{hero:아/야}`)와 `characters.hwanggu`에서 바꾼다.
- 소리는 파일 없이 Web Audio로 칩튠을 만든다(`sound.js`). `assets/sound/sfx_{이름}.mp3`나 `bgm_{장소}.mp3`가 있으면 그 파일이 대신 나온다.
- 색은 지역마다 4색 팔레트(`palette.js`의 `REGION`, 애셋 공장 `catalog.mjs`에도 같은 값)를 쓴다. 바꿀 때는 두 곳을 같이 고친다.

## 애셋 공장 (`tools/asset-factory/`)

교사 PC에서만 도는 그림 생성 도구다. Gemini 이미지 API로 그림을 만들고, 고른 그림을 `public/assets/`에 저장한다. 게임 코드는 이 서버도 AI API도 부르지 않는다.

- 키는 `tools/.env`의 `GEMINI_API_KEY`에서 읽는다(git에 올리지 않음). 결과물은 `tools/asset-factory/output/`에 쌓인다(무시됨).
- `ASSET_DRY=1`이면 API를 부르지 않고 가짜 그림으로 흐름만 확인한다. 비용이 드니 시험할 때는 이것을 쓴다. 한 번 켤 때 만드는 장수 상한은 `ASSET_MAX_IMAGES`(기본 200)다.
- 그림 목록은 `public/data/*.json`에서 읽고, 영어 프롬프트만 `catalog.mjs`에 둔다. 프롬프트에는 기존 게임이나 캐릭터 이름을 넣지 않는다.

## 설계 문서

설계 문서(`docs/`: 디자인 가이드 `02_design.md`, 데이터 구조 `03_data.md` 등)는 비공개 저장소 `hwanggu_docs`에 따로 있고, 이 저장소에서는 `.gitignore`로 뺀다. 새 PC에서는 이 폴더 안에 `git clone https://github.com/goranipark/hwanggu_docs.git docs`로 받는다. 코드 주석이 이 문서를 가리키는 곳이 있다. 문서가 있으면 아래 줄로 함께 읽힌다.

@docs/CLAUDE.md
