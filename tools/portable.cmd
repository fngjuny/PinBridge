@echo off
setlocal
cd /d "%~dp0"
set "PORT=0"
set "NODE_OPTIONS="
set "NODE_PATH="
if not exist "runtime\node.exe" (
 echo Please extract the entire PinBridge ZIP before starting.
 pause
 exit /b 1
)
echo PinBridge - Keep this window open. Close it to stop the local workbench.
if "%~1"=="" (
 "runtime\node.exe" src\server.js --rules --open
) else (
 "runtime\node.exe" src\server.js --rules --open --job "%~1"
)
if errorlevel 1 pause
