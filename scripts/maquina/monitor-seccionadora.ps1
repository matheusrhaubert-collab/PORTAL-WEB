# Monitor da seccionadora - Legno. Rodado pelo vigia (C:\LegnoMonitor\vigia.ps1).
# So le arquivos do PanelSaw e o registro de impressao. Nao mexe no corte nem no CLP.
# Roda ~2 min e sai (o vigia abre de novo na hora). A cada 2 s olha impressora e
# contadores e manda pro banco NA HORA o que mudou; a cada 30 s manda o estado completo.
# Esta versao chega sozinha pela migration 369 (admin_publish_machine_software).
$VERSAO = '2026-12-23.4 impressora'
$ErrorActionPreference = 'SilentlyContinue'
$base  = 'C:\LegnoMonitor'
$dados = Join-Path $base 'dados'
$ult   = Join-Path $dados 'ultimo'
New-Item -ItemType Directory -Force -Path $ult | Out-Null
$evFile   = Join-Path $dados 'eventos.csv'
$filaFile = Join-Path $dados 'fila.csv'   # eventos ainda nao enviados pro banco
$memFile  = Join-Path $base 'memoria.json'
$logFile  = Join-Path $base 'monitor.log'
$ps    = 'D:\PanelSaw'
$MAXEV = 5MB
$SB_URL  = 'https://xkgffjxihauzzoccnaoe.supabase.co'
$SB_KEY  = 'sb_publishable_IXISqOY8SeFIXDebmz2DHg_fNsBUDjC'
$MAQ     = 'seccionadora'
$MAQ_KEY = 'b06d70aaf69dd3920327e0e59e50d875138670d671cb0fa3'
$DURACAO_S = 120
$RAPIDO_S  = 2
$LENTO_S   = 30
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

# ---------- copia um arquivo so se mudou ----------
function CopiaSeMudou([string]$src, [string]$nome) {
  if (-not (Test-Path $src)) { return $null }
  $fi  = Get-Item $src
  $sig = '' + $fi.Length + '_' + $fi.LastWriteTimeUtc.Ticks
  $k   = 'sig_' + $nome
  $dst = Join-Path $ult $nome
  if (($mem[$k] -eq $sig) -and (Test-Path $dst)) { return $false }
  $in = $null; $out = $null
  try {
    $share = [IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete
    $in  = [IO.File]::Open($src, [IO.FileMode]::Open, [IO.FileAccess]::Read, $share)
    $out = [IO.File]::Create($dst + '.tmp')
    $in.CopyTo($out)
    $out.Close(); $in.Close()
    Move-Item ($dst + '.tmp') $dst -Force
    $mem[$k] = $sig
    return $true
  } catch {
    if ($out) { $out.Close() }; if ($in) { $in.Close() }
    [void]$script:erros.Add('copia ' + $nome + ': ' + $_)
    return $null
  }
}

# ---------- SawConfig.xml: contadores (so le quando o arquivo muda) ----------
$script:contadores = @{}
$script:cfgSig = ''
function LeContadores {
  $cfg = $mem['cfg_path']
  if (-not $cfg -or -not (Test-Path $cfg)) {
    $f = Get-ChildItem $ps -Recurse -Filter 'SawConfig.xml' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if ($f) { $cfg = $f.FullName; $mem['cfg_path'] = $cfg }
  }
  if (-not $cfg -or -not (Test-Path $cfg)) { return }
  $fi = Get-Item $cfg
  $sig = '' + $fi.Length + '_' + $fi.LastWriteTimeUtc.Ticks
  if ($sig -eq $script:cfgSig -and $script:contadores.Count -gt 0) { return }
  $script:cfgSig = $sig
  $novo = @{}
  try {
    $share = [IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete
    $fs = [IO.File]::Open($cfg, [IO.FileMode]::Open, [IO.FileAccess]::Read, $share)
    $sr = New-Object IO.StreamReader($fs); $txt = $sr.ReadToEnd(); $sr.Close(); $fs.Close()
    $x = New-Object Xml.XmlDocument; $x.LoadXml($txt)
    foreach ($n in $x.SelectNodes('//*')) {
      if ($n.ChildNodes.Count -eq 1 -and $n.FirstChild.NodeType -eq 'Text') {
        $t = $n.InnerText.Trim()
        if ($t -match '^-?\d+([.,]\d+)?$') { $k = $n.Name; $i = 2; while ($novo.ContainsKey($k)) { $k = $n.Name + '#' + $i; $i++ }; $novo[$k] = $t }
      }
      foreach ($a in $n.Attributes) {
        if ($a.Value -match '^-?\d+([.,]\d+)?$') { $k = $n.Name + '@' + $a.Name; $i = 2; while ($novo.ContainsKey($k)) { $k = $n.Name + '@' + $a.Name + '#' + $i; $i++ }; $novo[$k] = $a.Value }
      }
    }
  } catch { $script:cfgSig = ''; return }   # arquivo no meio da gravacao: tenta de novo em 2 s
  if ($novo.Count -eq 0) { $script:cfgSig = ''; return }
  # plano carregado no PanelSaw agora (texto, nao numero) - 01/12
  try {
    $lif = $x.SelectSingleNode('//LastImportFileName')
    if ($lif -and $lif.InnerText.Trim()) {
      $script:planoAtual = $lif.InnerText.Trim()
      if ($mem['plano_atual'] -ne $script:planoAtual) { Evento 'plano_atual' $script:planoAtual; $mem['plano_atual'] = $script:planoAtual }
    }
  } catch {}
  $antes = @{}
  if ($mem['cfg_vals']) { foreach ($par in ($mem['cfg_vals'] -split '\|')) { $q = $par.IndexOf('='); if ($q -gt 0) { $antes[$par.Substring(0, $q)] = $par.Substring($q + 1) } } }
  if ($antes.Count -gt 0) {
    $dif = @()
    foreach ($k in ($novo.Keys | Sort-Object)) { if ($antes[$k] -ne $novo[$k]) { $dif += ($k + ': ' + $antes[$k] + ' -> ' + $novo[$k]) } }
    if ($dif.Count -gt 0) { Evento 'contador' ($dif -join ', ') }
  }
  $mem['cfg_vals'] = (($novo.Keys | Sort-Object | ForEach-Object { $_ + '=' + $novo[$_] }) -join '|')
  $script:contadores = $novo
}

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

# ---------- O QUE O PANELSAW ESTA CORTANDO (01/12, versao .4) ----------
# Descoberto nos arquivos da maquina (pasta seccionadora no projeto):
#  - Temp\LastMachinHistory.xml: chapa (panelId) e tira (midBoardId) em corte, e quais
#    cortes da tira ja foram feitos (machinedList) - muda a cada tira.
#  - Temp\EditBoard.xml / EditBoardQuick.xml: chapa e medida do CORTE MANUAL (provavel).
#  - Temp\CurrentTime.txt: relogio do PanelSaw (programa vivo).
# Le so quando o arquivo muda. Nada aqui escreve em pasta da maquina.
$script:maquina = [ordered]@{}
$script:planoAtual = $null
function LeTexto([string]$f) {
  $share = [IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete
  $fs = [IO.File]::Open($f, [IO.FileMode]::Open, [IO.FileAccess]::Read, $share)
  $sr = New-Object IO.StreamReader($fs, $true); $t = $sr.ReadToEnd(); $sr.Close(); $fs.Close()
  return $t
}
function MudouArq([string]$f, [string]$k) {
  if (-not (Test-Path $f)) { return $false }
  $fi = Get-Item $f
  $sig = '' + $fi.Length + '_' + $fi.LastWriteTimeUtc.Ticks
  if ($script:sigs[$k] -eq $sig) { return $false }
  $script:sigs[$k] = $sig
  return $true
}
$script:sigs = @{}
function LeMaquina {
  # chapa / tira em corte
  $h = Join-Path $ps 'Temp\LastMachinHistory.xml'
  if (MudouArq $h 'hist') {
    try {
      $x = New-Object Xml.XmlDocument; $x.LoadXml((LeTexto $h))
      $todos = $x.SelectNodes('//CurrentMachiningMiddleBoard')
      if ($todos.Count -gt 0) {
        $c = $todos.Item($todos.Count - 1)
        $pn = $c.SelectSingleNode('.//panelSignList/MachiningPanelSign/panel')
        $chapa = if ($pn) { $pn.SelectSingleNode('panelId').InnerText } else { '' }
        $pode  = if ($pn) { $pn.SelectSingleNode('panelIdCanWork').InnerText } else { '' }
        $nmaq  = if ($pn) { $pn.SelectSingleNode('machiningNum').InnerText } else { '' }
        $tiraN = $c.SelectSingleNode('.//MachiningMidBoardList/MachiningMiddleBoard/waitBoard/midBoardId')
        $tira  = if ($tiraN) { $tiraN.InnerText } else { '' }
        $feitos = @($c.SelectNodes('.//machinedList/boolean') | Where-Object { $_.InnerText -eq 'true' }).Count
        $total  = @($c.SelectNodes('.//machinedList/boolean')).Count
        $atual  = @($c.SelectNodes('.//currentList/boolean') | ForEach-Object { if ($_.InnerText -eq 'true') { '1' } else { '0' } }) -join ''
        $rot = $c.SelectSingleNode('.//MachiningMidBoardList/MachiningMiddleBoard/Rotate')
        $script:maquina['chapa'] = $chapa
        $script:maquina['tira'] = $tira
        $script:maquina['cortes_feitos'] = $feitos
        $script:maquina['cortes_total'] = $total
        $script:maquina['chapa_pode'] = $pode
        $script:maquina['n_maquinacao'] = $nmaq
        $script:maquina['etapas_hist'] = $todos.Count
        $det = 'chapa=' + $chapa + ' | tira=' + $tira + ' | feitos=' + $feitos + '/' + $total + ' | atual=' + $atual + ' | pode=' + $pode + ' | n=' + $nmaq + ' | girada=' + $(if ($rot) { $rot.InnerText } else { '' }) + ' | etapas=' + $todos.Count
        if ($mem['maq_det'] -ne $det) { Evento 'corte' $det; $mem['maq_det'] = $det }
      }
    } catch { $script:sigs['hist'] = '' }   # no meio da gravacao: tenta de novo em 2 s
  }
  # corte manual (provavel) - EditBoard.xml e EditBoardQuick.xml
  foreach ($nm in 'EditBoard.xml', 'EditBoardQuick.xml') {
    $f = Join-Path $ps ('Temp\' + $nm)
    $k = 'eb_' + $nm
    $novoArq = MudouArq $f $k
    if (-not $novoArq) { continue }
    if (-not $mem[$k]) { $mem[$k] = '1'; continue }   # 1a vez so marca
    try {
      $x = New-Object Xml.XmlDocument; $x.LoadXml((LeTexto $f))
      $pnl = $x.DocumentElement.FirstChild
      while ($pnl -and $pnl.NodeType -ne 'Element') { $pnl = $pnl.NextSibling }
      $cortes = @($x.SelectNodes('//part') | ForEach-Object { $_.GetAttribute('cut') }) -join ','
      $det = $nm + ' | chapa ' + $pnl.GetAttribute('l') + ' x ' + $pnl.GetAttribute('w') + ' | esp ' + $pnl.GetAttribute('thickness') + ' | qtd ' + $pnl.GetAttribute('num') + ' | material ' + $pnl.GetAttribute('material') + ' | cortes ' + $cortes
      Evento 'corte_manual' $det (Ts (Get-Item $f).LastWriteTime)
    } catch { $script:sigs[$k] = '' }
  }
  # corte simples (02/12) - Data\SimpleCut\1 e 2: comprimentos e quantidades (INI)
  foreach ($nm in '1', '2') {
    $f = Join-Path $ps ('Data\SimpleCut\' + $nm)
    $k = 'sc_' + $nm
    if (-not (MudouArq $f $k)) { continue }
    if (-not $mem[$k]) { $mem[$k] = '1'; continue }   # 1a vez so marca
    try {
      $t = LeTexto $f
      $ls = @{}; $qs = @{}; $mat = @{}
      $sec = ''
      foreach ($ln in ($t -split "`r?`n")) {
        $ln = $ln.Trim()
        if ($ln -match '^\[(.+)\]$') { $sec = $Matches[1]; continue }
        if ($ln -match '^([A-Za-z]+)(\d*)=(.*)$') {
          if ($sec -eq 'Length') { $ls[$Matches[2]] = $Matches[3] }
          elseif ($sec -eq 'Quantity') { $qs[$Matches[2]] = $Matches[3] }
          elseif ($sec -eq 'Material') { $mat[$Matches[1]] = $Matches[3] }
        }
      }
      $itens = @()
      foreach ($i in 1..10) {
        $l = 0.0; $q = 0
        [void][double]::TryParse([string]$ls["$i"], [Globalization.NumberStyles]::Any, [Globalization.CultureInfo]::InvariantCulture, [ref]$l)
        [void][int]::TryParse([string]$qs["$i"], [ref]$q)
        if ($l -gt 0 -and $q -gt 0) { $itens += ('' + $l + ' x ' + $q) }
      }
      $det = 'SimpleCut ' + $nm + ' | chapa ' + $mat['Length'] + ' x ' + $mat['Width'] + ' | refilo ' + $mat['Trim'] + ' | cortes ' + ($itens -join ', ')
      Evento 'corte_manual' $det (Ts (Get-Item $f).LastWriteTime)
    } catch { $script:sigs[$k] = '' }
  }
  # relogio do PanelSaw (programa vivo)
  $ct = Join-Path $ps 'Temp\CurrentTime.txt'
  if (MudouArq $ct 'relogio') { try { $script:maquina['panelsaw_relogio'] = (LeTexto $ct).Trim() } catch {} }
}

# ---------- parte lenta (a cada 30 s): PanelSaw, Work.db, alarmes, planos, estado ----------
function Lento {
  $agora = Agora
  # acha o programa pelo nome OU pela pasta (D:\PanelSaw) - o nome do processo nao e 'PanelSaw'
  $procsPS = @(Get-Process | Where-Object { $_.ProcessName -match 'PanelSaw' -or ($_.Path -and $_.Path -like ($ps + '\*')) })
  $aberto = $procsPS.Count -gt 0
  $nomesPS = (($procsPS | ForEach-Object { $_.ProcessName + '=' + $_.Path } | Sort-Object -Unique) -join ', ')
  if ($nomesPS -and $mem['procs_ps'] -ne $nomesPS) { Evento 'processos' ('programas da pasta PanelSaw: ' + $nomesPS); $mem['procs_ps'] = $nomesPS }
  $estadoProc = if ($aberto) { 'aberto' } else { 'fechado' }
  if ($mem['panelsaw'] -ne $estadoProc) { Evento 'panelsaw' ('PanelSaw ' + $estadoProc) }
  $mem['panelsaw'] = $estadoProc

  # DETETIVE (01/12): todo arquivo de D:\PanelSaw que mudou desde a ultima olhada.
  # Pra descobrir onde o PanelSaw grava corte manual, chapa/peca atual etc.
  $varreAte = $agora
  if ($mem['varre_ultimo']) {
    $varreDe = [datetime]::MinValue
    try { $varreDe = [datetime]::Parse($mem['varre_ultimo'], $inv) } catch {}
    $mud = @(Get-ChildItem $ps -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -gt $varreDe -and $_.LastWriteTime -le $varreAte } | Sort-Object LastWriteTime)
    $nMud = 0
    foreach ($f in $mud) {
      if ($nMud -ge 60) { Evento 'arquivo' ('... e mais ' + ($mud.Count - 60) + ' arquivo(s)'); break }
      Evento 'arquivo' ($f.FullName + ' | ' + $f.Length + ' bytes') (Ts $f.LastWriteTime)
      $nMud++
    }
  }
  $mem['varre_ultimo'] = $varreAte.ToString('o')

  $mudouWork = CopiaSeMudou (Join-Path $ps 'Temp\Work.db') 'Work.db'
  foreach ($x in 'Work.db-wal', 'Work.db-shm', 'Work.db-journal') { [void](CopiaSeMudou (Join-Path $ps ('Temp\' + $x)) $x) }
  if ($mudouWork -eq $true -and -not $primeira) { Evento 'work_db' 'Work.db atualizado (chapa concluida ou plano novo)' }
  [void](CopiaSeMudou (Join-Path $ps 'Temp\LastMachinHistory.xml') 'LastMachinHistory.xml')
  if ($mem['cfg_path']) { [void](CopiaSeMudou $mem['cfg_path'] 'SawConfig.xml') }

  # alarmes (Data\Error\AAAA-MM-DD.txt)
  $hojeArq = Join-Path $ps ('Data\Error\' + $agora.ToString('yyyy-MM-dd') + '.txt')
  $arqs = @()
  if ($mem['alarm_file'] -and $mem['alarm_file'] -ne $hojeArq) { $arqs += $mem['alarm_file'] }
  $arqs += $hojeArq
  $alarmesHoje = 0
  foreach ($a in $arqs) {
    if (-not (Test-Path $a)) { continue }
    $linhas = @(Get-Content $a | Where-Object { $_.Trim() -ne '' })
    $ja = 0
    if ($a -eq $mem['alarm_file']) { $ja = [int]$mem['alarm_lines'] }
    if ($ja -gt $linhas.Count) { $ja = 0 }
    for ($i = $ja; $i -lt $linhas.Count; $i++) { Evento 'alarme' $linhas[$i] }
    if ($a -eq $hojeArq) { $alarmesHoje = $linhas.Count }
  }
  $mem['alarm_file'] = $hojeArq
  $mem['alarm_lines'] = $alarmesHoje

  # etiquetas de hoje (contagem)
  $impHoje = 0; $ultimaImp = ''
  try {
    $hoje = @(Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-PrintService/Operational'; Id = 307; StartTime = $agora.Date } -ErrorAction Stop)
    $impHoje = $hoje.Count
    if ($impHoje -gt 0) { $ultimaImp = ($hoje | Sort-Object TimeCreated | Select-Object -Last 1).TimeCreated.ToString('yyyy-MM-dd HH:mm:ss') }
  } catch {}

  # planos novos na pasta CUTTING
  $planoUlt = [datetime]::MinValue
  if ($mem['plano_ultimo']) { try { $planoUlt = [datetime]::Parse($mem['plano_ultimo']) } catch {} }
  $maxPlano = $planoUlt
  $cut = Get-ChildItem 'C:\Users\*\Desktop\CUTTING' -Recurse -Filter '*.xml' -ErrorAction SilentlyContinue
  foreach ($f in $cut) {
    if ($f.LastWriteTime -gt $planoUlt) {
      if (-not $primeira) { Evento 'plano' ($f.FullName) (Ts $f.LastWriteTime) }
      if ($f.LastWriteTime -gt $maxPlano) { $maxPlano = $f.LastWriteTime }
    }
  }
  if ($primeira -and -not $mem['plano_ultimo']) { $maxPlano = $agora }
  $mem['plano_ultimo'] = $maxPlano.ToString('o')

  if ((Test-Path $evFile) -and ((Get-Item $evFile).Length -gt $MAXEV)) {
    $l = Get-Content $evFile
    $manter = [int]($l.Count * 0.6)
    Set-Content -Path $evFile -Value (@($l[0]) + $l[($l.Count - $manter)..($l.Count - 1)]) -Encoding UTF8
  }

  $estado = [ordered]@{
    atualizado_em        = $agora.ToString('yyyy-MM-dd HH:mm:ss')
    atualizado_em_iso    = ([DateTimeOffset]$agora).ToString('o')
    versao_monitor       = $VERSAO
    computador           = $env:COMPUTERNAME
    panelsaw             = $estadoProc
    alarmes_hoje         = $alarmesHoje
    etiquetas_hoje       = $impHoje
    ultima_etiqueta      = $ultimaImp
    sawconfig            = $mem['cfg_path']
    contadores           = $script:contadores
    plano_atual          = $script:planoAtual
    maquina              = $script:maquina
    impressora           = $script:imp
    copias_em            = $ult
    erros                = @($script:erros)
  }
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

# ---------- ENVIAR PRA MAQUINA (17/12, migration 422) ----------
# O ERP manda a pasta do plano (XML + etiquetas .emf) pro banco; aqui a cada ~10 s
# pergunta se tem envio, grava em C:\Users\PT\Desktop\CUTTING\<pasta> e confirma.
# Grava numa pasta temporaria e so depois renomeia (o PanelSaw nunca ve pasta pela metade).
$DESTINO_CORTE = 'C:\Users\PT\Desktop\CUTTING'
$ARQUIVO_CORTE = Join-Path $DESTINO_CORTE '_cortados'
$script:proxPasta = Get-Date
$script:proxAcomp = Get-Date
$script:sqliteOk = $null
function Rpc([string]$fn, $corpo, [int]$tempo) {
  if (-not $tempo) { $tempo = 20 }
  $json = $corpo | ConvertTo-Json -Depth 6 -Compress
  # 23/12: guarda e SO DEPOIS devolve. No PowerShell 5.1 o Invoke-RestMethod entrega a lista
  # inteira como UM item; @(Rpc ...) virava 1 'arquivo' com os 16 base64 colados (erro FromBase64String).
  $resp = Invoke-RestMethod -Method Post -Uri ($SB_URL + '/rest/v1/rpc/' + $fn) -Headers @{ apikey = $SB_KEY } -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($json)) -TimeoutSec $tempo
  return $resp
}
# baixa os arquivos do envio e grava a pasta (temporaria -> nome final). Devolve quantos gravou.
function GravaPasta([string]$jobId, [string]$final) {
  $arqs = @(Rpc 'machine_job_files_get' @{ p_machine = $MAQ; p_key = $MAQ_KEY; p_job = $jobId } 120)
  if ($arqs.Count -eq 0 -or -not $arqs[0]) { throw 'envio sem arquivos' }
  $pai = Split-Path $final -Parent
  New-Item -ItemType Directory -Force -Path $pai | Out-Null
  $tmp = Join-Path $pai ('.recebendo_' + $jobId)
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
  New-Item -ItemType Directory -Force -Path $tmp | Out-Null
  foreach ($a in $arqs) {
    $fn = ([string]$a.name) -replace '[\\/:*?"<>|]', ''
    [IO.File]::WriteAllBytes((Join-Path $tmp $fn), [Convert]::FromBase64String([string]$a.b64))
  }
  if (@(Get-ChildItem $tmp -File).Count -ne $arqs.Count) { throw 'gravou menos arquivos que o enviado' }
  Rename-Item -Path $tmp -NewName (Split-Path $final -Leaf)
  return $arqs.Count
}
function NomeLivre([string]$pai, [string]$nome) {
  $f = Join-Path $pai $nome; $n = 2
  while (Test-Path $f) { $f = Join-Path $pai ($nome + ' (' + $n + ')'); $n++ }
  return $f
}
function RecebePastas {
  if ((Agora) -lt $script:proxPasta) { return }
  $script:proxPasta = (Agora).AddSeconds(10)
  try { $pend = Rpc 'machine_jobs_pending' @{ p_machine = $MAQ; p_key = $MAQ_KEY } } catch { return }   # sem rede / sem a 422
  foreach ($j in @($pend)) {
    if (-not $j -or -not $j.id) { continue }
    $ok = $false; $det = ''; $final = ''
    try {
      $nome = ([string]$j.folder) -replace '[\\/:*?"<>|]', ''
      if (-not $nome) { $nome = 'Lote_' + $j.id }
      $final = NomeLivre $DESTINO_CORTE $nome
      $n = GravaPasta ([string]$j.id) $final
      $ok = $true; $det = [string]$n + ' arquivo(s)'
      Evento 'pasta' ('recebeu ' + (Split-Path $final -Leaf) + ' (' + $n + ' arquivos)')
    } catch {
      $det = 'monitor: ' + $_
      if ($script:erros.Count -lt 20) { [void]$script:erros.Add('pasta: ' + $_) }
    }
    try { [void](Rpc 'machine_job_done' @{ p_machine = $MAQ; p_key = $MAQ_KEY; p_job = $j.id; p_ok = $ok; p_path = $final; p_detail = $det }) } catch {}
  }
}

# ---------- GERENCIAMENTO DOS PLANOS (17/12, 2a parte) ----------
# Le o Work.db do PanelSaw (tabela Work_Log: 1 linha por XML importado). 23/12: o CutNum
# NAO serve pra contar chapa (L0030 e L0032 inteiros cortados = tudo 0). Quem conta e fecha
# o plano e o ERP, pelas etiquetas (MAQD.vigia); daqui vai so 'cortando' quando abriram, e as
# linhas que mudam vao pro banco (evento 'worklog') pra um dia entender o CutNum.
# Pra cada envio que esta na maquina:
#  - pasta apagada antes de cortar tudo -> grava de novo
#  - cortado 100% -> move pra CUTTING\_cortados\JA CORTADO - <pasta>
#  - plano ja cortado aberto de novo no PanelSaw -> alerta
function CopiaCompart([string]$src, [string]$dst) {
  $share = [IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete
  $i = [IO.File]::Open($src, [IO.FileMode]::Open, [IO.FileAccess]::Read, $share)
  try { $o = [IO.File]::Create($dst); try { $i.CopyTo($o) } finally { $o.Close() } } finally { $i.Close() }
}
function LeWorkLog {
  # pasta nova a cada leitura: o SQLite segura a copia anterior aberta (dava "being used by another process")
  $raizWl = Join-Path $dados 'wl'
  $dst = Join-Path $raizWl ([Guid]::NewGuid().ToString('N').Substring(0, 8))
  Get-ChildItem $raizWl -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
  New-Item -ItemType Directory -Force -Path $dst | Out-Null
  foreach ($x in 'Work.db', 'Work.db-wal', 'Work.db-shm') {
    $src = Join-Path $ps ('Temp\' + $x); $d = Join-Path $dst $x
    if (Test-Path $src) { CopiaCompart $src $d } elseif (Test-Path $d) { Remove-Item $d -Force }
  }
  if ($null -eq $script:sqliteOk) {
    try { Add-Type -Path (Join-Path $ps 'System.Data.SQLite.dll'); $script:sqliteOk = $true }
    catch { $script:sqliteOk = $false; Evento 'monitor' ('gerenciamento: SQLite do PanelSaw nao carregou: ' + $_) }
  }
  if (-not $script:sqliteOk) { return $null }
  $rows = New-Object System.Collections.ArrayList
  $cn = New-Object System.Data.SQLite.SQLiteConnection ('Data Source=' + (Join-Path $dst 'Work.db') + ';')
  $cn.Open()
  try {
    $cmd = $cn.CreateCommand()
    $cmd.CommandText = 'select FileName, CutNum, cast(CreatedTime as text) from Work_Log'
    $r = $cmd.ExecuteReader()
    while ($r.Read()) { [void]$rows.Add([pscustomobject]@{ f = [string]$r.GetValue(0); c = [string]$r.GetValue(1); t = [string]$r.GetValue(2) }) }
    $r.Close()
  } finally { if ($r) { $r.Dispose() }; if ($cmd) { $cmd.Dispose() }; $cn.Close(); $cn.Dispose(); [GC]::Collect(); [GC]::WaitForPendingFinalizers() }
  return $rows
}
function AvisaTela([string]$t) {
  try { Start-Process -FilePath (Join-Path $env:windir 'System32\msg.exe') -ArgumentList @('*', '/TIME:1800', $t) -WindowStyle Hidden } catch {}
}
function Acompanha {
  if ((Agora) -lt $script:proxAcomp) { return }
  $script:proxAcomp = (Agora).AddSeconds(20)
  try { $jobs = @(Rpc 'machine_jobs_tracked' @{ p_machine = $MAQ; p_key = $MAQ_KEY }) } catch { return }
  if ($jobs.Count -eq 0 -or -not $jobs[0]) { return }
  $rows = $null
  try { $rows = LeWorkLog } catch { if ($script:erros.Count -lt 20) { [void]$script:erros.Add('worklog: ' + $_) } }
  if ($rows) {
    foreach ($w in @($rows | Sort-Object t | Select-Object -Last 30)) {
      $kw = 'wl_' + $w.f
      if ($mem[$kw] -ne $w.c) { $mem[$kw] = $w.c; Evento 'worklog' ((($w.f -split '\\') | Select-Object -Last 2) -join '\' | ForEach-Object { $_ + ' | ' + $w.c + ' | ' + $w.t }) }
    }
  }
  foreach ($j in $jobs) {
    if (-not $j -or -not $j.id) { continue }
    $id = [string]$j.id
    $final = [string]$j.path
    $nome = if ($final) { Split-Path $final -Leaf } else { [string]$j.folder }
    $total = 0; [void][int]::TryParse([string]$j.total, [ref]$total)
    $estado = [string]$j.status
    $pastaEst = [string]$j.folder_state
    $evs = New-Object System.Collections.ArrayList
    $viu = $false; $reab = ''
    if ($rows) {
      foreach ($w in $rows) {
        $pasta = Split-Path (Split-Path $w.f -Parent) -Leaf
        $base = $pasta -replace '^JA CORTADO - ', ''
        if ($base -ne $nome) { continue }
        $viu = $true
        if ($pasta -ne $base -or $w.f -like '*\_cortados\*') { $reab = $w.t; continue }   # aberto da pasta de cortados
      }
    }
    $novo = $estado; if (-not $novo) { $novo = 'nao_iniciado' }
    if ($novo -eq 'nao_iniciado' -and $viu) { $novo = 'cortando' }   # 'cortado' so vem do ERP
    if ($reab -and $mem['reab_' + $id] -ne $reab) {
      $mem['reab_' + $id] = $reab
      [void]$evs.Add(@{ tipo = 'reaberto_cortado'; alerta = $true; det = 'plano ja cortado aberto de novo no PanelSaw (' + $reab + ')' })
      AvisaTela ('ATENCAO: o plano ' + $nome + ' JA FOI CORTADO. Nao corte de novo.')
    }
    # pasta: protege enquanto nao cortou; arquiva quando cortou
    try {
      if ($novo -ne 'cortado') {
        if ($final -and -not (Test-Path $final)) {
          $q = GravaPasta $id $final
          $pastaEst = 'restaurada'
          [void]$evs.Add(@{ tipo = 'pasta_restaurada'; alerta = $true; det = 'pasta apagada na maquina antes de terminar o corte - gravada de novo (' + $q + ' arquivos)' })
          Evento 'pasta' ('restaurou ' + $nome)
        }
      } elseif ($pastaEst -ne 'arquivada') {
        if ($final -and (Test-Path $final)) {
          New-Item -ItemType Directory -Force -Path $ARQUIVO_CORTE | Out-Null
          $dest = NomeLivre $ARQUIVO_CORTE ('JA CORTADO - ' + $nome)
          Move-Item -Path $final -Destination $dest
          [void]$evs.Add(@{ tipo = 'arquivada'; alerta = $false; det = 'movida pra ' + $dest })
          Evento 'pasta' ('arquivou ' + $nome)
        }
        $pastaEst = 'arquivada'
      }
    } catch { if ($script:erros.Count -lt 20) { [void]$script:erros.Add('pasta ' + $nome + ': ' + $_) } }
    $sig = $novo + '|' + $pastaEst
    if ($evs.Count -eq 0 -and $mem['acomp_' + $id] -eq $sig) { continue }
    try {
      [void](Rpc 'machine_job_progress' @{ p_machine = $MAQ; p_key = $MAQ_KEY; p_job = $id; p = @{ status = $novo; folder_state = $pastaEst }; p_events = @($evs) })
      $mem['acomp_' + $id] = $sig
    } catch { if ($script:erros.Count -lt 20) { [void]$script:erros.Add('progresso: ' + $_) } }
  }
}

# <IMPRESSORA>
# ---------- IMPRESSORA DE FOLHAS (23/12): HP LaserJet na rede, fala IPP direto (sem driver) ----------
$IMP_IP   = '192.168.99.15'
function IppAttr([int]$tag, [string]$nome, [byte[]]$val) {
  $ms = New-Object IO.MemoryStream
  $n = [Text.Encoding]::ASCII.GetBytes($nome)
  $ms.WriteByte($tag); $ms.WriteByte($n.Length -shr 8); $ms.WriteByte($n.Length -band 255); $ms.Write($n, 0, $n.Length)
  $ms.WriteByte($val.Length -shr 8); $ms.WriteByte($val.Length -band 255); $ms.Write($val, 0, $val.Length)
  return ,$ms.ToArray()
}
function IppTxt([int]$tag, [string]$nome, [string]$v) { return ,(IppAttr $tag $nome ([Text.Encoding]::UTF8.GetBytes($v))) }
# devolve @{ status; a = tabela atributo -> lista de valores }
function Ipp([string]$ip, [int]$op, $extra, [byte[]]$doc, [int]$tempoMs) {
  $ErrorActionPreference = 'Stop'
  $ms = New-Object IO.MemoryStream
  $cab = [byte[]](2, 0, 0, $op, 0, 0, 0, 1, 1); $ms.Write($cab, 0, $cab.Length)
  $partes = @()
  $partes += ,(IppTxt 0x47 'attributes-charset' 'utf-8')
  $partes += ,(IppTxt 0x48 'attributes-natural-language' 'en')
  $partes += ,(IppTxt 0x45 'printer-uri' ('ipp://' + $ip + ':631/ipp/print'))
  foreach ($p in @($extra)) { if ($p) { $partes += ,([byte[]]$p) } }
  foreach ($p in $partes) { $ms.Write($p, 0, $p.Length) }
  $ms.WriteByte(3)
  $rq = [Net.HttpWebRequest][Net.WebRequest]::Create('http://' + $ip + ':631/ipp/print')
  $rq.Method = 'POST'; $rq.ContentType = 'application/ipp'; $rq.Timeout = $tempoMs; $rq.ReadWriteTimeout = $tempoMs
  $rq.ServicePoint.Expect100Continue = $false; $rq.KeepAlive = $false; $rq.Proxy = $null
  $cb = $ms.ToArray(); $tam = $cb.Length; if ($doc) { $tam += $doc.Length }
  $rq.ContentLength = $tam
  $s = $rq.GetRequestStream(); $s.Write($cb, 0, $cb.Length); if ($doc) { $s.Write($doc, 0, $doc.Length) }; $s.Close()
  $rs = $rq.GetResponse(); $o = New-Object IO.MemoryStream
  try { $rs.GetResponseStream().CopyTo($o) } finally { $rs.Close() }
  $b = $o.ToArray()
  $a = @{}; $i = 8; $ult = ''
  while ($i -lt $b.Length) {
    $t = $b[$i]; $i++
    if ($t -eq 3) { break }
    if ($t -lt 16) { continue }
    $ln = $b[$i] * 256 + $b[$i + 1]; $i += 2
    if ($ln -gt 0) { $ult = [Text.Encoding]::ASCII.GetString($b, $i, $ln); $i += $ln }
    $lv = $b[$i] * 256 + $b[$i + 1]; $i += 2
    $v = ''
    if ($t -eq 0x21 -or $t -eq 0x23) { $v = '' + (([int64]$b[$i] * 16777216) + ([int64]$b[$i + 1] * 65536) + ([int64]$b[$i + 2] * 256) + $b[$i + 3]) }
    elseif ($t -eq 0x22) { $v = '' + $b[$i] }
    elseif ($t -eq 0x32) { $v = '' + (($b[$i + 2] * 256) + $b[$i + 3]) + 'x' + (($b[$i + 6] * 256) + $b[$i + 7]) }
    elseif ($t -ge 0x40) { $v = [Text.Encoding]::UTF8.GetString($b, $i, $lv) }
    $i += $lv
    if (-not $ult) { continue }
    if (-not $a.ContainsKey($ult)) { $a[$ult] = New-Object Collections.ArrayList }
    if ($v -ne '') { [void]$a[$ult].Add($v) }
  }
  return @{ status = ($b[2] * 256 + $b[3]); a = $a }
}
# A fila mora no banco (migration 432). Uma folha por vez: so vira 'impresso' quando a
# IMPRESSORA diz que terminou; se ela desligar no meio, a folha volta pra fila.
$script:proxImp = Get-Date
$script:proxImpEstado = Get-Date
$script:imp = $null
function ImpLigada([string]$ip) {
  $c = New-Object Net.Sockets.TcpClient
  try { $r = $c.BeginConnect($ip, 631, $null, $null); if (-not $r.AsyncWaitHandle.WaitOne(1200)) { return $false }; $c.EndConnect($r); return $true } catch { return $false } finally { $c.Close() }
}
# procura a impressora na rede pelo uuid (WS-Discovery): o roteador pode dar outro IP quando ela liga
$script:proxImpAcha = Get-Date
function ImpAcha([string]$uuid) {
  $ips = @(); $udp = $null
  try {
    $udp = New-Object Net.Sockets.UdpClient 0
    $m = '<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope" xmlns:wsa="http://schemas.xmlsoap.org/ws/2004/08/addressing" xmlns:wsd="http://schemas.xmlsoap.org/ws/2005/04/discovery"><soap:Header><wsa:To>urn:schemas-xmlsoap-org:ws:2005:04:discovery</wsa:To><wsa:Action>http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</wsa:Action><wsa:MessageID>urn:uuid:' + [Guid]::NewGuid() + '</wsa:MessageID></soap:Header><soap:Body><wsd:Probe/></soap:Body></soap:Envelope>'
    $b = [Text.Encoding]::UTF8.GetBytes($m)
    [void]$udp.Send($b, $b.Length, (New-Object Net.IPEndPoint ([Net.IPAddress]::Parse('239.255.255.250')), 3702))
    $fim = (Agora).AddSeconds(3); $udp.Client.ReceiveTimeout = 1000
    while ((Agora) -lt $fim) {
      $de = New-Object Net.IPEndPoint ([Net.IPAddress]::Any), 0
      try { $t = [Text.Encoding]::UTF8.GetString($udp.Receive([ref]$de)) } catch { continue }
      if ($t -like ('*' + $uuid + '*')) { $ips += $de.Address.ToString(); break }
    }
  } catch {} finally { if ($udp) { $udp.Close() } }
  if ($ips.Count -gt 0) { return [string]$ips[0] }
  return ''
}
function ImpInt([string]$nome, [int]$v) { return ,(IppAttr 0x21 $nome ([byte[]]@((($v -shr 24) -band 255), (($v -shr 16) -band 255), (($v -shr 8) -band 255), ($v -band 255)))) }
function ImpRelata([string]$id, [string]$st, $n, [string]$det) {
  try { [void](Rpc 'print_job_report' @{ p_machine = $MAQ; p_key = $MAQ_KEY; p_job = $id; p_status = $st; p_ipp = $n; p_detail = $det }) } catch {}
}
function PassoImpressora {
  if ((Agora) -lt $script:proxImp) { return }
  $script:proxImp = (Agora).AddSeconds(12)
  try { $q = Rpc 'print_queue_check' @{ p_machine = $MAQ; p_key = $MAQ_KEY } 10 } catch { $script:proxImp = (Agora).AddSeconds(60); return }   # sem rede / sem a 432
  if (-not $q -or -not $q.ip) { $script:imp = $null; $script:proxImp = (Agora).AddSeconds(60); return }
  $ip = [string]$q.ip; $ab = $q.aberto; $n = [int]$q.n
  if ($n -eq 0 -and -not $ab -and $script:imp -and (Agora) -lt $script:proxImpEstado) { return }
  $script:proxImpEstado = (Agora).AddSeconds(60)
  $s = [ordered]@{ ligada = $false; ip = $ip; na_fila = $n }
  $lig = ImpLigada $ip
  if (-not $lig -and $q.uuid -and (Agora) -ge $script:proxImpAcha) {
    $script:proxImpAcha = (Agora).AddSeconds(90)
    $novo = ImpAcha ([string]$q.uuid)
    if ($novo -and $novo -ne $ip) {
      Evento 'impressora' ('mudou de endereco: ' + $ip + ' -> ' + $novo)
      try { [void](Rpc 'print_printer_ip' @{ p_machine = $MAQ; p_key = $MAQ_KEY; p_uuid = [string]$q.uuid; p_ip = $novo }) } catch {}
      $ip = $novo; $s['ip'] = $novo; $lig = ImpLigada $ip
    }
  }
  if (-not $lig) {
    if ($ab) { $mem['imp_caiu'] = [string]$ab.id }
    if ($mem['imp_ligada'] -ne '0') { $mem['imp_ligada'] = '0'; Evento 'impressora' 'desligada' }
    $script:imp = $s; $script:proxImp = (Agora).AddSeconds(20); return
  }
  $r = Ipp $ip 11 $null $null 8000
  $s['modelo'] = @($r.a['printer-make-and-model']) -join ' '
  if ($q.uuid -and ((@($r.a['printer-uuid']) -join ' ') -notlike ('*' + $q.uuid + '*'))) { $s['problema'] = 'outra impressora nesse endereco'; $script:imp = $s; return }
  $s['ligada'] = $true
  if ($mem['imp_ligada'] -ne '1') { $mem['imp_ligada'] = '1'; Evento 'impressora' ('ligada: ' + $s['modelo']) }
  $rz = @($r.a['printer-state-reasons']) -join ','
  $pb = @()
  if ($rz -match 'media-(empty|needed)') { $pb += 'sem papel' }
  if ($rz -match 'media-jam') { $pb += 'papel preso' }
  if ($rz -match '(cover|door|interlock)-open') { $pb += 'tampa aberta' }
  if ($rz -match '(toner|marker-supply)-(empty|missing)') { $pb += 'sem toner' }
  if ($pb.Count -gt 0) { $s['problema'] = $pb -join ', ' }
  $script:imp = $s
  if ($ab) {
    $id = [string]$ab.id
    if (-not $ab.ipp) { if ([int]$ab.seg -gt 180) { ImpRelata $id 'fila' $null 'envio nao confirmado' }; return }
    $x = @(); $x += ,(ImpInt 'job-id' ([int]$ab.ipp))
    $j = Ipp $ip 9 $x $null 8000
    $st = 0; if ($j.a['job-state']) { $st = [int]@($j.a['job-state'])[0] }
    if ($st -eq 9) { ImpRelata $id 'impresso' $null '' }
    elseif ($st -eq 7 -or $st -eq 8) { ImpRelata $id 'fila' $null ('a impressora cancelou: ' + (@($j.a['job-state-reasons']) -join ',')) }
    elseif ($st -eq 0 -and $j.status -eq 1030) {
      # a impressora nao lembra mais dessa folha: se ela nao desligou no meio, ja saiu
      if ($mem['imp_caiu'] -eq $id) { ImpRelata $id 'fila' $null 'a impressora desligou no meio' } else { ImpRelata $id 'impresso' $null '' }
    } else { $script:proxImp = (Agora).AddSeconds(5); return }
    $mem['imp_caiu'] = ''
    $script:proxImp = Agora
    return
  }
  if ($n -eq 0) { return }
  if ($pb.Count -gt 0) { return }
  $t = Rpc 'print_job_take' @{ p_machine = $MAQ; p_key = $MAQ_KEY } 60
  if (-not $t -or -not $t.id) { return }
  $id = [string]$t.id
  try {
    $gz = New-Object IO.MemoryStream (,[Convert]::FromBase64String([string]$t.b64))
    $un = New-Object IO.Compression.GzipStream ($gz, [IO.Compression.CompressionMode]::Decompress)
    $o = New-Object IO.MemoryStream; $un.CopyTo($o); $un.Close()
    $x = @()
    $x += ,(IppTxt 0x42 'requesting-user-name' 'ERP')
    $x += ,(IppTxt 0x42 'job-name' ([string]$t.title -replace '[^\x20-\x7e]', '?'))
    $x += ,(IppTxt 0x49 'document-format' ([string]$t.format))
    $x += ,([byte[]](@(2) + (IppTxt 0x44 'sides' 'one-sided')))
    $j = Ipp $ip 2 $x $o.ToArray() 60000
    if ($j.status -ge 256 -or -not $j.a['job-id']) { throw ('a impressora recusou, codigo ' + $j.status + ' ' + (@($j.a['status-message']) -join ' ')) }
    $num = [int]@($j.a['job-id'])[0]
    $mem['imp_caiu'] = ''
    ImpRelata $id 'aceito' $num ''
    Evento 'impressora' ('folha enviada: ' + $t.title + ' (' + $num + ')')
    $script:proxImp = (Agora).AddSeconds(5)
  } catch { ImpRelata $id 'fila' $null ('' + $_); Evento 'impressora' ('folha nao foi: ' + $t.title + ' - ' + $_) }
}
# </IMPRESSORA>

# ---------- laco: rapido a cada 2 s, lento a cada 30 s, sai em ~2 min ----------
$inicio = Agora
$proxLento = $inicio
while (((Agora) - $inicio).TotalSeconds -lt $DURACAO_S) {
  $t0 = Agora
  $antes = $script:novosFila
  LeImpressao
  LeContadores
  try { LeMaquina } catch { [void]$script:erros.Add('maquina: ' + $_) }
  try { RecebePastas } catch { [void]$script:erros.Add('pasta: ' + $_) }
  try { Acompanha } catch { [void]$script:erros.Add('acompanha: ' + $_) }
  try { PassoImpressora } catch { [void]$script:erros.Add('impressora: ' + $_) }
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
