[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$Root=Split-Path -Parent $MyInvocation.MyCommand.Path
$Compiler=Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$Source=Join-Path $Root 'src\CodexActivate.cs'
$Output=Join-Path $Root 'CodexActivate.exe'
$Response=Join-Path $env:TEMP ('CodexActivate-'+[guid]::NewGuid().ToString('N')+'.rsp')
$Lines=@('/nologo','/target:winexe','/platform:x64','/optimize+',('/out:"{0}"' -f $Output),('"{0}"' -f $Source))
Set-Content -LiteralPath $Response -Value $Lines -Encoding ascii
try{& $Compiler "@$Response"}finally{Remove-Item -LiteralPath $Response -Force -ErrorAction SilentlyContinue}
if($LASTEXITCODE -ne 0){throw 'Activation helper compilation failed.'}
Get-Item -LiteralPath $Output | Select-Object FullName,Length,LastWriteTime