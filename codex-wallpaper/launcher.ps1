[CmdletBinding()]
param(
  [switch]$Restart,
  [switch]$KeepExisting,
  [switch]$NoActivate,
  [int]$Port = 0,
  [string]$WallpaperId = ''
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$ConfigPath = Join-Path $Root 'config.json'
$RuntimeDir = Join-Path $Root '.runtime'
$PidFile = Join-Path $RuntimeDir 'injector.pid'
$ExeCache = Join-Path $RuntimeDir 'codex-exe.txt'
$ProfileDir = Join-Path $env:APPDATA 'Codex\wallpaper-profile'
New-Item -ItemType Directory -Path $RuntimeDir -Force | Out-Null
$LauncherLog = Join-Path $RuntimeDir 'launcher.log'
function Write-LauncherLog([string]$Message) {
  try {
    [IO.File]::AppendAllText($LauncherLog, "$(Get-Date -Format o) [pid $PID] $Message`r`n", [Text.UTF8Encoding]::new($false))
  } catch { }
}
trap {
  Write-LauncherLog "fatal: $($_.Exception.Message) at $($_.InvocationInfo.PositionMessage)"
  throw
}
Write-LauncherLog "started restart=$Restart keepExisting=$KeepExisting noActivate=$NoActivate port=$Port"

function Get-ConfiguredPort {
  if ($Port -gt 0) { return $Port }
  try {
    $config = Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json
    if ($config.port) { return [int]$config.port }
  } catch { }
  return 9333
}

function Test-CdpPort([int]$Candidate) {
  try {
    $response = Invoke-RestMethod -Uri "http://127.0.0.1:$Candidate/json/version" -TimeoutSec 1
    return [bool]$response.webSocketDebuggerUrl
  } catch {
    return $false
  }
}

function Get-CdpOwnerProcessId([int]$Candidate) {
  try {
    $line = & netstat.exe -ano | Select-String -Pattern ([regex]::Escape(":${Candidate} ")) |
      Where-Object { $_.Line -match '\bLISTENING\b' } |
      Select-Object -First 1
    if ($line -and $line.Line -match 'LISTENING\s+(\d+)\s*$') { return [int]$matches[1] }
  } catch { }
  return 0
}

function Stop-ExistingInjector {
  if (-not (Test-Path -LiteralPath $PidFile)) { return }
  try {
    $pidValue = [int]((Get-Content -LiteralPath $PidFile -Raw).Trim())
    if ($pidValue -gt 0) { Stop-Process -Id $pidValue -Force -ErrorAction SilentlyContinue }
  } catch { }
  Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
}

function Find-CodexExecutable {
  $running = Get-Process -Name ChatGPT -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -like '*OpenAI.Codex_*\app\ChatGPT.exe' } |
    Select-Object -First 1
  if ($running -and (Test-Path -LiteralPath $running.Path)) {
    Set-Content -LiteralPath $ExeCache -Value $running.Path -Encoding ascii
    return $running.Path
  }

  if (Test-Path -LiteralPath $ExeCache) {
    try {
      $cached = (Get-Content -LiteralPath $ExeCache -Raw).Trim()
      if ($cached -and (Test-Path -LiteralPath $cached)) { return $cached }
    } catch { }
  }

  $startMenuShortcut = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\ChatGPT.lnk'
  if (Test-Path -LiteralPath $startMenuShortcut) {
    try {
      $shell = New-Object -ComObject WScript.Shell
      $shortcutTarget = $shell.CreateShortcut($startMenuShortcut).TargetPath
      if ($shortcutTarget -and (Test-Path -LiteralPath $shortcutTarget)) {
        Set-Content -LiteralPath $ExeCache -Value $shortcutTarget -Encoding ascii
        return $shortcutTarget
      }
    } catch { }
  }
  $packageRoots = @('C:\Program Files\WindowsApps')
  $packageRoots += @(Get-PSDrive -PSProvider FileSystem -ErrorAction SilentlyContinue |
    ForEach-Object { Join-Path $_.Root 'WindowsApps' })
  $candidates = @()
  foreach ($packageRoot in ($packageRoots | Select-Object -Unique)) {
    if (-not (Test-Path -LiteralPath $packageRoot)) { continue }
    $candidates += @(Get-ChildItem -LiteralPath $packageRoot -Directory -Filter 'OpenAI.Codex_*' -ErrorAction SilentlyContinue |
      ForEach-Object {
        $candidate = Join-Path $_.FullName 'app\ChatGPT.exe'
        if (Test-Path -LiteralPath $candidate) {
          [pscustomobject]@{ Path = $candidate; LastWriteTime = $_.LastWriteTime }
        }
      })
  }
  $candidate = $candidates | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if ($candidate) {
    Set-Content -LiteralPath $ExeCache -Value $candidate.Path -Encoding ascii
    return $candidate.Path
  }

  if (Test-Path -LiteralPath $ExeCache) {
    $cached = (Get-Content -LiteralPath $ExeCache -Raw).Trim()
    if ($cached -and (Test-Path -LiteralPath $cached)) { return $cached }
  }
  throw 'Codex desktop executable was not found in any WindowsApps package directory.'
}

function Get-CodexAppUserModelId {
  $exe = Find-CodexExecutable
  $packageName = Split-Path -Parent (Split-Path -Parent $exe) | Split-Path -Leaf
  $parts = $packageName.Split('_')
  if ($parts.Count -lt 2) { throw "Unexpected Codex package name: $packageName" }
  return "$($parts[0])_$($parts[-1])!App"
}

function Wait-Cdp([int]$Candidate, [int]$TimeoutSec = 30) {
  # Cold start right after logon can take well over 20s; the old fixed
  # 80*250ms window produced false failures.
  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  while ((Get-Date) -lt $deadline) {
    if (Test-CdpPort $Candidate) { return $true }
    Start-Sleep -Milliseconds 250
  }
  return $false
}

function Clear-NonCdpCodex {
  param([int]$CdpPort)
  # Codex is a single-instance app. Child processes and the Chromium singleton
  # lock can outlive the root briefly, so wait for every ChatGPT.exe to exit
  # before launching with CDP.
  for ($round = 0; $round -lt 50; $round += 1) {
    $chatGpt = @(Get-Process -Name ChatGPT -ErrorAction SilentlyContinue)
    if ($chatGpt.Count) {
      Write-LauncherLog "clearing Codex processes: $($chatGpt.Count) remaining"
      Stop-OtherCodexInstances 0 $CdpPort
      Start-Sleep -Milliseconds 300
      continue
    }
    Start-Sleep -Milliseconds 2500
    if (-not (Get-Process -Name ChatGPT -ErrorAction SilentlyContinue)) {
      Write-LauncherLog 'all ChatGPT processes exited and singleton lock wait completed'
      return $true
    }
  }
  return $false
}

function Wait-InjectorApplied([string]$LogPath, [int]$TimeoutSec = 45) {
  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  while ((Get-Date) -lt $deadline) {
    if (Test-Path -LiteralPath $LogPath) {
      $text = Get-Content -LiteralPath $LogPath -Raw -ErrorAction SilentlyContinue
      if ($text -match 'applied (video|image|gif):|streaming video:') { return $true }
      if ($text -match 'fatal:') { return $false }
    }
    Start-Sleep -Milliseconds 300
  }
  return $false
}

function Stop-OtherCodexInstances([int]$KeepRootPid, [int]$CdpPort) {
  for ($attempt = 0; $attempt -lt 4; $attempt += 1) {
    $all = @(Get-CimInstance Win32_Process)
    $keepRoots = @($KeepRootPid)
    $keepRoots += @($all | Where-Object { $_.Name -eq 'ChatGPT.exe' -and $_.CommandLine -like "*--remote-debugging-port=$CdpPort*" } | ForEach-Object { [int]$_.ProcessId })
    $keep = New-Object System.Collections.Generic.HashSet[int]
    foreach ($rootId in $keepRoots) { if ($rootId -gt 0) { [void]$keep.Add([int]$rootId) } }
    $changed = $true
    while ($changed) {
      $changed = $false
      foreach ($item in $all) {
        if ($keep.Contains([int]$item.ParentProcessId) -and -not $keep.Contains([int]$item.ProcessId)) {
          [void]$keep.Add([int]$item.ProcessId)
          $changed = $true
        }
      }
    }
    $others = @($all | Where-Object { $_.Name -eq 'ChatGPT.exe' -and -not $keep.Contains([int]$_.ProcessId) })
    if (-not $others.Count) { return }
    foreach ($item in $others) { Stop-Process -Id ([int]$item.ProcessId) -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 1
  }
}

function Get-CodexRootProcesses {
  try {
    $all = @(Get-CimInstance Win32_Process -Filter "Name='ChatGPT.exe'")
    $ids = @($all | ForEach-Object { [int]$_.ProcessId })
    return @($all | Where-Object {
      $_.CommandLine -notmatch '--type=' -and $ids -notcontains [int]$_.ParentProcessId
    })
  } catch {
    return @()
  }
}
function Focus-Codex([int]$PreferredProcessId) {
  $ids = @($PreferredProcessId)
  $ids += @(Get-Process -Name ChatGPT -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
  $ids = @($ids | Where-Object { $_ -gt 0 } | Select-Object -Unique)
  try {
    $shell = New-Object -ComObject WScript.Shell
    foreach ($id in $ids) {
      if ($shell.AppActivate($id)) { return $true }
    }
  } catch { }
  return $false
}

$selectedPort = Get-ConfiguredPort
$newRootPid = 0
$existingCdpPid = Get-CdpOwnerProcessId $selectedPort
$rootProcesses = @(Get-CodexRootProcesses)
$resolvedExe = ''
try {
  $resolvedExe = Find-CodexExecutable
  Write-LauncherLog "resolved executable: $resolvedExe"
} catch {
  Write-LauncherLog "executable discovery deferred: $($_.Exception.Message)"
}
$cdpAvailable = Test-CdpPort $selectedPort
Write-LauncherLog "state roots=$($rootProcesses.Count) cdpAvailable=$cdpAvailable existingCdpPid=$existingCdpPid"
$forceReset = $Restart -and -not $KeepExisting -and (
  $rootProcesses.Count -gt 1 -or (-not $cdpAvailable -and $rootProcesses.Count -gt 0)
)
if ($forceReset) {
  Write-LauncherLog 'forcing a clean Codex restart'
  Stop-ExistingInjector
  Stop-OtherCodexInstances 0 $selectedPort
  Start-Sleep -Seconds 2
  $existingCdpPid = 0
}
if (-not $cdpAvailable) {
  Stop-ExistingInjector
  $exe = if ($resolvedExe -and (Test-Path -LiteralPath $resolvedExe)) { $resolvedExe } else { Find-CodexExecutable }
  $launched = $false
  for ($attempt = 1; $attempt -le 4 -and -not $launched; $attempt += 1) {
    # Single-instance race: every non-CDP Codex instance must be gone first,
    # otherwise the new process forwards its argv to the dying instance and quits.
    [void](Clear-NonCdpCodex -CdpPort $selectedPort)
    # Electron keeps its single-instance pipe alive for a while after the
    # processes are killed. Launching inside that window drops the flags too.
    Start-Sleep -Seconds 3
    $windowStyle = if ($NoActivate) { 'Minimized' } else { 'Normal' }
    $newProcess = Start-Process -FilePath $exe -ArgumentList @("--remote-debugging-port=$selectedPort", '--remote-allow-origins=*') -WindowStyle $windowStyle -PassThru
    $newRootPid = $newProcess.Id
    $existingCdpPid = $newRootPid
    $timeout = if ($attempt -eq 1) { 30 } else { 15 }
    if (Wait-Cdp $selectedPort $timeout) {
      $launched = $true
    } else {
      Stop-Process -Id $newRootPid -Force -ErrorAction SilentlyContinue
      Stop-OtherCodexInstances 0 $selectedPort
    }
  }
  if (-not $launched) {
    try { Start-Process -FilePath $exe -WindowStyle $windowStyle } catch { }
    throw "Codex did not expose CDP on http://127.0.0.1:$selectedPort."
  }
}

Stop-ExistingInjector
$node = (Get-Command node -ErrorAction Stop).Source
$injector = Join-Path $Root 'injector.cjs'
$stdout = Join-Path $RuntimeDir 'injector.out.log'
$stderr = Join-Path $RuntimeDir 'injector.err.log'
Remove-Item -LiteralPath $stdout, $stderr -Force -ErrorAction SilentlyContinue
$arguments = @($injector, '--port', "$selectedPort", '--config', $ConfigPath)
if (-not $NoActivate) { $arguments += '--focus' }
if ($WallpaperId) { $arguments += @('--id', $WallpaperId) }
$process = Start-Process -FilePath $node -ArgumentList $arguments -WorkingDirectory $Root -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru
Set-Content -LiteralPath $PidFile -Value $process.Id -Encoding ascii

Write-Host "Codex wallpaper injector started (PID $($process.Id), CDP port $selectedPort)."
Write-Host "Logs: $stdout"

if (-not (Wait-InjectorApplied $stdout 45)) {
  Write-LauncherLog 'injector did not report an applied wallpaper'
  throw "Wallpaper injection did not complete. Check $stdout and $stderr."
}
Write-LauncherLog 'injector applied wallpaper'

if ($Restart -and -not $KeepExisting) {
  $keepPid = if ($newRootPid -gt 0) { $newRootPid } else { $existingCdpPid }
  if ($keepPid -gt 0) {
    Stop-OtherCodexInstances $keepPid $selectedPort
    Start-Sleep -Milliseconds 800
  }
}

if (-not $NoActivate) {
  Start-Sleep -Milliseconds 150
  $activated = $false
  $activator = Join-Path $Root 'CodexActivate.exe'
  if (Test-Path -LiteralPath $activator) {
    try {
      $activationLog = Join-Path $RuntimeDir 'activate.log'
      $appUserModelId = Get-CodexAppUserModelId
      $activation = Start-Process -FilePath $activator -ArgumentList @($appUserModelId, $activationLog) -WindowStyle Hidden -Wait -PassThru
      $activated = $activation.ExitCode -eq 0
    } catch { }
  }
  if (-not $activated -and -not (Focus-Codex $existingCdpPid)) {
    Write-Warning 'Codex was launched, but its window could not be brought to the foreground.'
  }
}

Write-Host "Codex wallpaper is active."