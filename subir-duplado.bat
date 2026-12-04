@echo off
cd /d "%~dp0"
echo Adicionando os arquivos novos do painel 1 1/2 duplado...
git add "erp/js/duplados.js" "scripts/tests/teste-painel-duplado.js" "scripts/tests/teste-duplados-lote.js" "subir-duplado.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "painel 1 1/2 duplado: modulos, preco (2x chapa + fita larga + duplagem), preparar duplados, estoque, plano do refilo"
