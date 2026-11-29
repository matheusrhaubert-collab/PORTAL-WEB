@echo off
cd /d "%~dp0"
git add "js/portal-57-ima.js" "js/portal-08-projetos-paredes.js" "js/portal-59-grupo-esticar.js" "js/portal-62-eixos-visuais.js" "js/portal-61-duplicar-grupo.js" "js/portal-58-colar-grupo.js" "portal.html" "subir-esticar-colisao.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "Esticar peca conectada pro lado certo + colisao ao esticar e ao deslizar peca conectada"
