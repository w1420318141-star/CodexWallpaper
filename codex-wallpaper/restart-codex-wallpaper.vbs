Option Explicit
Dim shell, fso, root
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(WScript.ScriptFullName)
WScript.Sleep 15000
shell.Run """" & root & "\CodexWallpaperBoot.exe""", 0, False
WScript.Sleep 3000
shell.Run "node.exe """ & root & "\open-wallpaper-panel.cjs""", 0, False