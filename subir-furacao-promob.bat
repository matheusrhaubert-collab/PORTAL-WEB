@echo off
cd /d "%~dp0"
echo Subindo a Furacao PROMOB (.ban do PROMOB convertido pro codigo da etiqueta)...
git add "erp/js/promob-ban.js" "erp/js/furacao-lote.js" "erp/index.html" "subir-furacao-promob.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "erp: Furacao PROMOB - importa os .ban do PROMOB na Lista PROMOB e converte pro codigo PC- da etiqueta"
