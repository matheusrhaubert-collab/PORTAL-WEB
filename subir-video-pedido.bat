@echo off
cd /d "%~dp0"
echo Adicionando o video "Do projeto a coleta" (pt/en/es) e as capas...
git add "assets/tutorial/pedido-pt.mp4" "assets/tutorial/pedido-en.mp4" "assets/tutorial/pedido-es.mp4" "assets/tutorial/pedido-pt.jpg" "assets/tutorial/pedido-en.jpg" "assets/tutorial/pedido-es.jpg" "subir-video-pedido.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "videos tutoriais com narracao (voz da SAHRA) + video do pedido; dealer gera a invoice da pasta"
