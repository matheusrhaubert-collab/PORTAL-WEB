@echo off
REM Impressora de etiquetas da Legno (29/12/2026, 2a versao: roda ESCONDIDA). Rode no computador da impressora.
REM 1a vez: abre a tela pra entrar e escolher a impressora no teste. Depois: abre com o Windows, sem janela,
REM e se fechar abre de novo sozinha. Rodar de novo este arquivo = esconder ou mostrar a janela.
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
set "INICIO=%AppData%\Microsoft\Windows\Start Menu\Programs\Startup"
set "EU=%~f0"
if exist "%PERFIL%\pronto.txt" goto menu
echo.
echo  PRIMEIRA VEZ NESTE COMPUTADOR
echo  1. Na janela que abriu, entre com o seu login da fabrica.
echo  2. Clique em "Imprimir teste". Escolha a impressora de etiquetas, papel 3 x 2, margens Nenhuma, e imprima.
echo  3. Saiu certo? FECHE aquela janela e aperte uma tecla aqui.
echo.
start "" "%NAV%" --user-data-dir="%PERFIL%" --no-first-run --app="%TELA%?config=1"
pause
echo ok> "%PERFIL%\pronto.txt"
goto esconde
:menu
echo.
echo  IMPRESSORA DE ETIQUETAS
echo.
echo  E = deixar rodando ESCONDIDA (abre sozinha com o Windows)
echo  M = MOSTRAR a janela
echo.
choice /c EM /n /m " Aperte E ou M: "
if errorlevel 2 goto mostra
:esconde
if exist "%PERFIL%\mostrar.txt" del "%PERFIL%\mostrar.txt"
call :instala
if errorlevel 1 goto falhou
echo.
echo  Pronto. Ela roda escondida e abre sozinha com o Windows. Esta janela ja pode fechar.
ping -n 7 127.0.0.1 >nul
exit /b 0
:mostra
echo sim> "%PERFIL%\mostrar.txt"
call :instala
if errorlevel 1 goto falhou
echo.
echo  A janela aparece em alguns segundos. Pra esconder, rode este arquivo de novo e aperte E.
ping -n 7 127.0.0.1 >nul
exit /b 0
:falhou
echo.
echo  NAO DEU CERTO. Tire uma foto desta tela e mande pro Claude.
pause
exit /b 1
:instala
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $t=[IO.File]::ReadAllText($env:EU); $i=$t.LastIndexOf('#VIGIA'+'#'); [IO.File]::WriteAllText($env:PERFIL+'\vigia.ps1',$t.Substring($i)); $q=[string][char]34; $v='CreateObject('+$q+'WScript.Shell'+$q+').Run '+$q+'powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File '+$q+$q+$env:PERFIL+'\vigia.ps1'+$q+$q+$q+', 0, False'; [IO.File]::WriteAllText($env:INICIO+'\impressora-etiquetas.vbs',$v,[Text.Encoding]::Default)"
if errorlevel 1 exit /b 1
if exist "%INICIO%\impressora-etiquetas.bat" del "%INICIO%\impressora-etiquetas.bat"
wscript "%INICIO%\impressora-etiquetas.vbs"
exit /b 0

#VIGIA#
# Vigia da impressora de etiquetas: mantem a tela aberta fora da vista (sem icone na barra).
# So mexe no Chrome do perfil LegnoEtiquetas; o Chrome do dia a dia nao e tocado.
$ErrorActionPreference = 'Continue'
$perfil = Join-Path $env:LOCALAPPDATA 'LegnoEtiquetas'
$log = Join-Path $perfil 'vigia.log'
$tela = 'https://portal.legnocabinets.com/erp/index.html#/impressora-etiquetas?auto=1'
function Diz($t) { try { Add-Content -Path $log -Value ((Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + ' ' + $t) } catch { } }
$novo = $false
$mx = New-Object System.Threading.Mutex($true, 'Local\LegnoEtiquetasVigia', [ref]$novo)
if (-not $novo) { exit }
try { if ((Test-Path $log) -and (Get-Item $log).Length -gt 200000) { Remove-Item $log } } catch { }
Diz 'vigia ligado'
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class JanelaEtq {
  delegate bool Cb(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(Cb cb, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr h, int i, int v);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int cx, int cy, uint f);
  const int EX = -20, TOOL = 0x80, APP = 0x40000;
  public static int Ajusta(int[] pids, bool esconder) {
    HashSet<uint> meus = new HashSet<uint>(); foreach (int p in pids) meus.Add((uint)p);
    int n = 0;
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (!meus.Contains(pid) || !IsWindowVisible(h) || GetWindowTextLength(h) == 0) return true;
      StringBuilder c = new StringBuilder(64); GetClassName(h, c, 64);
      if (!c.ToString().StartsWith("Chrome_WidgetWin")) return true;
      int e = GetWindowLong(h, EX); bool ja = (e & TOOL) != 0;
      if (esconder && (!ja || IsIconic(h))) {
        ShowWindow(h, 0);
        SetWindowLong(h, EX, (e | TOOL) & ~APP);
        ShowWindow(h, 4);
        SetWindowPos(h, IntPtr.Zero, -20000, 100, 1000, 700, 0x0014);
        n++;
      } else if (!esconder && ja) {
        ShowWindow(h, 0);
        SetWindowLong(h, EX, (e & ~TOOL) | APP);
        ShowWindow(h, 1);
        SetWindowPos(h, IntPtr.Zero, 80, 60, 1000, 700, 0x0004);
        n++;
      }
      return true;
    }, IntPtr.Zero);
    return n;
  }
}
'@
function Meus {
  @(Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -and $_.CommandLine.Contains('LegnoEtiquetas') })
}
$nav = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $nav) { Diz 'sem Chrome'; exit }
# janela que ja estava aberta (versao antiga): fecha e abre de novo do jeito certo
Meus | ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force -ErrorAction Stop } catch { } }
Start-Sleep -Seconds 2
$pids = @(); $visto = [DateTime]::MinValue; $aberto = [DateTime]::MinValue
while ($true) {
  try {
    if (((Get-Date) - $visto).TotalSeconds -ge 20) {
      $pids = @(Meus | ForEach-Object { [int]$_.ProcessId }); $visto = Get-Date
      if ($pids.Count -eq 0 -and ((Get-Date) - $aberto).TotalSeconds -ge 30) {
        Start-Process -FilePath $nav -ArgumentList @("--user-data-dir=`"$perfil`"", '--no-first-run', '--hide-crash-restore-bubble', '--kiosk-printing', '--disable-background-timer-throttling',
          '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion', '--window-size=1000,700', '--window-position=-20000,100', "--app=`"$tela`"")
        $aberto = Get-Date; $visto = [DateTime]::MinValue; Diz 'abriu a tela'
        Start-Sleep -Seconds 2
        continue
      }
    }
    if ($pids.Count) {
      $m = Test-Path (Join-Path $perfil 'mostrar.txt')
      $k = [JanelaEtq]::Ajusta([int[]]$pids, (-not $m))
      if ($k) { Diz ($(if ($m) { 'mostrou ' } else { 'escondeu ' }) + $k) }
    }
  } catch { Diz ('erro: ' + $_.Exception.Message) }
  Start-Sleep -Seconds 2
}
