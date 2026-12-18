// Vite 설정: GitHub Pages 하위 주소(/hwanggu-adventure/)에서도 돌도록 상대 경로로 빌드한다.
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { port: 5173 }
});
