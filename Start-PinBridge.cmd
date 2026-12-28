@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js 22+ from https://nodejs.org/ first. & pause & exit /b 1)
set "PORT=4177"
if "%~1"=="" (node src/server.js --open) else (node src/server.js --open --job "%~1")
pause
