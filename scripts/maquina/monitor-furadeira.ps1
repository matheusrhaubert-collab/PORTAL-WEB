# Monitor da FURADEIRA - Legno. Rodado pelo vigia (C:\LegnoMonitor\vigia.ps1).
# LE arquivos, processos e registro de impressao, e GRAVA os .ban que o ERP manda em
# D:\Nc65\Desktop\FURACOES\furacao_L00xx (23/12). Nao comanda a maquina.
# Roda ~2 min e sai (o vigia abre de novo na hora). A cada 30 s olha o PC e manda
# pro banco. Versoes novas chegam sozinhas (migration 369, maquina 'furadeira').
$VERSAO = '2026-12-23.3 peca-furada'
$ErrorActionPreference = 'SilentlyContinue'
trap { try { Add-Content -Path 'C:\LegnoMonitor\dados\fila.csv' -Value ((Get-Date).ToString('yyyy-MM-dd HH:mm:ss.fff') + ';erro;' + (("$_ @ " + $_.InvocationInfo.ScriptLineNumber) -replace '[\r\n;]+', ' ')) -Encoding UTF8 } catch {}; continue }
$base  = 'C:\LegnoMonitor'
$dados = Join-Path $base 'dados'
$ult   = Join-Path $dados 'ultimo'
New-Item -ItemType Directory -Force -Path $ult | Out-Null
$evFile   = Join-Path $dados 'eventos.csv'
$filaFile = Join-Path $dados 'fila.csv'   # eventos ainda nao enviados pro banco
$memFile  = Join-Path $base 'memoria.json'
$logFile  = Join-Path $base 'monitor.log'
$MAXEV = 5MB
$SB_URL  = 'https://xkgffjxihauzzoccnaoe.supabase.co'
$SB_KEY  = 'sb_publishable_IXISqOY8SeFIXDebmz2DHg_fNsBUDjC'
$MAQ     = 'furadeira'
$MAQ_KEY = '51e2b8dab7339142fe88bcb10d9c6e3850b682032521b86a'
$DURACAO_S = 120
$RAPIDO_S  = 2
$LENTO_S   = 30
# 07/12: prioridade abaixo do normal (Idle deixava a rodada em 8 min com o NcStudio ligado)
try { (Get-Process -Id $PID).PriorityClass = 'BelowNormal' } catch {}
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$inv = [Globalization.CultureInfo]::InvariantCulture
$script:erros = New-Object System.Collections.ArrayList
$script:envio = 'nada'
$script:novosFila = 0

function Agora { return (Get-Date) }
function Ts([datetime]$d) { return $d.ToString('yyyy-MM-dd HH:mm:ss.fff') }

function Evento([string]$tipo, [string]$det, [string]$quando) {
  if (-not $quando) { $quando = Ts (Agora) }
  if (-not (Test-Path $evFile)) { Set-Content -Path $evFile -Value 'data_hora;tipo;detalhe' -Encoding UTF8 }
  $d = ($det -replace '[\r\n;]+', ' ').Trim()
  if ($d.Length -gt 1500) { $d = $d.Substring(0, 1500) + '...' }
  Add-Content -Path $evFile -Value ($quando + ';' + $tipo + ';' + $d) -Encoding UTF8
  Add-Content -Path $filaFile -Value ($quando + ';' + $tipo + ';' + $d) -Encoding UTF8
  $script:novosFila++
}

# ---------- memoria entre rodadas ----------
$mem = @{}
if (Test-Path $memFile) {
  try {
    $o = Get-Content $memFile -Raw | ConvertFrom-Json
    foreach ($p in $o.PSObject.Properties) { $mem[$p.Name] = $p.Value }
  } catch { [void]$script:erros.Add('memoria: ' + $_) }
}
$primeira = ($mem.Count -eq 0)
if ($primeira) { Evento 'monitor' 'monitor iniciado (primeira rodada)' }
if ($mem['versao'] -ne $VERSAO) { if (-not $primeira) { Evento 'monitor' ('monitor versao ' + $VERSAO) }; $mem['versao'] = $VERSAO }
function SalvaMem { $mem | ConvertTo-Json -Depth 4 | Set-Content -Path $memFile -Encoding UTF8 }

# ---------- etiquetas impressas (registro de impressao do Windows, evento 307) ----------
function LeImpressao {
  $desde = (Agora).AddMinutes(-10)
  if ($mem['print_ultimo']) { try { $desde = [datetime]::Parse($mem['print_ultimo']).AddMilliseconds(1) } catch {} }
  try {
    $evs = @(Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-PrintService/Operational'; Id = 307; StartTime = $desde } -ErrorAction Stop | Sort-Object TimeCreated)
    foreach ($e in $evs) {
      $p = $e.Properties
      $det = 'doc=' + $p[1].Value + ' | impressora=' + $p[4].Value + ' | paginas=' + $p[7].Value + ' | bytes=' + $p[6].Value + ' | job=' + $p[0].Value
      Evento 'etiqueta' $det (Ts $e.TimeCreated)
      $mem['print_ultimo'] = $e.TimeCreated.ToString('o')
    }
  } catch { if ("$_" -notmatch 'No events') { [void]$script:erros.Add('impressao: ' + $_) } }
  if (-not $mem['print_ultimo']) { $mem['print_ultimo'] = (Agora).ToString('o') }
}

# ---------- DESCOBERTA (furadeira, v1) ----------
# Ainda nao sabemos onde o programa da furadeira grava as coisas. Esta versao so
# OLHA e manda pro banco, pra gente descobrir a distancia:
#  - inventario (na 1a vez e a cada 6 h): programas instalados, pastas da raiz de
#    cada disco, area de trabalho, portas COM/USB/rede, impressoras e ONDE estao
#    os arquivos .ban (pasta -> quantidade).
#  - processos que nao sao do Windows (nome, pasta, linha de comando).
#  - detetive: arquivos que mudaram nas pastas do programa da furadeira, nas
#    pastas com .ban e na area de trabalho; trecho do fim dos arquivos de texto
#    (log, txt, ini, xml, csv) pra ver o formato; .ban aberto (ultimo acesso, se
#    o Windows registrar).
# A descoberta nao escreve fora de C:\LegnoMonitor nem fala com a maquina.
$script:estadoExtra = [ordered]@{}
$TEXTO_EXT = @('.log', '.txt', '.ini', '.xml', '.csv', '.json', '.cfg', '.dat', '.lst', '.his', '.rep')
$IGNORA_RUIDO = '(?i)(Sunlogin|ToDesk|Huorong|HipsDaemon|HipsTray|PopBlock|usysdiag|KMSpico|Service_KMS|WifiAutoInstall|DismHost|wmiadap)'
# 07/12: a 07.2 copiou bancos do WeChat do operador (D:\Nc65\Documentos\WeChat Files). Dados
# pessoais NUNCA saem da maquina: nada de WeChat/Tencent/QQ, documentos do usuario, navegador.
$PESSOAL = '(?i)\\(WeChat|WeChat Files|Tencent|QQ|Chrome|Google|Mozilla|Documents|Downloads|Pictures|Videos|Music|Desktop|AppData)\\|\\\u6587\u6863\\'
$IGNORA_PROC = '^(?i)C:\\(Windows|Program Files( \(x86\))?\\(Windows|Microsoft|Google|Mozilla|Common Files|WindowsApps|Internet Explorer|Realtek|Intel|NVIDIA|AMD)|ProgramData\\Microsoft|LegnoMonitor)'

function Discos {
  return @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' -ErrorAction SilentlyContinue | ForEach-Object { $_.DeviceID + '\' })
}

# lista grande -> varios eventos de ate ~1400 caracteres
function Pedacos([string]$tipo, [string]$titulo, $itens) {
  $buf = $titulo + ': '; $n = 1; $tem = $false
  foreach ($it in @($itens)) {
    $s = [string]$it
    if (-not $s) { continue }
    if (($buf.Length + $s.Length + 3) -gt 1400 -and $tem) { Evento $tipo $buf; $n++; $buf = $titulo + ' (' + $n + '): '; $tem = $false }
    $buf += $s + ' | '; $tem = $true
  }
  if (-not $tem) { $buf += '(nada)' }
  Evento $tipo $buf
}

# procura pastas com .ban (fila por niveis, com tempo maximo)
function AchaBan([int]$limiteS) {
  $porPasta = @{}; $t0 = Agora
  $fila = New-Object System.Collections.Queue
  foreach ($d in Discos) { $fila.Enqueue(@($d, 0)) }
  $pular = '^(?i)[A-Z]:\\(Windows|\$Recycle\.Bin|System Volume Information|Recovery|PerfLogs|ProgramData\\Microsoft|LegnoMonitor)'
  $completo = $true
  while ($fila.Count -gt 0) {
    if (((Agora) - $t0).TotalSeconds -gt $limiteS) { $completo = $false; break }
    $item = $fila.Dequeue(); $p = $item[0]; $nv = $item[1]
    if ($p -match $pular -or $p -match '(?i)\\AppData\\Local\\(Microsoft|Packages|Temp)') { continue }
    try { $n = [IO.Directory]::GetFiles($p, '*.ban').Count; if ($n -gt 0) { $porPasta[$p] = $n } } catch {}
    if ($nv -lt 12) { try { foreach ($s in [IO.Directory]::GetDirectories($p)) { $fila.Enqueue(@($s, ($nv + 1))) } } catch {} }
  }
  return @{ pastas = $porPasta; completo = $completo }
}

function Processos {
  $lista = @()
  try {
    $lista = @(Get-CimInstance Win32_Process -ErrorAction Stop | Where-Object { $_.ExecutablePath -and $_.ExecutablePath -notmatch $IGNORA_PROC -and $_.Name -notmatch '^(?i)(powershell|conhost|cmd)\.exe$' })
  } catch { [void]$script:erros.Add('processos: ' + $_) }
  return $lista
}

function Inventario {
  $progs = @()
  foreach ($k in 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*') {
    $progs += @(Get-ItemProperty $k -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName } | ForEach-Object { ($_.DisplayName + ' ' + $_.DisplayVersion + ' @ ' + $_.InstallLocation).Trim() })
  }
  Pedacos 'inventario' 'programas instalados' ($progs | Sort-Object -Unique)
  foreach ($d in Discos) {
    Pedacos 'inventario' ('pastas em ' + $d) @(Get-ChildItem $d -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object { $_.Name })
  }
  Pedacos 'inventario' 'area de trabalho' @(Get-ChildItem 'C:\Users\*\Desktop', 'C:\Users\Public\Desktop' -Force -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName + $(if ($_.PSIsContainer) { '\' } else { '' }) })
  Pedacos 'inventario' 'dispositivos' (@(Get-CimInstance Win32_PnPEntity -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '(?i)\(COM\d+\)|USB|Serial|Ethernet|Wi-?Fi|Wireless|CAN|Motion|Axis|PCI' } | ForEach-Object { $_.Name }) | Sort-Object -Unique)
  Pedacos 'inventario' 'rede' @(Get-CimInstance Win32_NetworkAdapterConfiguration -Filter 'IPEnabled=true' -ErrorAction SilentlyContinue | ForEach-Object { $_.Description + ' ' + (@($_.IPAddress) -join ',') })
  Pedacos 'inventario' 'impressoras' @(Get-CimInstance Win32_Printer -ErrorAction SilentlyContinue | ForEach-Object { $_.Name })
  $os = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue
  Evento 'inventario' ('windows: ' + $os.Caption + ' ' + $os.Version + ' | ligado desde ' + $os.LastBootUpTime + ' | usuario: ' + (@(Get-CimInstance Win32_ComputerSystem).UserName))
  $ban = AchaBan 75
  $lst = @($ban.pastas.Keys | Sort-Object { -$ban.pastas[$_] } | ForEach-Object { $_ + ' = ' + $ban.pastas[$_] })
  Pedacos 'inventario' ('pastas com .ban' + $(if (-not $ban.completo) { ' (busca parcial, passou do tempo)' } else { '' })) $lst
  $mem['ban_pastas'] = (@($ban.pastas.Keys | Sort-Object { -$ban.pastas[$_] } | Select-Object -First 10) -join '|')
  $mem['inventario_em'] = (Agora).ToString('o')
  $script:estadoExtra['pastas_com_ban'] = $lst
}

# pastas que o detetive olha
function PastasVigiar($procs) {
  $p = New-Object System.Collections.ArrayList
  foreach ($x in @(($mem['ban_pastas'] + '') -split '\|')) { if ($x -and (Test-Path $x) -and -not $p.Contains($x)) { [void]$p.Add($x) } }
  # v2 (05/12): pastas do NcStudio (Weihong) e da furadeira, sempre. D:\Nc65 e o
  # perfil do usuario da maquina (Desktop e Temp moram la).
  foreach ($x in $PASTAS_NC) { if ((Test-Path $x) -and -not $p.Contains($x)) { [void]$p.Add($x) } }
  foreach ($pr in $procs) {
    if ($pr.Name -match $IGNORA_RUIDO) { continue }
    $d = Split-Path $pr.ExecutablePath -Parent
    if ($d -and $d.Length -gt 3 -and -not $p.Contains($d)) { [void]$p.Add($d) }
  }
  foreach ($d in @(Get-ChildItem 'C:\Users\*\Desktop' -Directory -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch '(?i)\\(Public|Default)\\' })) { if (-not $p.Contains($d.FullName)) { [void]$p.Add($d.FullName) } }
  return @($p | Where-Object { $_ -notmatch $IGNORA_RUIDO } | Select-Object -First 30)
}

function Detetive($pastas) {
  $agora = Agora
  $de = [datetime]::MinValue
  if ($mem['varre_ultimo']) { try { $de = [datetime]::Parse($mem['varre_ultimo'], $inv) } catch {} }
  $mem['varre_ultimo'] = $agora.ToString('o')
  if ($de -eq [datetime]::MinValue) { return }   # 1a rodada: so marca a hora
  $n = 0; $trechos = 0
  $vistos = @{}
  foreach ($pasta in $pastas) {
    $arqs = @(Get-ChildItem $pasta -Recurse -File -Force -ErrorAction SilentlyContinue | Select-Object -First 30000)
    foreach ($f in $arqs) {
      if ($vistos[$f.FullName]) { continue }; $vistos[$f.FullName] = 1
      $ext = $f.Extension.ToLower()
      # .ban passa (a pasta de .ban da furadeira e D:\Nc65\Desktop\porta); o resto do Desktop/WeChat nao
      if ($f.FullName -match $PESSOAL -and $ext -ne '.ban') { continue }
      if ($f.FullName -match $IGNORA_RUIDO -or $f.FullName -match '(?i)\\AppData\\Local\\(Google|Microsoft|Packages|Mozilla)|\\(Temp|INetCache|Cache)\\') { continue }
      $mud = $f.LastWriteTime; if ($f.CreationTime -gt $mud) { $mud = $f.CreationTime }
      if ($mud -gt $de -and $mud -le $agora) {
        $comoMud = $(if ($f.CreationTime -gt $f.LastWriteTime.AddSeconds(5)) { ' (copiado/criado)' } else { '' })
        if ($n -lt 80) { Evento 'arquivo' ($f.FullName + ' | ' + $f.Length + ' bytes' + $comoMud) (Ts $mud) }
        $n++
        $k = 'trecho_' + $f.FullName
        $ultT = [datetime]::MinValue; if ($mem[$k]) { try { $ultT = [datetime]::Parse($mem[$k], $inv) } catch {} }
        if ($TEXTO_EXT -contains $ext -and $f.Length -lt 5MB -and $trechos -lt 8 -and ($agora - $ultT).TotalMinutes -ge 10) {
          try {
            $share = [IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete
            $fs = [IO.File]::Open($f.FullName, [IO.FileMode]::Open, [IO.FileAccess]::Read, $share)
            $tam = [Math]::Min(1200, $fs.Length); [void]$fs.Seek(-$tam, [IO.SeekOrigin]::End)
            $buf = New-Object byte[] $tam; [void]$fs.Read($buf, 0, $tam); $fs.Close()
            $txt = [Text.Encoding]::Default.GetString($buf) -replace '[\r\n]+', ' / '
            Evento 'arquivo_trecho' ($f.FullName + ' :: ' + $txt) (Ts $mud)
            $mem[$k] = $agora.ToString('o'); $trechos++
          } catch {}
        }
      }
      if ($ext -eq '.ban' -and $f.LastAccessTime -gt $de -and $f.LastAccessTime -le $agora -and $f.LastAccessTime -gt $f.LastWriteTime.AddSeconds(5)) {
        if ($n -lt 80) { Evento 'ban_aberto' ($f.FullName + ' | ' + $f.Length + ' bytes (ultimo acesso)') (Ts $f.LastAccessTime) }
        $n++
      }
    }
  }
  if ($n -gt 80) { Evento 'arquivo' ('... e mais ' + ($n - 80) + ' arquivo(s) mudaram') }
}

# ---------- v2 (05/12): investigar o NcStudio (Weihong) ----------
# Matt: o operador copia a pasta de .ban do pendrive pro PC, o NcStudio puxa a
# pasta e o leitor de codigo de barras (USB, entra como teclado) escolhe a peca.
# NAO lemos o teclado (nao e keylogger): descobrimos pelo que o programa grava.
$PASTAS_NC = @('C:\Program Files\Weihong', 'C:\Program Files (x86)\Weihong', 'D:\Weihong', 'D:\Nc65', 'D:\Ncfiles', 'D:\NcCloud', 'D:\Naiky', 'C:\Naiky', 'D:\Machine', 'C:\ProgramData\Weihong')

# pendrive (disco removivel): pastas com .ban nele, quando aparece/muda
function Pendrive {
  $rem = @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=2' -ErrorAction SilentlyContinue)
  $sig = ''; $lst = @()
  foreach ($d in $rem) {
    $raiz = $d.DeviceID + '\'
    $porPasta = @{}
    try {
      foreach ($f in @(Get-ChildItem $raiz -Recurse -File -Filter '*.ban' -Force -ErrorAction SilentlyContinue | Select-Object -First 20000)) {
        $porPasta[$f.DirectoryName] = 1 + [int]$porPasta[$f.DirectoryName]
      }
    } catch {}
    foreach ($k in $porPasta.Keys) { $lst += ($k + ' = ' + $porPasta[$k]) }
    $sig += $raiz + ($d.VolumeName) + ';'
  }
  $sig += ($lst -join '|')
  if ($mem['pendrive'] -ne $sig) {
    if ($rem.Count -eq 0) { Evento 'pendrive' 'pendrive retirado' }
    else { Pedacos 'pendrive' ('pendrive ' + (@($rem | ForEach-Object { $_.DeviceID + ' ' + $_.VolumeName }) -join ', ') + ' - pastas com .ban') $lst }
    $mem['pendrive'] = $sig
  }
}

# pastas com .ban no PC: a cada 15 min (era 6 h), avisa pasta nova ou com mais arquivos
function BanNoPC {
  $ult = [datetime]::MinValue
  if ($mem['banpc_em']) { try { $ult = [datetime]::Parse($mem['banpc_em'], $inv) } catch {} }
  if (((Agora) - $ult).TotalMinutes -lt 15) { return }
  $mem['banpc_em'] = (Agora).ToString('o')
  $ban = AchaBan 25
  $antes = @{}
  foreach ($x in @(($mem['banpc'] + '') -split '\|')) { if ($x -match '^(.*) = (\d+)$') { $antes[$matches[1]] = [int]$matches[2] } }
  $novas = @()
  foreach ($k in $ban.pastas.Keys) {
    $n = [int]$ban.pastas[$k]
    if (-not $antes.ContainsKey($k)) { $novas += ($k + ' = ' + $n + ' (nova)') }
    elseif ($n -ne $antes[$k]) { $novas += ($k + ' = ' + $n + ' (era ' + $antes[$k] + ')') }
  }
  foreach ($k in $antes.Keys) { if (-not $ban.pastas.ContainsKey($k) -and $ban.completo) { $novas += ($k + ' (sumiu)') } }
  if ($novas.Count -gt 0 -and $mem['banpc']) { Pedacos 'ban_pasta' 'pastas de .ban no PC' $novas }
  if ($ban.completo -or -not $mem['banpc']) { $mem['banpc'] = (@($ban.pastas.Keys | ForEach-Object { $_ + ' = ' + $ban.pastas[$_] }) -join '|') }
  $mem['ban_pastas'] = (@($ban.pastas.Keys | Sort-Object { -$ban.pastas[$_] } | Select-Object -First 10) -join '|')
}

# uma vez (e quando a versao muda): o que tem instalado do NcStudio, registro
# do Windows da Weihong (lista de arquivos recentes costuma morar la), portas que
# os programas da Weihong escutam e o que o servidor web local responde.
function InvestigaNc {
  $ult = [datetime]::MinValue
  if ($mem['nc_em']) { try { $ult = [datetime]::Parse($mem['nc_em'], $inv) } catch {} }
  $procNc = @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { $_.ExecutablePath -match '(?i)Weihong|NcStudio|Naiky' })
  $ncAberto = @($procNc | Where-Object { $_.Name -match '^(?i)NcStudio' }).Count -gt 0
  Etapa 'nc registro'
  # registro: muda quando o operador abre arquivo -> olha a cada rodada lenta, manda so o que mudou
  $reg = @()
  # 07/12: a 07.1 travou AQUI (8 min e caiu, 3 vezes). Valor binario grande virava um
  # texto gigante ("1 2 3 ...") -> agora binario so diz o tamanho, sem curinga em
  # HKEY_USERS, e a leitura do registro tem 20 s no maximo.
  $raizesReg = @('HKLM:\SOFTWARE\Weihong', 'HKLM:\SOFTWARE\WOW6432Node\Weihong', 'HKLM:\SOFTWARE\WOW6432Node\NcStudio')
  foreach ($sid in @(Get-ChildItem 'Registry::HKEY_USERS' -ErrorAction SilentlyContinue | Where-Object { $_.PSChildName -notmatch '_Classes$' })) {
    $raizesReg += ('Registry::HKEY_USERS\' + $sid.PSChildName + '\Software\Weihong')
    $raizesReg += ('Registry::HKEY_USERS\' + $sid.PSChildName + '\Software\NcStudio')
  }
  $regT0 = Agora; $regN = 0
  foreach ($k in $raizesReg) {
    if (((Agora) - $regT0).TotalSeconds -gt 20 -or $regN -gt 800) { $reg += '(leitura do registro parou: limite de tempo/quantidade)'; break }
    if (-not (Test-Path $k)) { continue }
    foreach ($ch in @(Get-Item $k -ErrorAction SilentlyContinue) + @(Get-ChildItem $k -Recurse -Depth 3 -ErrorAction SilentlyContinue | Select-Object -First 200)) {
      if (-not $ch) { continue }
      if (((Agora) - $regT0).TotalSeconds -gt 20 -or $regN -gt 800) { break }
      foreach ($nome in @($ch.GetValueNames() | Select-Object -First 60)) {
        $regN++
        $raw = $null; try { $raw = $ch.GetValue($nome, $null, 'DoNotExpandEnvironmentNames') } catch {}
        if ($raw -is [byte[]]) { $v = 'binario ' + $raw.Length + ' bytes' }
        elseif ($raw -is [array]) { $v = (@($raw | Select-Object -First 8) -join ', ') + $(if ($raw.Count -gt 8) { ' ... (' + $raw.Count + ' itens)' } else { '' }) }
        else { $v = [string]$raw }
        if ($v.Length -gt 160) { $v = $v.Substring(0, 160) + '...' }
        $reg += (($ch.Name -replace '^HKEY_[A-Z_]+\\', '') + ' :: ' + $nome + ' = ' + $v)
      }
    }
  }
  $sigReg = ($reg -join '|')
  if ($mem['nc_reg'] -ne $sigReg) {
    $antes = @{}; foreach ($x in @(($mem['nc_reg'] + '') -split '\|')) { $antes[$x] = 1 }
    $mud = @($reg | Where-Object { -not $antes.ContainsKey($_) })
    if (-not $mem['nc_reg']) { Pedacos 'nc_registro' 'registro Weihong/NcStudio' $reg } else { Pedacos 'nc_registro' 'registro Weihong mudou' $mud }
    $mem['nc_reg'] = $sigReg
  }
  Etapa 'nc portas'
  # portas abertas pelos programas da Weihong + teste do servidor web (so GET, leitura)
  $portas = @()
  try {
    $ids = @{}; foreach ($pr in $procNc) { $ids[[int]$pr.ProcessId] = $pr.Name }
    foreach ($c in @(Get-NetTCPConnection -State Listen -ErrorAction Stop)) { if ($ids.ContainsKey([int]$c.OwningProcess)) { $portas += ($ids[[int]$c.OwningProcess] + ' ' + $c.LocalAddress + ':' + $c.LocalPort) } }
  } catch {
    try { foreach ($l in @(netstat -ano | Select-String 'LISTENING')) { $c = ($l.ToString().Trim() -split '\s+'); if ($c.Count -ge 5) { foreach ($pr in $procNc) { if ([string]$pr.ProcessId -eq $c[4]) { $portas += ($pr.Name + ' ' + $c[1]) } } } } } catch {}
  }
  $portas = @($portas | Sort-Object -Unique)
  $sigP = ($portas -join '|') + '|nc=' + $ncAberto
  if ($mem['nc_portas'] -ne $sigP) {
    Pedacos 'nc_portas' ('portas da Weihong (NcStudio ' + $(if ($ncAberto) { 'ABERTO' } else { 'fechado' }) + ')') $portas
    $mem['nc_portas'] = $sigP
  }
  if (((Agora) - $ult).TotalMinutes -lt 60 -and $mem['nc_versao'] -eq $VERSAO -and -not ($ncAberto -and -not $mem['nc_http_aberto'])) { return }
  $mem['nc_em'] = (Agora).ToString('o'); $mem['nc_versao'] = $VERSAO
  if ($ncAberto) { $mem['nc_http_aberto'] = '1' }
  foreach ($pt in $portas) {
    if ($pt -notmatch '(?i)^(nchttpserver|NcAdapter|NcStudio|NcCloudAdapter)\S* (\S+):(\d+)$') { continue }
    $porta = $matches[3]
    foreach ($cam in '/', '/api', '/status', '/api/status', '/api/v1/status') {
      try {
        $rq = [Net.HttpWebRequest]::Create('http://127.0.0.1:' + $porta + $cam)
        $rq.Timeout = 3000; $rq.ReadWriteTimeout = 3000; $rq.Method = 'GET'; $rq.Proxy = $null
        $rs = $null
        try { $rs = $rq.GetResponse() } catch [Net.WebException] { $rs = $_.Exception.Response; if (-not $rs) { throw } }
        $st = $rs.GetResponseStream(); $bb = New-Object byte[] 2048; $lidos = 0
        while ($lidos -lt 2048) { $q = $st.Read($bb, $lidos, 2048 - $lidos); if ($q -le 0) { break }; $lidos += $q }
        $rs.Close()
        $txt = [Text.Encoding]::UTF8.GetString($bb, 0, $lidos); if ($txt.Length -gt 600) { $txt = $txt.Substring(0, 600) + '...' }
        Evento 'nc_http' ($pt + $cam + ' -> ' + [int]$rs.StatusCode + ' ' + $rs.ContentType + ' :: ' + $txt)
      } catch {
        $m = "$_"; if ($m.Length -gt 200) { $m = $m.Substring(0, 200) }
        Evento 'nc_http' ($pt + $cam + ' -> erro: ' + $m)
      }
    }
  }
  Etapa 'nc brocas'
  # BROCAS POR CABECOTE (Matt, 05/12: "quero saber quais brocas estao em cada
  # posicao de cada cabecote"): arquivos de ferramenta/broca/cabecote do NcStudio
  # (nome com tool/cutter/drill/bit/spindle/head/magazine/broca ou em chines) ->
  # manda o CONTEUDO inteiro (texto ate 60 KB) quando muda. Binario: so tamanho + inicio em hex.
  foreach ($raiz in $PASTAS_NC) {
    if (-not (Test-Path $raiz)) { continue }
    foreach ($f in @(Get-ChildItem $raiz -Recurse -File -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '(?i)tool|cutter|drill|\bbit|spindle|head|magazine|broca|knife|\u5200|\u94bb|\u4e3b\u8f74|\u5200\u5e93' -and $_.Extension -notmatch '(?i)^\.(dll|exe|png|bmp|jpg|ico|qm|pak|ttf|cur|gif|pdb|lib)$' -and $_.Length -lt 2MB -and $_.FullName -notmatch $PESSOAL } | Select-Object -First 40)) {
      $k = 'tool_' + $f.FullName
      $sig = [string]$f.Length + '@' + $f.LastWriteTime.ToString('o')
      if ($mem[$k] -eq $sig) { continue }
      $mem[$k] = $sig
      try {
        $share = [IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete
        $fs = [IO.File]::Open($f.FullName, [IO.FileMode]::Open, [IO.FileAccess]::Read, $share)
        $tam = [int][Math]::Min(61440, $fs.Length); $buf = New-Object byte[] $tam; [void]$fs.Read($buf, 0, $tam); $fs.Close()
        $bin = 0; foreach ($b in $buf) { if ($b -eq 0) { $bin++ } }
        if ($bin -gt ($tam / 20)) {
          $hex = (@($buf[0..([Math]::Min(255, $tam - 1))] | ForEach-Object { $_.ToString('x2') }) -join '')
          Evento 'nc_ferramenta' ($f.FullName + ' | ' + $f.Length + ' b | binario, inicio hex: ' + $hex)
        } else {
          $enc = [Text.Encoding]::Default; if ($buf.Length -ge 2 -and $buf[0] -eq 0xFF -and $buf[1] -eq 0xFE) { $enc = [Text.Encoding]::Unicode }
          $txt = $enc.GetString($buf) -replace '[\r\n]+', ' / '
          $parte = 1
          for ($i = 0; $i -lt $txt.Length; $i += 1300) {
            Evento 'nc_ferramenta' ($f.FullName + ' [' + $parte + '] :: ' + $txt.Substring($i, [Math]::Min(1300, $txt.Length - $i)))
            $parte++
          }
        }
      } catch { Evento 'nc_ferramenta' ($f.FullName + ' | nao abriu: ' + $_) }
    }
  }
  Etapa 'nc banco'
  # BANCO DE DADOS da maquina (Matt: "a maquina tem um banco de dados sobre isso"):
  # copia os arquivos de banco do NcStudio (.db/.sqlite/.db3/.mdb/.accdb/.sdb, ate
  # 512 KB) em pedacos base64 quando mudam -> remontados e abertos fora da maquina.
  $nDb = 0
  foreach ($raiz in $PASTAS_NC) {
    if (-not (Test-Path $raiz) -or $nDb -ge 8) { continue }
    foreach ($f in @(Get-ChildItem $raiz -Recurse -File -Force -ErrorAction SilentlyContinue | Where-Object { $_.Extension -match '(?i)^\.(db|sqlite|sqlite3|db3|mdb|accdb|sdb)$' -and $_.Length -gt 0 -and $_.Length -le 512KB -and $_.FullName -notmatch $IGNORA_RUIDO -and $_.FullName -notmatch $PESSOAL -and $_.FullName -match '(?i)Weihong|NcStudio|Naiky|Machine|Ncfiles|NcCloud\\TIMELINE' } | Select-Object -First 8)) {
      if ($nDb -ge 8) { break }
      $k = 'db_' + $f.FullName
      $sig = [string]$f.Length + '@' + $f.LastWriteTime.ToString('o')
      if ($mem[$k] -eq $sig) { continue }
      try {
        $share = [IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete
        $fs = [IO.File]::Open($f.FullName, [IO.FileMode]::Open, [IO.FileAccess]::Read, $share)
        $buf = New-Object byte[] $fs.Length; [void]$fs.Read($buf, 0, $buf.Length); $fs.Close()
        $b64 = [Convert]::ToBase64String($buf)
        $tot = [int][Math]::Ceiling($b64.Length / 1300)
        $id = [Guid]::NewGuid().ToString('N').Substring(0, 8)
        for ($i = 0; $i -lt $tot; $i++) {
          Evento 'nc_db' ($id + '|' + ($i + 1) + '/' + $tot + '|' + $f.FullName + '|' + $b64.Substring($i * 1300, [Math]::Min(1300, $b64.Length - $i * 1300)))
        }
        $mem[$k] = $sig; $nDb++
      } catch { Evento 'nc_db' ('erro|' + $f.FullName + '|' + $_) }
    }
  }
  # 07/12 (.4): ncstudio.dyn (estado/contadores do NcStudio, ~60 KB) muda a cada 2-3 min
  # com a maquina ligada. Copia no maximo a cada 15 min, so quando mudou.
  $dyn = 'D:\Weihong\NcStudio\ActiveConfig\ncstudio.dyn'
  $dynUlt = [datetime]::MinValue; if ($mem['dyn_em']) { try { $dynUlt = [datetime]::Parse($mem['dyn_em'], $inv) } catch {} }
  if ((Test-Path $dyn) -and ((Agora) - $dynUlt).TotalMinutes -ge 15) {
    $fd = Get-Item $dyn -Force
    $sig = [string]$fd.Length + '@' + $fd.LastWriteTime.ToString('o')
    if ($fd.Length -le 512KB -and $mem['dyn_sig'] -ne $sig) {
      try {
        $share = [IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete
        $fs = [IO.File]::Open($dyn, [IO.FileMode]::Open, [IO.FileAccess]::Read, $share)
        $buf = New-Object byte[] $fs.Length; [void]$fs.Read($buf, 0, $buf.Length); $fs.Close()
        $b64 = [Convert]::ToBase64String($buf)
        $tot = [int][Math]::Ceiling($b64.Length / 1300)
        $id = [Guid]::NewGuid().ToString('N').Substring(0, 8)
        for ($i = 0; $i -lt $tot; $i++) {
          Evento 'nc_db' ($id + '|' + ($i + 1) + '/' + $tot + '|' + $dyn + '|' + $b64.Substring($i * 1300, [Math]::Min(1300, $b64.Length - $i * 1300)))
        }
        $mem['dyn_sig'] = $sig; $mem['dyn_em'] = (Agora).ToString('o')
      } catch { Evento 'nc_db' ('erro|' + $dyn + '|' + $_) }
    }
  }
  Etapa 'nc arvore'
  # arvore do NcStudio (nomes, tamanho e data) - so na 1a vez desta versao
  if (-not $mem['nc_arvore_' + $VERSAO]) {
    foreach ($raiz in $PASTAS_NC) {
      if (-not (Test-Path $raiz)) { continue }
      $lst = @(Get-ChildItem $raiz -Recurse -File -Force -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch $IGNORA_RUIDO -and $_.FullName -notmatch $PESSOAL -and $_.Extension -notmatch '(?i)^\.(dll|exe|png|bmp|jpg|ico|qm|pak|ttf|cur|gif)$' } |
        Sort-Object LastWriteTime -Descending | Select-Object -First 120 | ForEach-Object { $_.FullName.Substring($raiz.Length) + ' (' + $_.Length + ' b, ' + $_.LastWriteTime.ToString('yyyy-MM-dd HH:mm') + ')' })
      Pedacos 'nc_arvore' ('arquivos de ' + $raiz + ' (mais novos primeiro, sem dll/exe/imagem)') $lst
    }
    $mem['nc_arvore_' + $VERSAO] = '1'
  }
}

# 07/12: a 05.1 caiu 3 vezes sem deixar rastro. Cada etapa pesada grava 'etapa' no
# arquivo da fila antes de comecar (vai pro banco na rodada seguinte, mesmo se cair).
function Etapa([string]$nome) { if ($mem['etapas_ok'] -ne $VERSAO) { Evento 'etapa' ($nome + ' (inicio)') } }

function Lento {
  $agora = Agora
  $ultInv = [datetime]::MinValue
  if ($mem['inventario_em']) { try { $ultInv = [datetime]::Parse($mem['inventario_em'], $inv) } catch {} }
  if (($agora - $ultInv).TotalHours -ge 6) { try { Inventario } catch { [void]$script:erros.Add('inventario: ' + $_) } }
  Etapa 'pendrive'; try { Pendrive } catch { [void]$script:erros.Add('pendrive: ' + $_); Evento 'erro' ('pendrive: ' + $_) }
  Etapa 'ban no pc'; try { BanNoPC } catch { [void]$script:erros.Add('ban no pc: ' + $_); Evento 'erro' ('ban no pc: ' + $_) }
  Etapa 'ncstudio'; try { InvestigaNc } catch { [void]$script:erros.Add('ncstudio: ' + $_); Evento 'erro' ('ncstudio: ' + $_) }
  Etapa 'processos'
  $procs = Processos
  $sig = (@($procs | ForEach-Object { $_.Name + '=' + $_.ExecutablePath } | Sort-Object -Unique) -join ' | ')
  if ($mem['procs'] -ne $sig) { Pedacos 'processos' 'programas abertos (fora do Windows)' (@($sig -split ' \| ')); $mem['procs'] = $sig }
  foreach ($pr in $procs) {
    $cl = [string]$pr.CommandLine
    $k = 'cmd_' + $pr.Name
    if ($pr.Name -match $IGNORA_RUIDO) { continue }
    if ($cl -and $mem[$k] -ne $cl) { Evento 'comando' ($pr.Name + ' :: ' + $cl); $mem[$k] = $cl }
  }
  $pastas = PastasVigiar $procs
  # varredura das pastas a cada 90 s (nao 30): menos disco no PC da maquina; nada se perde (olha desde a ultima)
  $detUlt = [datetime]::MinValue; if ($mem['det_em']) { try { $detUlt = [datetime]::Parse($mem['det_em'], $inv) } catch {} }
  if (($agora - $detUlt).TotalSeconds -ge 85) { $mem['det_em'] = $agora.ToString('o'); try { Detetive $pastas } catch { [void]$script:erros.Add('detetive: ' + $_) } }

  $impHoje = 0
  try { $impHoje = @(Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-PrintService/Operational'; Id = 307; StartTime = $agora.Date } -ErrorAction Stop).Count } catch {}

  if ((Test-Path $evFile) -and ((Get-Item $evFile).Length -gt $MAXEV)) {
    $l = Get-Content $evFile
    $manter = [int]($l.Count * 0.6)
    Set-Content -Path $evFile -Value (@($l[0]) + $l[($l.Count - $manter)..($l.Count - 1)]) -Encoding UTF8
  }
  $estado = [ordered]@{
    atualizado_em     = $agora.ToString('yyyy-MM-dd HH:mm:ss')
    atualizado_em_iso = ([DateTimeOffset]$agora).ToString('o')
    versao_monitor    = $VERSAO
    computador        = $env:COMPUTERNAME
    programas_abertos = @($procs | ForEach-Object { $_.Name + ' = ' + $_.ExecutablePath } | Sort-Object -Unique)
    pastas_vigiadas   = $pastas
    pastas_com_ban    = $mem['ban_pastas']
    inventario_em     = $mem['inventario_em']
    etiquetas_hoje    = $impHoje
    erros             = @($script:erros)
  }
  $mem['etapas_ok'] = $VERSAO
  $estado | ConvertTo-Json -Depth 4 | Set-Content -Path (Join-Path $dados 'estado.json') -Encoding UTF8
  return $estado
}

# ---------- manda pro banco: fila.csv + estado (se tiver) -> RPC machine_ingest ----------
function Envia($estado) {
  try {
    $historico = -not $mem['enviou_historico']
    $linhas = @()
    if ($historico) {
      if (Test-Path $evFile) { $linhas = @(Get-Content $evFile -Encoding UTF8 | Select-Object -Skip 1) }
    } elseif (Test-Path $filaFile) {
      $linhas = @(Get-Content $filaFile -Encoding UTF8)
    }
    $nLidas = $script:novosFila
    $evs = New-Object System.Collections.ArrayList
    foreach ($l in $linhas) {
      if (-not $l -or $l.Trim() -eq '' -or $l -like 'data_hora;*') { continue }
      $c = $l.Split(';', 3)
      if ($c.Count -lt 2) { continue }
      try { $dt = [datetime]::Parse($c[0], $inv) } catch { continue }
      $det = ''; if ($c.Count -ge 3) { $det = $c[2] }
      [void]$evs.Add([ordered]@{ t = ([DateTimeOffset]$dt).ToString('o'); tipo = $c[1]; det = $det })
    }
    if ($evs.Count -eq 0 -and -not $estado) { return }
    $url = $SB_URL + '/rest/v1/rpc/machine_ingest'
    $hdr = @{ apikey = $SB_KEY }
    $novos = 0; $i = 0
    do {
      $lote = @()
      if ($evs.Count -gt 0) { $fimL = [Math]::Min($i + 500, $evs.Count) - 1; $lote = @($evs[$i..$fimL]) }
      $corpo = @{ p_machine = $MAQ; p_key = $MAQ_KEY; p_estado = $estado; p_eventos = $lote }
      $json = $corpo | ConvertTo-Json -Depth 6 -Compress
      $r = Invoke-RestMethod -Method Post -Uri $url -Headers $hdr -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($json)) -TimeoutSec 20
      if ($r.eventos_novos) { $novos += [int]$r.eventos_novos }
      $i += 500
    } while ($i -lt $evs.Count)
    # so apaga a fila se ninguem escreveu nela durante o envio
    if ($script:novosFila -eq $nLidas -and (Test-Path $filaFile)) { Remove-Item $filaFile -Force; $script:novosFila = 0 }
    $mem['enviou_historico'] = '1'
    $mem['envio_ultimo'] = Ts (Agora)
    $script:envio = 'ok: ' + $evs.Count + ' evento(s) enviados, ' + $novos + ' novo(s) no banco'
  } catch {
    $script:envio = 'ERRO: ' + $_
    if ($script:erros.Count -lt 20) { [void]$script:erros.Add('envio banco: ' + $_) }
  }
}

# ---------- RECEBE OS .BAN DO ERP (23/12, fila da migration 422 com machine = furadeira) ----------
# Mesma pasta que o operador ja usa. Reenvio ATUALIZA a pasta: arquivo igual fica, diferente
# e trocado (o antigo vai pra C:\LegnoMonitor\ban_antigos), SEM-CODIGO velho sai pra la tambem.
# Nada mais da pasta e apagado.
$DESK_BAN = 'D:\Nc65\Desktop'
$DESTINO_BAN = Join-Path $DESK_BAN 'FURACOES'
$ANTIGOS_BAN = Join-Path $base 'ban_antigos'
$script:proxBan = Get-Date
function Rpc([string]$fn, $corpo, [int]$tempo) {
  if (-not $tempo) { $tempo = 20 }
  $json = $corpo | ConvertTo-Json -Depth 6 -Compress
  # guarda e SO DEPOIS devolve: no PowerShell 5.1 a lista viria como UM item so
  $resp = Invoke-RestMethod -Method Post -Uri ($SB_URL + '/rest/v1/rpc/' + $fn) -Headers @{ apikey = $SB_KEY } -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($json)) -TimeoutSec $tempo -ErrorAction Stop
  return $resp
}
# conteudo sem a hora de geracao (muda a cada calculo, os furos nao)
function SemHora($by) { return ([Text.Encoding]::UTF8.GetString([byte[]]$by) -replace 'Time="[^"]*"', '') }
function GravaBan([string]$jobId, [string]$pasta) {
  if ($pasta -notmatch '^furacao_[A-Za-z0-9_-]+$') { throw ('nome de pasta estranho: ' + $pasta) }
  if (-not (Test-Path $DESK_BAN)) { throw ('nao achei ' + $DESK_BAN) }
  $arqs = @(Rpc 'machine_job_files_get' @{ p_machine = $MAQ; p_key = $MAQ_KEY; p_job = $jobId } 120)
  if ($arqs.Count -eq 0 -or -not $arqs[0]) { throw 'envio sem arquivos' }
  # confere tudo ANTES de tocar na pasta
  $nov = @{}
  foreach ($a in $arqs) {
    $fn = [string]$a.name
    if ($fn -notmatch '^[A-Za-z0-9_-]+\.ban$') { throw ('arquivo estranho: ' + $fn) }
    $by = [Convert]::FromBase64String([string]$a.b64)
    if ($by.Length -lt 20) { throw ('arquivo vazio: ' + $fn) }
    $nov[$fn] = $by
  }
  $final = Join-Path $DESTINO_BAN $pasta
  $guarda = Join-Path $ANTIGOS_BAN ($pasta + '\' + (Agora).ToString('yyyyMMdd_HHmmss'))
  New-Item -ItemType Directory -Force -Path $final -ErrorAction Stop | Out-Null
  foreach ($v in @(Get-ChildItem $final -File -Filter 'SEM-CODIGO_*.ban')) {
    if (-not $nov.ContainsKey($v.Name)) { New-Item -ItemType Directory -Force -Path $guarda | Out-Null; Move-Item $v.FullName (Join-Path $guarda $v.Name) -Force -ErrorAction Stop }
  }
  $novos = 0; $troc = 0; $iguais = @{}
  foreach ($fn in @($nov.Keys)) {
    $d = Join-Path $final $fn
    if (Test-Path $d) {
      if ((SemHora ([IO.File]::ReadAllBytes($d))) -ceq (SemHora $nov[$fn])) { $iguais[$fn] = 1; continue }
      New-Item -ItemType Directory -Force -Path $guarda | Out-Null
      Copy-Item $d (Join-Path $guarda $fn) -Force -ErrorAction Stop
      $troc++
    } else { $novos++ }
    [IO.File]::WriteAllBytes($d, $nov[$fn])
  }
  foreach ($fn in @($nov.Keys)) { if ($iguais[$fn]) { continue }; if ((Get-Item (Join-Path $final $fn) -ErrorAction Stop).Length -ne $nov[$fn].Length) { throw ('gravou errado: ' + $fn) } }
  return ([string]$nov.Count + ' .ban (' + $novos + ' novos, ' + $troc + ' trocados)')
}
function RecebeBan {
  if ((Agora) -lt $script:proxBan) { return }
  $script:proxBan = (Agora).AddSeconds(10)
  try { $pend = Rpc 'machine_jobs_pending' @{ p_machine = $MAQ; p_key = $MAQ_KEY } } catch { return }
  foreach ($j in @($pend)) {
    if (-not $j -or -not $j.id) { continue }
    $ok = $false; $det = ''; $final = Join-Path $DESTINO_BAN ([string]$j.folder)
    try {
      $det = GravaBan ([string]$j.id) ([string]$j.folder); $ok = $true
      Evento 'pasta' ('recebeu ' + $j.folder + ': ' + $det)
    } catch {
      $det = 'monitor: ' + $_
      if ($script:erros.Count -lt 20) { [void]$script:erros.Add('ban: ' + $_) }
    }
    try { [void](Rpc 'machine_job_done' @{ p_machine = $MAQ; p_key = $MAQ_KEY; p_job = $j.id; p_ok = $ok; p_path = $final; p_detail = $det }) } catch {}
  }
}

# ---------- PECA FURADA (23/12): D:\Weihong\SQLiteDB\ProcessStatistic.db3 ----------
# O NcStudio acrescenta 1 linha em ProcessData ~2 s depois de cada peca (BarCode = PC-xxxxxx,
# Status Done | Machining exception = parou no meio, StartTime, EndTime, HoleCount). Evento
# 'furo' = codigo|status|inicio|fim|furos. Le so as ULTIMAS paginas do arquivo (formato SQLite,
# leitura compartilhada, sem biblioteca e sem copiar os 5 MB). Nunca escreve nele.
$FURO_DB = 'D:\Weihong\SQLiteDB\ProcessStatistic.db3'
$FURO_HISTORICO = 1500   # linhas antigas na 1a leitura
function U16($b, [int]$o) { return ([int]$b[$o] * 256 + [int]$b[$o + 1]) }
function U32($b, [int]$o) { return ([long]$b[$o] * 16777216 + [long]$b[$o + 1] * 65536 + [long]$b[$o + 2] * 256 + [long]$b[$o + 3]) }
function VarInt($b, [int]$o) {   # devolve valor, proxima posicao
  $v = [long]0
  for ($i = 0; $i -lt 8; $i++) { $x = [int]$b[$o + $i]; $v = $v * 128 + ($x -band 127); if ($x -lt 128) { return @($v, ($o + $i + 1)) } }
  return @(($v * 256 + [int]$b[$o + 8]), ($o + 9))
}
function LePagina([long]$n) {
  $buf = New-Object byte[] $script:fuPs
  [void]$script:fuFs.Seek(($n - 1) * $script:fuPs, [IO.SeekOrigin]::Begin)
  $li = 0; while ($li -lt $buf.Length) { $q = $script:fuFs.Read($buf, $li, $buf.Length - $li); if ($q -le 0) { throw 'arquivo cortado' }; $li += $q }
  return , $buf
}
function LinhaDb($b, [int]$o) {   # celula de folha -> id + colunas (texto/numero), sem paginas de sobra
  $r = VarInt $b $o; $tam = $r[0]; $r = VarInt $b $r[1]; $id = $r[0]; $ini = $r[1]
  if ($tam -gt ($script:fuPs - 35)) { return $null }
  $r = VarInt $b $ini; $fimH = $ini + $r[0]; $h = $r[1]; $d = $fimH; $cols = New-Object System.Collections.ArrayList
  while ($h -lt $fimH) {
    $r = VarInt $b $h; $t = $r[0]; $h = $r[1]; $n = 0; $v = $null
    if ($t -ge 13 -and ($t % 2) -eq 1) { $n = [int](($t - 13) / 2); $v = [Text.Encoding]::UTF8.GetString($b, $d, $n) }
    elseif ($t -ge 12) { $n = [int](($t - 12) / 2) }
    elseif ($t -ge 1 -and $t -le 6) { $n = @(0, 1, 2, 3, 4, 6, 8)[$t]; $v = [long]0; for ($i = 0; $i -lt $n; $i++) { $v = $v * 256 + [int]$b[$d + $i] } }
    elseif ($t -eq 7) { $n = 8 } elseif ($t -eq 8) { $v = 0 } elseif ($t -eq 9) { $v = 1 }
    [void]$cols.Add($v); $d += $n
  }
  return @{ id = $id; c = $cols }
}
# anda a arvore da direita pra esquerda juntando linhas com id > $desde (ate $max)
function JuntaLinhas([long]$pg, [long]$desde, [int]$max, $saida, [int]$nivel) {
  if ($nivel -gt 12) { throw 'arvore funda demais' }
  $b = LePagina $pg; $tipo = [int]$b[0]; $n = U16 $b 3
  if ($tipo -eq 13) {
    for ($i = $n - 1; $i -ge 0; $i--) {
      $l = LinhaDb $b (U16 $b (8 + 2 * $i)); if (-not $l) { continue }
      if ($l.id -le $desde -or $saida.Count -ge $max) { return $false }
      [void]$saida.Add($l)
    }
    return $true
  }
  if ($tipo -ne 5) { throw ('pagina estranha ' + $tipo) }
  if (-not (JuntaLinhas (U32 $b 8) $desde $max $saida ($nivel + 1))) { return $false }
  for ($i = $n - 1; $i -ge 0; $i--) { if (-not (JuntaLinhas (U32 $b (U16 $b (12 + 2 * $i))) $desde $max $saida ($nivel + 1))) { return $false } }
  return $true
}
function PecasFuradas {
  if (-not (Test-Path $FURO_DB)) { return }
  $fi = Get-Item $FURO_DB -Force; $sig = [string]$fi.Length + '@' + $fi.LastWriteTime.ToString('o')
  if ($mem['furo_sig'] -eq $sig) { return }
  if (((Agora) - $fi.LastWriteTime).TotalMilliseconds -lt 700) { return }   # deixa o NcStudio terminar de gravar
  try {
    $share = [IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete
    $script:fuFs = [IO.File]::Open($FURO_DB, [IO.FileMode]::Open, [IO.FileAccess]::Read, $share)
    try {
      $script:fuPs = 512; $cab = LePagina 1
      if ([Text.Encoding]::ASCII.GetString($cab, 0, 15) -ne 'SQLite format 3') { throw 'nao e SQLite' }
      $script:fuPs = U16 $cab 16; if ($script:fuPs -eq 1) { $script:fuPs = 65536 }
      if (([int]$cab[56] * 0 + (U32 $cab 56)) -ne 1) { throw 'texto do banco nao e UTF-8' }
      $p1 = LePagina 1; $raiz = 0
      if ([int]$p1[100] -ne 13) { throw 'indice do banco mudou de formato' }
      for ($i = 0; $i -lt (U16 $p1 103); $i++) { $l = LinhaDb $p1 (U16 $p1 (108 + 2 * $i)); if ($l -and $l.c[0] -eq 'table' -and $l.c[1] -eq 'ProcessData') { $raiz = [long]$l.c[3] } }
      if (-not $raiz) { throw 'tabela ProcessData nao achada' }
      $ult = [long]0; if ($mem['furo_ult']) { $ult = [long]$mem['furo_ult'] }
      $linhas = New-Object System.Collections.ArrayList
      [void](JuntaLinhas $raiz $ult $(if ($ult) { 5000 } else { $FURO_HISTORICO }) $linhas 0)
    } finally { $script:fuFs.Close() }
    for ($i = $linhas.Count - 1; $i -ge 0; $i--) {
      $c = $linhas[$i].c   # 0 ID, 1 BarCode, 2 Status, 3 Name, 4-6 medidas, 7 StartTime, 8 EndTime, 9 Recent, 10 HoleCount
      if (-not $c[8]) { break }   # ainda sem fim: volta nela na proxima
      $fim = [datetime]::Parse($c[8], $inv); $st = [string]$c[2]
      if ($st -eq [string][char]0x5DF2 + [char]0x5B8C + [char]0x6210) { $st = 'Done' }
      Evento 'furo' ((([string]$c[1]) -replace '\|', ' ').Trim() + '|' + $st + '|' + $c[7] + '|' + $c[8] + '|' + $c[10]) (Ts $fim)
      $mem['furo_ult'] = $linhas[$i].id
    }
    $mem['furo_sig'] = $sig
  } catch { if ($script:erros.Count -lt 20) { [void]$script:erros.Add('furadas: ' + $_) } }
}

# ---------- laco: rapido a cada 2 s, lento a cada 30 s, sai em ~2 min ----------
$inicio = Agora
$proxLento = $inicio
while (((Agora) - $inicio).TotalSeconds -lt $DURACAO_S) {
  $t0 = Agora
  $antes = $script:novosFila
  LeImpressao
  RecebeBan
  PecasFuradas
  $estado = $null
  if ($t0 -ge $proxLento) { $estado = Lento; $proxLento = $t0.AddSeconds($LENTO_S) }
  if ($estado -or $script:novosFila -gt $antes -or ((Test-Path $filaFile) -and $script:envio -like 'ERRO*' -and $estado)) { Envia $estado }
  if ($estado) {
    SalvaMem
    @('ultima rodada: ' + (Ts (Agora)), 'versao: ' + $VERSAO, 'banco: ' + $script:envio) + @($script:erros) | Set-Content -Path $logFile -Encoding UTF8
    $script:erros.Clear()
  } elseif ($script:novosFila -ne $antes) { SalvaMem }
  $gasto = ((Agora) - $t0).TotalMilliseconds
  $espera = [int]($RAPIDO_S * 1000 - $gasto)
  if ($espera -gt 50) { Start-Sleep -Milliseconds $espera }
}
SalvaMem
exit 0
