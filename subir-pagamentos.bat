@echo off
cd /d "%~dp0"
echo Adicionando os arquivos novos dos pagamentos...
git add "js/portal-67-depositos.js" "scripts/tests/empresas/teste-pagamentos-373.mjs" "subir-pagamentos.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "pagamentos: invoice por pasta, 50/50 com 2 invoices, baixa no QuickBooks, agente de depositos, coleta so pago"
