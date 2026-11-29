@echo off
cd /d "%~dp0"
git add "js/portal-59-grupo-esticar.js" "portal.html" "subir-grupo-esticar.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "Setas no grupo: estica o conjunto inteiro respeitando min/max de cada peca"
