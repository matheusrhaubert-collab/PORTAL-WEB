@echo off
cd /d "%~dp0"
echo Adicionando a proposta do cliente (janela + link de aprovacao + aceite)...
git add "js/portal-55-proposta-cliente.js" "js/portal-56-cartao-menus.js" "assets/tutorial/central-en.mp4" "assets/tutorial/central-es.mp4" "assets/tutorial/central-pt.mp4" "js/portal-53-render-ia.js" "js/portal-36-render-decorado.js" "aprovar.html" "js/portal-10-proposta.js" "js/portal-44-central-plus.js" "portal.html" "subir-proposta-cliente.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "Proposta do cliente: valor manual, link de aprovacao (aprovar.html) e aceite do cliente no cartao"
