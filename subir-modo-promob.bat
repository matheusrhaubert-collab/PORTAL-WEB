@echo off
cd /d "%~dp0"
git add "js/portal-64-modo-promob.js" "portal.html" "subir-modo-promob.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "Modo PROMOB opcional na tela de Atalhos"
