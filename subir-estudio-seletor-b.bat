@echo off
cd /d "%~dp0"
echo Adicionando Seletor B e Versao estudio (arquivos novos)...
git add "assets/door-models" "js/portal-70-seletor-b.js" "js/portal-71-versao-estudio.js" "subir-estudio-seletor-b.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "Seletor B e Versao estudio no 3D (so admin)"
