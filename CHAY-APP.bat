@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || goto missing
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" || goto missing
where docker >nul 2>&1 || goto docker_missing
set "FITNESS_OPEN_QR=1"
call npm.cmd start
if errorlevel 1 goto end
exit /b 0
:missing
echo Hay cai Node.js 24 LTS tu https://nodejs.org va mo lai file nay.
goto end
:docker_missing
echo Hay cai va khoi dong Docker Desktop, sau do mo lai file nay.
echo https://docs.docker.com/desktop/setup/install/windows-install/
:end
pause
