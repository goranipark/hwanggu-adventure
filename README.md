# 탱구의 모험

초등학교 4학년 과학 내용(달·별, 생태, 기체·온도, 기후)을 퍼즐과 말싸움 결투로 푸는 웹 픽셀 어드벤처 게임입니다. 별도 서버 없이 교실 크롬북 브라우저에서 바로 실행됩니다.

## 구성

- **게임 페이지**: `index.html`
- **선생님 설정 페이지**: `teacher.html` — 학교·학년·반 코드, 제목, 주인공/마을/지역/구슬/캐릭터 이름, 별명 낱말, 기본 옵션을 바꿔 학생용 링크(`?s=...`)나 `config.json` 파일을 만들 수 있습니다.
- **게임 데이터**: `public/data/` (`config.json`, `scenes.json`, `puzzles.json`, `rebuttals.json`, `dialogue.json`, `credits.json`)
  - 코드는 엔진이고, 모든 장면·대사·퍼즐·결투 문장은 JSON에 들어 있습니다.
- **저장 방식**: 실명 없이 반 코드와 번호로 이 브라우저의 `localStorage`에서 기록을 찾습니다. 별명은 기록에 함께 저장합니다. 같은 기기·브라우저·계정에서 같은 링크로 이어서 해 주세요.
- **예전 링크**: 학교 줄임말과 학년, 반을 구분해 저장합니다(예: `hanbit-4-1`). 예전 반 코드가 두 가지로 읽히면 학생이 별명을 확인한 뒤 이어할 수 있습니다. 이전 기록은 그대로 남습니다.
- **기본값**: 링크 없이 열면 「맑은샘 마을」과 4학년 1~10반(`class41`~`class410`)이 나옵니다. 학교에 맞게 쓰려면 설정 페이지에서 만든 링크로 들어옵니다.

## 로컬 실행

Node.js가 설치되어 있다면:

```bash
npm install
npm run dev      # 개발 서버 (http://localhost:5173)
npm run check    # 데이터와 그림·소리 검사
npm test         # 자동 테스트
npm run build    # dist/ 빌드
npm run preview  # 빌드 결과 확인
```

윈도우 PC에 Node.js가 없다면 `setup.bat`을 더블클릭하면 설치부터 개발 서버 실행까지 자동으로 진행합니다.

## 배포

`main` 브랜치에 푸시하면 GitHub Actions(`.github/workflows/deploy.yml`)가 정합성 검사와 자동 테스트를 통과한 뒤 `dist/`를 빌드해 GitHub Pages에 자동으로 배포합니다. `vite.config.js`의 `base: './'` 설정 덕분에 하위 주소에서도 그대로 동작합니다.

## 오류 신고

- 게임을 소개한 교사 커뮤니티 글의 댓글이나 [GitHub Issues](https://github.com/goranipark/hwanggu-adventure/issues)에 남겨 주세요.
- 어느 지역의 어떤 퍼즐·대사인지와 화면 사진을 함께 적어 주시면 찾기 쉽습니다. 학교 이름이나 학생 정보는 적지 말아 주세요.

## 라이선스

- **코드**: MIT ([LICENSE](LICENSE))
- **그림과 글**: CC BY-NC-SA 4.0 ([LICENSE-CONTENT.md](LICENSE-CONTENT.md))
- 출처 상세는 게임 내 「만든 사람」 화면(`public/data/credits.json`)에서 확인할 수 있습니다.
