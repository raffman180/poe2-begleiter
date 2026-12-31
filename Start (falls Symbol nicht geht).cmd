@echo off
cd /d "%~dp0"
if not exist "node_modules\electron\install.js" (
  echo Der Ordner node_modules fehlt. Bitte einmal "npm install" in diesem Ordner ausfuehren.
  pause
  exit /b 1
)
if not exist "node_modules\electron\dist\electron.exe" (
  echo Electron wird einmal geladen, das dauert kurz.
  node "node_modules\electron\install.js"
)
if not exist "node_modules\electron\dist\electron.exe" (
  echo Electron liess sich nicht laden. Bitte in diesem Ordner "npm start" ausfuehren.
  pause
  exit /b 1
)
start "" "node_modules\electron\dist\electron.exe" .
