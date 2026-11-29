@echo off
cd /d "%~dp0"
echo Adicionando as decoracoes 3D (arquivos novos: carregador + 148 modelos e miniaturas)...
git add "js/decor-glb.js" "assets/decoracao" "scripts/tests/teste-porta-plywood.js" "subir-decoracao.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "decoracoes 3D (.glb): 148 modelos CC0 com tecido bege/cinza nos sofas + porta no plywood + LED + setas da bancada"
