$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath $PSScriptRoot).Path
$node = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $node) { $node = Get-Command 'C:\Program Files\nodejs\node.exe' -ErrorAction SilentlyContinue }
if (-not $node) { throw 'Node.js not found. Run Instalar Franco WhatsApp Bot.bat first.' }

# Check for updates even when an older bot process is already listening.
$versionFile = Join-Path $project '.bot-version'
$versionBefore = if (Test-Path -LiteralPath $versionFile) { (Get-Content -LiteralPath $versionFile -Raw).Trim() } else { '' }
$updater = Join-Path $project 'update-bot.ps1'
if (Test-Path -LiteralPath $updater) { & $updater }
$versionAfter = if (Test-Path -LiteralPath $versionFile) { (Get-Content -LiteralPath $versionFile -Raw).Trim() } else { '' }
$updated = $versionAfter -and $versionAfter -ne $versionBefore

$running = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if ($running) {
    $state = $null
    try { $state = Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/state' -TimeoutSec 3 } catch {}
    $staleCacheError = $state -and $state.connection -eq 'error' -and $state.connectionError -match 'cache'
    $serverNeedsUpdate = $state -and $state.appVersion -ne $versionAfter
    if ($updated -or $serverNeedsUpdate -or $staleCacheError) {
        $running.OwningProcess | Sort-Object -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
        Start-Sleep -Seconds 2
        $running = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
    }
}

if (-not $running) {
    if (-not $env:CHROME_PATH) {
        $browser = & $node.Source -e "try { const fs = require('node:fs'); const p = require('puppeteer').executablePath(); if (fs.existsSync(p)) process.stdout.write(p) } catch {}"
        if (-not $browser -or -not (Test-Path -LiteralPath $browser)) {
            $candidates = @(
                (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
                (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe'),
                (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'),
                (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe')
            )
            $systemBrowser = $candidates | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
            if ($systemBrowser) { $env:CHROME_PATH = $systemBrowser }
        }
        if (-not $env:CHROME_PATH -and $browser -and (Test-Path -LiteralPath $browser)) { $env:CHROME_PATH = $browser }
    }
    Start-Process -FilePath $node.Source -ArgumentList 'server.js' -WorkingDirectory $project -WindowStyle Hidden
}

for ($i = 0; $i -lt 30; $i++) {
    try { Invoke-WebRequest -Uri 'http://127.0.0.1:3000/api/state' -UseBasicParsing -TimeoutSec 2 | Out-Null; break }
    catch { Start-Sleep -Seconds 1 }
}
Start-Process 'http://127.0.0.1:3000'
