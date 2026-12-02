$ErrorActionPreference = 'Stop'
$sourceProject = (Resolve-Path -LiteralPath $PSScriptRoot).Path
$project = Join-Path $env:LOCALAPPDATA 'Programs\Franco WhatsApp Bot'
$node = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $node) {
    $winget = Get-Command winget.exe -ErrorAction SilentlyContinue
    if (-not $winget) { throw 'Node.js is not installed and winget is unavailable. Install Node.js LTS from https://nodejs.org, then run this installer again.' }
    Write-Host 'Installing Node.js LTS...'
    & $winget.Source install --id OpenJS.NodeJS.LTS --exact --accept-package-agreements --accept-source-agreements
    if ($LASTEXITCODE -ne 0) { throw 'Node.js installation did not complete. Install Node.js LTS and run this installer again.' }
    $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
    $node = Get-Command node.exe -ErrorAction SilentlyContinue
    if (-not $node) { throw 'Node.js was installed. Close and reopen PowerShell, then run install-windows.ps1 again.' }
}
$npm = Join-Path (Split-Path $node.Source) 'npm.cmd'
New-Item -ItemType Directory -Path $project -Force | Out-Null
$excluded = @('node_modules','data','.wwebjs_auth','.wwebjs_cache','.git','.bot-version','.env')
if ($sourceProject.TrimEnd('\') -ine $project.TrimEnd('\')) {
    Get-ChildItem -LiteralPath $sourceProject -Force |
        Where-Object { $excluded -notcontains $_.Name } |
        ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $project -Recurse -Force }
}
Write-Host 'Installing bot dependencies...'
Push-Location $project
try { & $npm install; if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' } }
finally { Pop-Location }
$desktop = [Environment]::GetFolderPath('Desktop')
$shortcutPath = Join-Path $desktop 'Franco WhatsApp Bot.lnk'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
$shortcut.Arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + (Join-Path $project 'launch-bot.ps1') + '"'
$shortcut.WorkingDirectory = $project
$shortcut.Description = 'Start Franco WhatsApp Bot and open its dashboard.'
$shortcut.IconLocation = (Join-Path $project 'public\bot.ico') + ',0'
$shortcut.Save()
Write-Host 'Installation complete. Use the Franco WhatsApp Bot shortcut on your desktop.'
