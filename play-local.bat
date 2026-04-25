@echo off
setlocal
cd /d "%~dp0"
powershell -ExecutionPolicy Bypass -File "%~dp0play-local.ps1"
if errorlevel 1 (
  echo.
  echo The local server did not start. Press any key to close this window.
  pause >nul
)
