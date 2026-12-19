' Médiathèque Vertika : démarre le petit serveur local (invisible) puis ouvre la fenêtre
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
url = "http://localhost:4377"
Function Up()
  On Error Resume Next
  Set x = CreateObject("MSXML2.ServerXMLHTTP")
  x.setTimeouts 500, 500, 800, 800
  x.Open "GET", url & "/api/ping", False
  x.Send
  Up = (Err.Number = 0 And x.Status = 200)
End Function
If Not Up() Then
  sh.CurrentDirectory = dir
  sh.Run "node """ & dir & "\server.mjs""", 0, False
  For i = 1 To 40
    WScript.Sleep 250
    If Up() Then Exit For
  Next
End If
edge = sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%") & "\Microsoft\Edge\Application\msedge.exe"
If fso.FileExists(edge) Then
  sh.Run """" & edge & """ --app=" & url & " --window-size=1500,950", 1, False
Else
  sh.Run url, 1, False
End If
