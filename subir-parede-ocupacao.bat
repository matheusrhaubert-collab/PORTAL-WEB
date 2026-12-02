@echo off
cd /d "%~dp0"
git add "js/portal-06b-projetos-canvas-ia-custo.js" "js/portal-08-projetos-paredes.js" "js/portal-09-projetos-final.js" "js/portal-66-parede-ocupacao.js" "js/portal-32-reposicionar.js" "css/style.css" "portal.html" "subir-parede-ocupacao.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "Ocupacao da parede (sempre ativo): modulo bate no painel, filho do painel, desassociar, verde em pecas de chao, reposicionar compacto"
