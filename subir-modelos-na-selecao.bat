@echo off
cd /d "%~dp0"
echo Adicionando arquivo novo (modelos/cores pra toda a selecao)...
git add "js/portal-72-modelos-na-selecao.js" "subir-modelos-na-selecao.bat" "scripts/tests/teste-prateleira-vidro.js"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "Tamponamento 4 opcoes + emenda, LED ambar, cabide metal fosco, sombra estudio, piso padrao, Roma deitado, quadrinhos de cor, modelos pra toda a selecao, prateleira de vidro"
