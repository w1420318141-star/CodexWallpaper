[CmdletBinding()]
param([switch]$Uninstall)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Runtime = Join-Path $Root '.runtime'
$PidFile = Join-Path $Runtime 'watcher.pid'
$CooldownFile = Join-Path $Runtime 'watcher-cooldown.txt'
$Watchdog = Join-Path $Root 'CodexWallpaperWatchdog.exe'
$WatchdogSource = Join-Path $Root 'src\CodexWallpaperWatchdog.cs'
$BuildScript = Join-Path $Root 'build-watchdog.ps1'
$TaskName = 'Codex Wallpaper Watchdog'
$Startup = [Environment]::GetFolderPath('Startup')
$LegacyShortcut = Join-Path $Startup 'Codex Wallpaper Auto Launch.lnk'
New-Item -ItemType Directory -Path $Runtime -Force | Out-Null

function Stop-Watcher {
  try { Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue } catch { }
  if (Test-Path -LiteralPath $PidFile) {
    try {
      $watcherPid = [int]((Get-Content -LiteralPath $PidFile -Raw).Trim())
      if ($watcherPid -gt 0) { Stop-Process -Id $watcherPid -Force -ErrorAction SilentlyContinue }
    } catch { }
  }
  Get-Process -Name CodexWallpaperWatchdog -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
}

Stop-Watcher
if ($Uninstall) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $LegacyShortcut -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $CooldownFile -Force -ErrorAction SilentlyContinue
  Write-Host 'Codex wallpaper watchdog disabled.'
  exit 0
}

if (-not (Test-Path -LiteralPath $Watchdog) -or ((Get-Item -LiteralPath $WatchdogSource).LastWriteTimeUtc -gt (Get-Item -LiteralPath $Watchdog).LastWriteTimeUtc)) {
  & $BuildScript
}
if (-not (Test-Path -LiteralPath $Watchdog)) { throw "Watchdog not found: $Watchdog" }
Remove-Item -LiteralPath $LegacyShortcut -Force -ErrorAction SilentlyContinue

$userId = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$action = New-ScheduledTaskAction -Execute $Watchdog -WorkingDirectory $Root
$logonTrigger = New-ScheduledTaskTrigger -AtLogOn -User $userId
$principal = New-ScheduledTaskPrincipal -UserId $userId -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Days 3650) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $logonTrigger -Principal $principal -Settings $settings -Description 'Silent Codex wallpaper watchdog. Starts the wallpaper build at login and repairs normal or broken Codex instances.' -Force | Out-Null
$backup = Join-Path $Runtime 'CodexWallpaperWatchdog.xml'
Export-ScheduledTask -TaskName $TaskName | Set-Content -LiteralPath $backup -Encoding utf8
Start-ScheduledTask -TaskName $TaskName
Start-Sleep -Seconds 2

$task = Get-ScheduledTask -TaskName $TaskName
$info = Get-ScheduledTaskInfo -TaskName $TaskName
Write-Host "Codex wallpaper watchdog installed: $TaskName"
Write-Host "State: $($task.State); LastResult: $($info.LastTaskResult)"
Write-Host "Watchdog: $Watchdog"