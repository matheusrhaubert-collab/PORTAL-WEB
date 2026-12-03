@echo off
cd /d "%~dp0"
echo Adicionando Privacy Policy e Terms of Service (arquivos novos)...
git add "privacy.html" "terms.html" "subir-privacidade.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "privacy.html e terms.html (QuickBooks, pagamento, Florida) + Central se atualiza sozinha + pagamento QuickBooks"
