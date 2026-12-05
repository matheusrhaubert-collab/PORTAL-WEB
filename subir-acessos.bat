@echo off
cd /d "%~dp0"
echo Adicionando a tela de acessos (ERP) e o controle no portal...
git add "js/acessos-catalogo.js" "js/portal-69-acessos.js" "erp/js/screens-acessos.js" "subir-acessos.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "acessos do portal: tela no ERP (Administrativo) com liga/desliga por tipo de usuario"
