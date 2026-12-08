[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$Id,
  [switch]$Follow
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$ConfigPath = Join-Path $Root 'config.json'
$config = Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json
$config.wallpaperId = if ($Follow) { $null } else { $Id }
$config.filePath = $null
$config.followWallpaperEngineSelection = [bool]$Follow
$json = $config | ConvertTo-Json -Depth 8
[System.IO.File]::WriteAllText($ConfigPath, $json, (New-Object System.Text.UTF8Encoding($false)))

if ($Follow) {
  Write-Host 'Codex wallpaper now follows the current Wallpaper Engine panel selection.'
} else {
  Write-Host "Codex wallpaper set to ID $Id. The running injector will reload it automatically."
}
