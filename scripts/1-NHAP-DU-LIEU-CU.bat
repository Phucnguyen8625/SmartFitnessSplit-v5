@echo off
chcp 65001 >nul
cd /d "%~dp0.."
echo Dung server cu bang Ctrl+C truoc khi nhap.
node scripts\upgrade.js
pause
