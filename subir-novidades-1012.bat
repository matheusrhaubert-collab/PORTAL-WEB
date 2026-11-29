@echo off
cd /d "%~dp0"
git add "js/changelog.js" "js/helper-perguntas-extra.js" "subir-novidades-1012.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "Versao 1.012 + Tutorial lote 6 (ima, colar grupo, esticar grupo, decoracao 3D)"
