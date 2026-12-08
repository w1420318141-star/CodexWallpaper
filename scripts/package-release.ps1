[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$Root=Split-Path -Parent $PSScriptRoot
$AppRoot=Join-Path $Root 'codex-wallpaper'
$Version=(Get-Content -LiteralPath (Join-Path $AppRoot 'package.json') -Raw | ConvertFrom-Json).version
$Dist=Join-Path $Root 'dist'
$Stage=Join-Path $Dist "CodexWallpaper-$Version"
$Zip=Join-Path $Dist "CodexWallpaper-$Version.zip"
New-Item -ItemType Directory -Path $Dist -Force | Out-Null
if(Test-Path -LiteralPath $Stage){Remove-Item -LiteralPath $Stage -Recurse -Force}
if(Test-Path -LiteralPath $Zip){Remove-Item -LiteralPath $Zip -Force}
New-Item -ItemType Directory -Path $Stage -Force | Out-Null
foreach($file in @('README.md','LICENSE','CHANGELOG.md','SECURITY.md','CONTRIBUTING.md','THIRD_PARTY_NOTICES.md','PUBLISHING.md','update.json','install.cmd','uninstall.cmd')){Copy-Item -LiteralPath (Join-Path $Root $file) -Destination $Stage -Force}
Copy-Item -LiteralPath (Join-Path $Root 'docs') -Destination $Stage -Recurse -Force
function Copy-Clean([string]$Source,[string]$Destination,[string[]]$ExtraExclude=@()){
  New-Item -ItemType Directory -Path $Destination -Force | Out-Null
  $xd=@('.runtime','backups','.git','node_modules','dist') + $ExtraExclude
  $xf=@('config.json','*.exe','*.lnk','*.log','custom-art.*')
  & robocopy $Source $Destination /E /XD @xd /XF @xf /NFL /NDL /NJH /NJS /NP | Out-Null
  if($LASTEXITCODE -ge 8){throw "robocopy failed: $LASTEXITCODE"}
}
Copy-Clean $AppRoot (Join-Path $Stage 'codex-wallpaper')
Copy-Clean (Join-Path $Root 'we-wallpaper') (Join-Path $Stage 'we-wallpaper')
Copy-Item -LiteralPath (Join-Path $Root 'scripts') -Destination $Stage -Recurse -Force
& (Join-Path $Stage 'scripts\build-all.ps1')
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::CreateFromDirectory($Stage, $Zip, [IO.Compression.CompressionLevel]::Optimal, $false)
$hash=(Get-FileHash -LiteralPath $Zip -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -LiteralPath ($Zip + '.sha256') -Value "$hash  $(Split-Path -Leaf $Zip)" -Encoding ascii
Write-Host "Release archive: $Zip"
Write-Host "SHA256: $hash"