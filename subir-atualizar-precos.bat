@echo off
cd /d "%~dp0"
echo Adicionando Atualizar precos (arquivo novo)...
git add "js/portal-63-atualizar-precos.js" "subir-atualizar-precos.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "Central: Atualizar precos (pasta e projeto) + preco da linha segue o Preco de do projeto"
