@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || goto missing
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" || goto missing
if not exist backend\node_modules\express\package.json goto setup
if not exist mobile\node_modules\expo\bin\cli goto setup
goto run
:setup
echo Dang cai thu vien cho API va Expo. Vui long cho...
call npm run setup
if errorlevel 1 goto end
:run
echo Hay dung Docker API truoc khi chay local.
call npm run start:local
goto end
:missing
echo Hay cai Node.js 24 LTS tu https://nodejs.org va mo lai file nay.
:end
pause
