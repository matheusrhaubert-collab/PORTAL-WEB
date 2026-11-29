@echo off
cd /d "%~dp0"
git add "js/portal-57-ima.js" "js/portal-08-projetos-paredes.js" "portal.html" "subir-ima.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "Ima: modulo solto no chao encosta e alinha com os vizinhos + botao liga/desliga"
