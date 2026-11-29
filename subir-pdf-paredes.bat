@echo off
cd /d "%~dp0"
echo Adicionando as paredes exatas do PDF (arquivo novo)...
git add "js/pdf-paredes-vetor.js" "scripts/tests/teste-pdf-paredes-vetor.js" "subir-pdf-paredes.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "PDF da IA: paredes, portas e pe-direito tirados direto do desenho vetorial da planta (Pantry espelhada)"
