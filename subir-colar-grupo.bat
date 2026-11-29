@echo off
cd /d "%~dp0"
git add "js/portal-58-colar-grupo.js" "portal.html" "subir-colar-grupo.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "Copiar e colar grupo inteiro (Ctrl+C / Ctrl+V)"
