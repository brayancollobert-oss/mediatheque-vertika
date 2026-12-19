# Ouvre la fenêtre Windows « Enregistrer sous » au premier plan et renvoie le chemin choisi (vide si annulé)
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true; $owner.ShowInTaskbar = $false; $owner.Opacity = 0
$owner.StartPosition = 'CenterScreen'; $owner.Size = New-Object System.Drawing.Size(1, 1)
$owner.Show(); $owner.Activate()
$d = New-Object System.Windows.Forms.SaveFileDialog
$d.Title = 'Télécharger la vidéo'
$d.FileName = $env:MEDIA_NAME
$ext = [IO.Path]::GetExtension($env:MEDIA_NAME)
$d.Filter = "Vidéo (*$ext)|*$ext|Tous les fichiers (*.*)|*.*"
$d.InitialDirectory = [Environment]::GetFolderPath('Desktop')
$d.OverwritePrompt = $true
if ($d.ShowDialog($owner) -eq 'OK') { Write-Output $d.FileName }
$owner.Close()
