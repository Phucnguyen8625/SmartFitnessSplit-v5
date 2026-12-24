Option Explicit
Dim shell, fs, folder
Set shell = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
folder = fs.GetParentFolderName(WScript.ScriptFullName)
shell.CurrentDirectory = folder
' Expo runs in the same visible terminal as npm start.
shell.Run Chr(34) & fs.BuildPath(folder, "CHAY-APP.bat") & Chr(34), 1, False
