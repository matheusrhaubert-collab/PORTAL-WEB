@echo off
cd /d "%~dp0"
echo Subindo a furacao (.ban) do lote de refazer com o codigo novo da etiqueta...
git add "erp/js/furacao-lote.js" "subir-furacao-refazer.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "furacao: lote de refazer/reposicao gera .ban com o codigo NOVO da etiqueta (pedido de origem vem das pecas)"
