@echo off
chcp 65001 >nul
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js가 없어서 설치합니다...
  winget install -e --id OpenJS.NodeJS.LTS
  echo 설치가 끝나면 이 창을 닫고 setup.bat을 다시 실행하세요.
  pause
  exit /b
)
call npm install
call npm run dev -- --host --open
