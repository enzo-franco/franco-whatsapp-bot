$ErrorActionPreference = 'Stop'
$launcher = Join-Path $PSScriptRoot 'launch-bot.ps1'
if (-not (Test-Path -LiteralPath $launcher)) { throw 'Launcher missing. Run install-windows.ps1 to update the app.' }
& $launcher
