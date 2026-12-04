@echo off
cd /d "%~dp0"
echo Adicionando Painel oversize (arquivo novo)...
git add "js/portal-68-oversize.js" "subir-oversize.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "Painel oversize: fee de 25% + aviso; paredes canto reto e medida dos dois lados; pasta com busca; registrar pagamento"
