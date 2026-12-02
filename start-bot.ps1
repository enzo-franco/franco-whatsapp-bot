$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath $PSScriptRoot).Path
$node = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $node) { $node = Get-Command 'C:\Program Files\nodejs\node.exe' -ErrorAction SilentlyContinue }
if (-not $node) { throw 'Node.js not found. Run install-windows.ps1 first.' }
$running = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if (-not $running) {
    $updater = Join-Path $project 'update-bot.ps1'
    if (Test-Path -LiteralPath $updater) { & $updater }
    Start-Process -FilePath $node.Source -ArgumentList 'server.js' -WorkingDirectory $project -WindowStyle Hidden
}
for ($i = 0; $i -lt 30; $i++) {
    try { Invoke-WebRequest -Uri 'http://127.0.0.1:3000/api/state' -UseBasicParsing -TimeoutSec 2 | Out-Null; break } catch { Start-Sleep -Seconds 1 }
}
Start-Process 'http://127.0.0.1:3000'
