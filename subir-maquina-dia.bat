@echo off
cd /d "%~dp0"
echo Subindo o painel Maquina dia a dia, o Corte ao vivo ligado na maquina e os scripts do monitor...
git add "erp/js/screens-maquina-dia.js" "erp/js/screens-corte-ao-vivo.js" "erp/js/app.js" "erp/index.html" "js/portal-44-central-plus.js" "scripts/maquina/monitor-seccionadora.ps1" "scripts/maquina/vigia-seccionadora.ps1" "subir-maquina-dia.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "erp: Maquina dia a dia (chapas inteiras x retalhos, pecas, etiquetas, historico) + Corte ao vivo com dados da maquina"
