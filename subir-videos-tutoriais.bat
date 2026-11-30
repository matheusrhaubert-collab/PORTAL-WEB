@echo off
cd /d "%~dp0"
echo Adicionando os videos tutoriais novos (Favoritos) e as capas...
git add "assets/tutorial/favoritos-pt.mp4" "assets/tutorial/favoritos-en.mp4" "assets/tutorial/favoritos-es.mp4" "assets/tutorial/tutorial-pt.jpg" "assets/tutorial/tutorial-en.jpg" "assets/tutorial/tutorial-es.jpg" "assets/tutorial/central-pt.jpg" "assets/tutorial/central-en.jpg" "assets/tutorial/central-es.jpg" "assets/tutorial/favoritos-pt.jpg" "assets/tutorial/favoritos-en.jpg" "assets/tutorial/favoritos-es.jpg" "subir-videos-tutoriais.bat"
if errorlevel 1 (
  echo Falhou o git add.
  pause
  exit /b 1
)
call subir.bat "videos tutoriais: escolher entre boas-vindas, central e favoritos"
