@echo off
cd /d "%~dp0"
echo Adicionando os arquivos novos da coleta...
git add "erp/js/screens-coletas.js" "subir-coleta.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "coleta pelo celular: fotos, rubrica, PDF; Central e ERP; lote: nome editavel, coluna Furar, dias travados"
