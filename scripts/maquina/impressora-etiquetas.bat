@echo off
REM Impressora de etiquetas da Legno (29/12/2026). Rode no computador onde a impressora esta ligada.
REM 1a vez: abre a tela pra escolher a impressora no teste. Depois: imprime sozinho e abre junto com o Windows.
setlocal
set "NAV="
for %%P in ("%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "%LocalAppData%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe") do if not defined NAV if exist %%P set "NAV=%%~P"
if not defined NAV (
  echo Nao achei o Chrome neste computador. Instale o Chrome e rode de novo.
  pause
  exit /b 1
)
set "PERFIL=%LocalAppData%\LegnoEtiquetas"
set "TELA=https://portal.legnocabinets.com/erp/index.html#/impressora-etiquetas"
if exist "%PERFIL%\pronto.txt" goto liga
echo.
echo  PRIMEIRA VEZ NESTE COMPUTADOR
echo  1. Na janela que abriu, entre com o seu login da fabrica.
echo  2. Abra de novo a tela se precisar e clique em "Imprimir teste".
echo  3. Escolha a impressora de etiquetas, papel 3 x 2, margens Nenhuma, e imprima.
echo  4. Saiu certo? FECHE aquela janela e aperte uma tecla aqui.
echo.
start "" "%NAV%" --user-data-dir="%PERFIL%" --no-first-run --app="%TELA%?config=1"
pause
echo ok> "%PERFIL%\pronto.txt"
copy /y "%~f0" "%AppData%\Microsoft\Windows\Start Menu\Programs\Startup\impressora-etiquetas.bat" >nul 2>nul
:liga
start "" "%NAV%" --user-data-dir="%PERFIL%" --no-first-run --kiosk-printing --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows --app="%TELA%?auto=1"
