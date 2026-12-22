// 시작점: 글꼴과 데이터를 불러온 뒤 화면을 맞추고 게임을 시작한다.
import './styles.css';
import './missions.css';
import { loadFonts } from './engine/fonts.js';
import { loadAll } from './engine/data.js';
import { Screen } from './engine/screen.js';
import { Game } from './game.js';

async function start() {
  const [data] = await Promise.all([loadAll(), loadFonts()]);
  document.title = data.config.title;
  const screen = new Screen(
    document.getElementById('stage'),
    document.getElementById('scene'),
    document.getElementById('overlay')
  );
  const game = new Game(data, screen);
  game.start();
  // 개발 중 확인용(배포판에는 없다)
  if (import.meta.env.DEV) window.__game = game;
}

start().catch((err) => {
  // 데이터 파일 이름이나 JSON 문법이 틀렸을 때 교사가 원인을 볼 수 있게 화면에 적는다.
  console.error(err);
  const box = document.createElement('pre');
  box.className = 'fatal';
  box.textContent = String(err?.message ?? err);
  document.body.append(box);
});
