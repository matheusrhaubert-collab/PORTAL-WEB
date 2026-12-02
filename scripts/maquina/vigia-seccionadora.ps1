# Vigia do monitor da seccionadora - Legno. Instalado UMA vez; nao se atualiza.
# - Mantem o monitor (C:\LegnoMonitor\monitor.ps1) rodando sem parar.
# - A cada 5 min pergunta ao banco se existe versao nova (RPC machine_software_check,
#   migration 369). Existindo: confere SHA-256 e se o PowerShell consegue ler o script,
#   guarda a atual em monitor.reserva.ps1 e troca.
# - Versao nova que falhar 3 vezes seguidas (erro ou menos de 30 s rodando) volta pra
#   reserva sozinha e fica marcada como ruim (nao instala de novo).
# A tarefa agendada chama este arquivo a cada 1 min; se ja tem um vigia rodando, sai na hora.
$ErrorActionPreference = 'SilentlyContinue'
$mtx = New-Object Threading.Mutex($false, 'Global\Legno_Monitor_Vigia')
$dono = $false
try { $dono = $mtx.WaitOne(0) } catch [Threading.AbandonedMutexException] { $dono = $true }
if (-not $dono) { exit 0 }

$base    = 'C:\LegnoMonitor'
$monitor = Join-Path $base 'monitor.ps1'
$reserva = Join-Path $base 'monitor.reserva.ps1'
$cfgFile = Join-Path $base 'vigia.json'
$logFile = Join-Path $base 'vigia.log'
$SB_URL  = 'https://xkgffjxihauzzoccnaoe.supabase.co'
$SB_KEY  = 'sb_publishable_IXISqOY8SeFIXDebmz2DHg_fNsBUDjC'
$MAQ     = 'seccionadora'
$MAQ_KEY = 'b06d70aaf69dd3920327e0e59e50d875138670d671cb0fa3'
$CHECA_MIN = 5
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

function Log([string]$m) {
  $l = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss') + '  ' + $m
  Add-Content -Path $logFile -Value $l -Encoding UTF8
  if ((Get-Item $logFile).Length -gt 1MB) { $x = Get-Content $logFile; Set-Content -Path $logFile -Value $x[($x.Count - 2000)..($x.Count - 1)] -Encoding UTF8 }
}
function VersaoDe([string]$arq) {
  if (-not (Test-Path $arq)) { return '' }
  $m = [regex]::Match([IO.File]::ReadAllText($arq), '\$VERSAO\s*=\s*''([^'']+)''')
  if ($m.Success) { return $m.Groups[1].Value } else { return '' }
}
function LeCfg { $c = @{ ruins = @() }; if (Test-Path $cfgFile) { try { $o = Get-Content $cfgFile -Raw | ConvertFrom-Json; if ($o.ruins) { $c.ruins = @($o.ruins) }; if ($o.nova) { $c.nova = $o.nova } } catch {} }; return $c }
function SalvaCfg($c) { $c | ConvertTo-Json -Depth 3 | Set-Content -Path $cfgFile -Encoding UTF8 }
function AvisaBanco([string]$msg) {
  try {
    $ev = @(@{ t = ([DateTimeOffset](Get-Date)).ToString('o'); tipo = 'monitor'; det = $msg })
    $corpo = @{ p_machine = $MAQ; p_key = $MAQ_KEY; p_estado = $null; p_eventos = $ev } | ConvertTo-Json -Depth 5 -Compress
    Invoke-RestMethod -Method Post -Uri ($SB_URL + '/rest/v1/rpc/machine_ingest') -Headers @{ apikey = $SB_KEY } -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($corpo)) -TimeoutSec 20 | Out-Null
  } catch {}
}

function ChecaVersao {
  $cfg = LeCfg
  $atual = VersaoDe $monitor
  try {
    $corpo = @{ p_machine = $MAQ; p_key = $MAQ_KEY; p_version = $atual } | ConvertTo-Json -Compress
    $r = Invoke-RestMethod -Method Post -Uri ($SB_URL + '/rest/v1/rpc/machine_software_check') -Headers @{ apikey = $SB_KEY } -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($corpo)) -TimeoutSec 30
  } catch { return }   # sem internet / migration 369 nao rodada: segue com a atual
  if (-not $r.update) { return }
  $nova = [string]$r.version
  if ($cfg.ruins -contains $nova) { return }
  $txt = [string]$r.script
  $sha = [BitConverter]::ToString((New-Object Security.Cryptography.SHA256Managed).ComputeHash([Text.Encoding]::UTF8.GetBytes($txt))).Replace('-', '').ToLower()
  if ($sha -ne ([string]$r.sha256).ToLower()) { Log ('versao ' + $nova + ' recusada: SHA-256 nao confere'); return }
  $errs = $null; $tok = $null
  [void][Management.Automation.Language.Parser]::ParseInput($txt, [ref]$tok, [ref]$errs)
  if ($errs -and $errs.Count -gt 0) { Log ('versao ' + $nova + ' recusada: erro de sintaxe ' + $errs[0].Message); $cfg.ruins += $nova; SalvaCfg $cfg; AvisaBanco ('vigia: versao ' + $nova + ' recusada (sintaxe)'); return }
  if ((VersaoDe $monitor) -ne '') { Copy-Item $monitor $reserva -Force }
  [IO.File]::WriteAllText($monitor, $txt, (New-Object Text.UTF8Encoding $true))
  $cfg.nova = $nova; SalvaCfg $cfg
  Log ('instalou versao ' + $nova + ' (antes: ' + $atual + ')')
  AvisaBanco ('vigia: instalou versao ' + $nova + ' (antes: ' + $atual + ')')
}

Log ('vigia iniciado; monitor ' + (VersaoDe $monitor))
$proxChecagem = Get-Date
$falhas = 0
while ($true) {
  if ((Get-Date) -ge $proxChecagem) { ChecaVersao; $proxChecagem = (Get-Date).AddMinutes($CHECA_MIN) }
  $t0 = Get-Date
  $p = Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', $monitor) -WindowStyle Hidden -PassThru -Wait
  $dur = ((Get-Date) - $t0).TotalSeconds
  $code = $p.ExitCode
  if ($code -ne 0 -or $dur -lt 30) {
    $falhas++
    Log ('monitor saiu com codigo ' + $code + ' em ' + [int]$dur + ' s (falha ' + $falhas + ')')
    $cfg = LeCfg
    if ($falhas -ge 3 -and $cfg.nova -and (Test-Path $reserva)) {
      $ruim = VersaoDe $monitor
      Copy-Item $reserva $monitor -Force
      $cfg.ruins += $ruim; $cfg.nova = $null; SalvaCfg $cfg
      Log ('versao ' + $ruim + ' falhou 3 vezes: voltou pra ' + (VersaoDe $monitor))
      AvisaBanco ('vigia: versao ' + $ruim + ' falhou 3 vezes, voltou pra ' + (VersaoDe $monitor))
      $falhas = 0
    }
    Start-Sleep -Seconds 10
  } else {
    if ($falhas -gt 0 -or (LeCfg).nova) { $c = LeCfg; $c.nova = $null; SalvaCfg $c }
    $falhas = 0
  }
}
