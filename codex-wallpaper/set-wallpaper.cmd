@echo off
if "%~1"=="" (
  echo Usage: set-wallpaper.cmd ^<wallpaper-id^>
  echo        set-wallpaper.cmd --follow
  exit /b 1
)
if "%~1"=="--follow" (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0set-wallpaper.ps1" -Id follow -Follow
) else (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0set-wallpaper.ps1" -Id "%~1"
)
