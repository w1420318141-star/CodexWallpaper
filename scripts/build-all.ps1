[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$Root=Split-Path -Parent $PSScriptRoot
$App=Join-Path $Root 'codex-wallpaper'
& (Join-Path $App 'build-boot.ps1')
& (Join-Path $App 'build-activate.ps1')
& (Join-Path $App 'build-watchdog.ps1')