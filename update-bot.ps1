$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath $PSScriptRoot).Path
$versionFile = Join-Path $project '.bot-version'
$apiHeaders = @{ 'User-Agent' = 'Franco-WhatsApp-Bot-Updater'; 'Accept' = 'application/vnd.github+json' }

try {
    $latest = Invoke-RestMethod -Uri 'https://api.github.com/repos/enzo-franco/franco-whatsapp-bot/commits/main' -Headers $apiHeaders -TimeoutSec 12
    $sha = [string]$latest.sha
    $current = if (Test-Path -LiteralPath $versionFile) { Get-Content -LiteralPath $versionFile -Raw } else { '' }
    if ($sha -and $sha -eq $current.Trim()) { return }

    $temp = Join-Path ([IO.Path]::GetTempPath()) ('franco-whatsapp-bot-' + [guid]::NewGuid().ToString('N'))
    $zip = Join-Path $temp 'source.zip'
    $extract = Join-Path $temp 'source'
    New-Item -ItemType Directory -Path $extract -Force | Out-Null
    try {
        Invoke-WebRequest -Uri 'https://github.com/enzo-franco/franco-whatsapp-bot/archive/refs/heads/main.zip' -UseBasicParsing -OutFile $zip -TimeoutSec 60
        Expand-Archive -LiteralPath $zip -DestinationPath $extract -Force
        $source = Get-ChildItem -LiteralPath $extract -Directory | Select-Object -First 1
        if (-not $source) { throw 'The downloaded update did not contain the project folder.' }

        $files = @('.gitignore','README.md','install-windows.ps1','launch-bot.ps1','messages.js','messages.test.js','package.json','package-lock.json','register-task.ps1','run-hidden.vbs','scheduler.js','scheduler.test.js','server.js','start-bot.ps1','update-bot.ps1')
        $dependenciesChanged = $false
        foreach ($name in $files) {
            $from = Join-Path $source.FullName $name
            if (Test-Path -LiteralPath $from) {
                if ($name -eq 'package-lock.json' -and (Test-Path -LiteralPath (Join-Path $project $name))) {
                    $hasher = [System.Security.Cryptography.SHA256]::Create()
                    try {
                        $sourceHash = [Convert]::ToBase64String($hasher.ComputeHash([IO.File]::ReadAllBytes($from)))
                        $installedHash = [Convert]::ToBase64String($hasher.ComputeHash([IO.File]::ReadAllBytes((Join-Path $project $name))))
                        $dependenciesChanged = $sourceHash -ne $installedHash
                    } finally { $hasher.Dispose() }
                }
                Copy-Item -LiteralPath $from -Destination (Join-Path $project $name) -Force
            }
        }
        $publicSource = Join-Path $source.FullName 'public'
        if (Test-Path -LiteralPath $publicSource) { Copy-Item -Path (Join-Path $publicSource '*') -Destination (Join-Path $project 'public') -Recurse -Force }

        if ($dependenciesChanged) {
            $node = Get-Command node.exe -ErrorAction SilentlyContinue
            if (-not $node) { $node = Get-Command 'C:\Program Files\nodejs\node.exe' -ErrorAction SilentlyContinue }
            if ($node) {
                $npm = Join-Path (Split-Path $node.Source) 'npm.cmd'
                Push-Location $project
                try { & $npm install --omit=dev; if ($LASTEXITCODE -ne 0) { throw 'Dependency update failed.' } }
                finally { Pop-Location }
            }
        }
        Set-Content -LiteralPath $versionFile -Value $sha -NoNewline

        # The launcher that called this updater may itself be an older copy.
        # Stop the old server here so that launcher will start the freshly
        # downloaded server code when it continues.
        $listeners = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
        $serverState = $null
        try { $serverState = Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/state' -TimeoutSec 3 } catch {}
        if ($listeners -and $serverState -and $serverState.PSObject.Properties.Name -contains 'connection') {
            $listeners.OwningProcess | Sort-Object -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
        }
    } finally {
        if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Recurse -Force }
    }
} catch {
    Write-Warning "Could not check for updates; starting the installed version. $($_.Exception.Message)"
}
