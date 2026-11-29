@echo off
cd /d "%~dp0"
git add "js/portal-61-duplicar-grupo.js" "portal.html" "subir-duplicar-grupo.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "Duplicar grupo pela janela: direcao, quantidade e espaco, copia o bloco inteiro"
