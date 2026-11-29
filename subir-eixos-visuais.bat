@echo off
cd /d "%~dp0"
git add "js/portal-62-eixos-visuais.js" "portal.html" "subir-eixos-visuais.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "Eixos X/Y/Z desenhados na peca selecionada + linha do eixo travado"
