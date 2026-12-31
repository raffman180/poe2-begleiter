@echo off
cd /d "%~dp0"
if not exist "node_modules\electron\dist\electron.exe" (
  echo Der Ordner node_modules fehlt. Bitte einmal "npm install" in diesem Ordner ausfuehren.
  pause
  exit /b 1
)
start "" "node_modules\electron\dist\electron.exe" .
