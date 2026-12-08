[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Framework = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319'
$Compiler = Join-Path $Framework 'csc.exe'
if (-not (Test-Path -LiteralPath $Compiler)) { throw 'csc.exe was not found.' }
$Icon = Join-Path $Root 'assets\codex.ico'
if (-not (Test-Path -LiteralPath $Icon)) { throw 'Codex icon was not found at assets\codex.ico.' }
$Output = Join-Path $Root 'CodexWallpaperBoot.exe'
$Source = Join-Path $Root 'src\CodexWallpaperBoot.cs'
$Response = Join-Path $env:TEMP ('CodexWallpaperBoot-' + [guid]::NewGuid().ToString('N') + '.rsp')
$Lines = @('/nologo', '/target:winexe', '/platform:x64', '/optimize+', ('/out:"{0}"' -f $Output))
if (Test-Path -LiteralPath $Icon) { $Lines += ('/win32icon:"{0}"' -f $Icon) }
$Lines += ('"{0}"' -f $Source)
Set-Content -LiteralPath $Response -Value $Lines -Encoding ascii
try { & $Compiler "@$Response" } finally { Remove-Item -LiteralPath $Response -Force -ErrorAction SilentlyContinue }
if ($LASTEXITCODE -ne 0) { throw 'Wrapper compilation failed.' }
Get-Item -LiteralPath $Output | Select-Object FullName,Length,LastWriteTime
