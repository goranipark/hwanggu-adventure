// Vite 설정: GitHub Pages 하위 주소(/hwanggu-adventure/)에서도 돌도록 상대 경로로 빌드한다.
// 페이지는 두 개다: 게임(index.html)과 선생님 설정(teacher.html)
import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  base: './',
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
