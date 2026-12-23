$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$target = Join-Path $env:LOCALAPPDATA 'Programs\StabileoConnect'
Get-Process 'Stabileo Connect' -ErrorAction SilentlyContinue | Stop-Process -Force
Get-Process 'Stabileo.Connect.Tekla*' -ErrorAction SilentlyContinue | Stop-Process -Force
if (Test-Path $target) { Remove-Item $target -Recurse -Force }
Copy-Item (Join-Path $here 'app') $target -Recurse
$installed = @()
foreach ($dir in Get-ChildItem (Join-Path $here 'revit') -Directory) {
  $addins = Join-Path $env:APPDATA "Autodesk\Revit\Addins\$($dir.Name)"
  if (-not (Test-Path (Split-Path $addins -Parent))) { continue }
  if (-not (Test-Path "C:\Program Files\Autodesk\Revit $($dir.Name)") -and -not (Test-Path $addins)) { continue }
  New-Item -ItemType Directory -Force $addins | Out-Null
  $dest = Join-Path $addins 'Stabileo.Connect'
  if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
  Copy-Item (Join-Path $dir.FullName 'Stabileo.Connect') $dest -Recurse
  Copy-Item (Join-Path $dir.FullName 'Stabileo.Connect.addin') $addins -Force
  $installed += "Revit $($dir.Name)"
}
$shell = New-Object -ComObject WScript.Shell
$link = $shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Programs')) 'Stabileo Connect.lnk'))
$link.TargetPath = Join-Path $target 'Stabileo Connect.exe'
$link.Save()
Start-Process (Join-Path $target 'Stabileo Connect.exe')
Write-Host "Stabileo Connect installed in $target"
if ($installed.Count) { Write-Host ("Revit add-in installed for: " + ($installed -join ', ')) } else { Write-Host 'No Revit found.' }
Write-Host 'The pairing code is in the tray icon (bottom right).'
