@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
title SUAT One
if not exist "runtime\node.exe" (
  echo Please extract the entire ZIP before running SUAT One.
  pause
  exit /b 1
)
if not exist "server\main.cjs" (
  echo Missing program files. Please extract the entire ZIP.
  pause
  exit /b 1
)
"runtime\node.exe" --use-system-ca "server\main.cjs" --open
if errorlevel 1 pause
endlocal
