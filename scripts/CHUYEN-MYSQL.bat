@echo off
chcp 65001 >nul
cd /d "%~dp0.."
echo Hay dung server cu va tao schema trong truoc khi chuyen.
call npm run mysql
pause
