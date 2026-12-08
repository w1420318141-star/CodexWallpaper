@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0codex-wallpaper\install.ps1" -Uninstall %*
echo.
pause