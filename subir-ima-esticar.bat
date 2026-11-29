@echo off
cd /d "%~dp0"
git add "js/portal-57-ima.js" "js/portal-08-projetos-paredes.js" "js/portal-59-grupo-esticar.js" "js/portal-60-referencias-na-galeria.js" "js/portal-61-duplicar-grupo.js" "portal.html" "subir-ima-esticar.bat" "subir-referencias-galeria.bat" "subir-duplicar-grupo.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "Ima ao esticar + duplicar grupo pela janela + referencias na janela Imagens"
