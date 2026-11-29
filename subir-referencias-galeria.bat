@echo off
cd /d "%~dp0"
git add "js/portal-60-referencias-na-galeria.js" "portal.html" "subir-referencias-galeria.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "Referencias do projeto saem da lateral e vao pra janela Imagens"
