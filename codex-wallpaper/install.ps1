[CmdletBinding()]
param(
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'CodexWallpaper'),
  [switch]$NoShortcuts,
  [switch]$NoAutostart,
  [switch]$NoLaunch,
  [switch]$Uninstall,
  [switch]$RemoveData
)

$ErrorActionPreference = 'Stop'
$SourceRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$Workspace = Split-Path -Parent $SourceRoot
$AppRoot = Join-Path $InstallDir 'app'
$TargetCodex = Join-Path $AppRoot 'codex-wallpaper'
$TargetWe = Join-Path $AppRoot 'we-wallpaper'
$Desktop = [Environment]::GetFolderPath('Desktop')
$Programs = [Environment]::GetFolderPath('Programs')
$DesktopLink = Join-Path $Desktop 'Codex 壁纸.lnk'
$StartMenuLink = Join-Path $Programs 'Codex 壁纸.lnk'
$TaskName = 'Codex Wallpaper Watchdog'

function Stop-InstalledRuntime {
  try { Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue } catch { }
  Get-Process -Name CodexWallpaperWatchdog -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  $pidFile = Join-Path $TargetCodex '.runtime\injector.pid'
  if (Test-Path -LiteralPath $pidFile) {
    try {
      $injectorPid = [int]((Get-Content -LiteralPath $pidFile -Raw).Trim())
      if ($injectorPid -gt 0) { Stop-Process -Id $injectorPid -Force -ErrorAction SilentlyContinue }
    } catch { }
  }
}

function Remove-Shortcuts {
  Remove-Item -LiteralPath $DesktopLink -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $StartMenuLink -Force -ErrorAction SilentlyContinue
}

function New-CodexShortcut([string]$Path, [string]$Target) {
  if (Test-Path -LiteralPath $Path) { Remove-Item -LiteralPath $Path -Force }
  $shell = New-Object -ComObject WScript.Shell
  $shortcut = $shell.CreateShortcut($Path)
  $shortcut.TargetPath = $Target
  $shortcut.WorkingDirectory = $TargetCodex
  $shortcut.IconLocation = "$Target,0"
  $shortcut.Description = '启动带壁纸的 Codex'
  $shortcut.Save()
  if ($shell.CreateShortcut($Path).TargetPath -ne $Target) { throw "快捷方式创建失败：$Path" }
}

function Copy-SelectedFiles([string]$Source, [string]$Destination, [string[]]$Directories, [string[]]$Files) {
  New-Item -ItemType Directory -Path $Destination -Force | Out-Null
  foreach ($directory in $Directories) {
    $from = Join-Path $Source $directory
    if (Test-Path -LiteralPath $from) { Copy-Item -LiteralPath $from -Destination $Destination -Recurse -Force }
  }
  foreach ($pattern in $Files) {
    Get-ChildItem -LiteralPath $Source -File -Filter $pattern -ErrorAction SilentlyContinue |
      Where-Object { $_.Name -notin @('stream-test.cjs', 'test-mse.cjs', 'config.json') } |
      ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $Destination -Force }
  }
}

if ($Uninstall) {
  Stop-InstalledRuntime
  if (Test-Path -LiteralPath (Join-Path $TargetCodex 'install-auto-launch.ps1')) {
    try { & (Join-Path $TargetCodex 'install-auto-launch.ps1') -Uninstall | Out-Null } catch { }
  }
  Remove-Shortcuts
  if ($RemoveData -and (Test-Path -LiteralPath $InstallDir)) {
    $resolved = (Resolve-Path -LiteralPath $InstallDir).Path
    $allowed = [IO.Path]::GetFullPath($InstallDir)
    if ($resolved -ne $allowed) { throw "拒绝删除异常路径：$resolved" }
    Remove-Item -LiteralPath $InstallDir -Recurse -Force
  }
  Write-Host 'Codex Wallpaper 已卸载。'
  if (-not $RemoveData) { Write-Host "配置和程序仍保留在：$InstallDir" }
  exit 0
}

if (-not (Test-Path -LiteralPath (Join-Path $Workspace 'we-wallpaper'))) {
  throw "缺少同级 we-wallpaper 目录。请保持 codex-wallpaper 与 we-wallpaper 位于同一目录。"
}
$nodeCommand = Get-Command node -ErrorAction Stop
$nodeVersion = [version](& $nodeCommand.Source -p "process.versions.node")
if ($nodeVersion -lt [version]'22.0.0') { throw "需要 Node.js 22 或更高版本，当前为 $nodeVersion" }
$ffmpeg = Get-Command ffmpeg -ErrorAction SilentlyContinue
if (-not $ffmpeg) { Write-Warning '未找到 FFmpeg。小视频和 GIF 可用，但大视频流式播放会回退为静态预览。' }

Stop-InstalledRuntime
Remove-Shortcuts
New-Item -ItemType Directory -Path $TargetCodex, $TargetWe -Force | Out-Null

$previousConfig = Join-Path $TargetCodex 'config.json'
$savedConfig = $null
if (Test-Path -LiteralPath $previousConfig) {
  try { $savedConfig = Get-Content -LiteralPath $previousConfig -Raw | ConvertFrom-Json } catch { }
}

Copy-SelectedFiles $SourceRoot $TargetCodex @('lib', 'assets', 'src') @('*.ps1', '*.cjs', '*.cmd', '*.vbs', '*.json', '*.lnk', '*.exe', '*.md', '.gitignore')
Copy-SelectedFiles (Join-Path $Workspace 'we-wallpaper') $TargetWe @('lib', 'mcp', 'scripts', 'skills', '.codex-plugin', 'assets') @('.mcp.json', 'package.json', 'README.md')

if ($savedConfig) {
  $savedConfig | ConvertTo-Json -Depth 20 | Set-Content -LiteralPath (Join-Path $TargetCodex 'config.json') -Encoding utf8
} else {
  $configSource = Join-Path $TargetCodex 'config.default.json'
  if (-not (Test-Path -LiteralPath $configSource)) { $configSource = Join-Path $TargetCodex 'config.json' }
  if (-not (Test-Path -LiteralPath $configSource)) { throw '缺少 config.default.json' }
  $config = Get-Content -LiteralPath $configSource -Raw | ConvertFrom-Json
  $config.wallpaperId = $null
  $config.followWallpaperEngineSelection = $true
  $config.enabled = $true
  $config.artImagePath = $null
  $config.autoCheckUpdates = $false
  $config.updateManifestUrl = ''
  $config | ConvertTo-Json -Depth 20 | Set-Content -LiteralPath (Join-Path $TargetCodex 'config.json') -Encoding utf8
}

& (Join-Path $TargetCodex 'build-boot.ps1') | Out-Null
& (Join-Path $TargetCodex 'build-activate.ps1') | Out-Null
& (Join-Path $TargetCodex 'build-watchdog.ps1') | Out-Null

if (-not $NoShortcuts) {
  New-CodexShortcut $DesktopLink (Join-Path $TargetCodex 'CodexWallpaperBoot.exe')
  New-CodexShortcut $StartMenuLink (Join-Path $TargetCodex 'CodexWallpaperBoot.exe')
}

if (-not $NoAutostart) {
  & (Join-Path $TargetCodex 'install-auto-launch.ps1')
}
if (-not $NoLaunch) {
  Start-Process -FilePath (Join-Path $TargetCodex 'CodexWallpaperBoot.exe') -WorkingDirectory $TargetCodex
}

Write-Host "Codex Wallpaper 已安装到：$InstallDir"
Write-Host "程序目录：$TargetCodex"
Write-Host "配置：$(Join-Path $TargetCodex 'config.json')"
Write-Host '启动时守护会自动带壁纸打开 Codex，并修复普通实例或注入器掉线。'