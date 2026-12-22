// Vite 설정: GitHub Pages 하위 주소(/hwanggu-adventure/)에서도 돌도록 상대 경로로 빌드한다.
// 페이지는 두 개다: 게임(index.html)과 선생님 설정(teacher.html)
import { defineConfig } from 'vite';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';

// public/assets/sound/에 실제 있는 mp3 목록만 넘겨 없는 파일에 404 요청이 나지 않게 한다.
function listSoundFiles() {
  try {
    return readdirSync(resolve(import.meta.dirname, 'public/assets/sound')).filter((f) => f.endsWith('.mp3'));
  } catch {
    return [];
  }
}

export default defineConfig({
  base: './',
  define: {
    __SOUND_FILES__: JSON.stringify(listSoundFiles())
  },
  server: { port: 5173 },
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        teacher: resolve(import.meta.dirname, 'teacher.html')
      }
    }
  }
});
