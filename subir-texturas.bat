@echo off
cd /d "%~dp0"
git add "js/portal-65-texturas.js" "js/portal-28-piso.js" "js/portal-29-geometria.js" "js/portal-30-bancada.js" "js/viewer3d_composition.js" "js/photoreal.js" "js/portal-08-projetos-paredes.js" "js/portal-09-projetos-final.js" "js/viewer3d.js" "portal.html" "subir-texturas.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "Minhas texturas: piso, paredes, pedra, Geometria e quadro/TV"
