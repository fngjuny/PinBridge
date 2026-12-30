@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0"
if exist "runtime\node.exe" (
  "runtime\node.exe" src\extension-agent.js
) else (
  node src\extension-agent.js
)
if errorlevel 1 pause
popd
