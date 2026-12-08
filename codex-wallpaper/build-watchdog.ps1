[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$Root=Split-Path -Parent $MyInvocation.MyCommand.Path
$Compiler=Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$Icon=Join-Path $Root 'assets\codex.ico'
$Source=Join-Path $Root 'src\CodexWallpaperWatchdog.cs'
$Output=Join-Path $Root 'CodexWallpaperWatchdog.exe'
$Response=Join-Path $env:TEMP ('CodexWallpaperWatchdog-'+[guid]::NewGuid().ToString('N')+'.rsp')
$Lines=@('/nologo','/target:winexe','/platform:x64','/optimize+','/r:System.Management.dll',('/out:"{0}"' -f $Output))
if(Test-Path -LiteralPath $Icon){$Lines+=('/win32icon:"{0}"' -f $Icon)}
$Lines+=('"{0}"' -f $Source)
Set-Content -LiteralPath $Response -Value $Lines -Encoding ascii
try{& $Compiler "@$Response"}finally{Remove-Item -LiteralPath $Response -Force -ErrorAction SilentlyContinue}
if($LASTEXITCODE -ne 0){throw 'Watchdog compilation failed.'}
Get-Item -LiteralPath $Output | Select-Object FullName,Length,LastWriteTime