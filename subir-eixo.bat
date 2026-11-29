@echo off
cd /d "%~dp0"
git add "js/portal-57-ima.js" "js/portal-08-projetos-paredes.js" "subir-eixo.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "Trava de eixo segurando X/Y/Z + peca solta alta nao cai no chao ao arrastar"
