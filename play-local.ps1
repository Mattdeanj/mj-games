$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$nodePath = 'C:\Users\mattd\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
$tsNodeCli = Join-Path $repoRoot 'node_modules\ts-node\dist\bin.js'

if (-not (Test-Path $nodePath)) {
  throw "Bundled Node runtime not found at $nodePath"
}

if (-not (Test-Path $tsNodeCli)) {
  throw "ts-node CLI not found at $tsNodeCli"
}

Set-Location $repoRoot

$env:PORT = '3000'
$env:JWT_SECRET = 'change-me'
$env:BASE_PATH = '/navalwarfare'
$env:DB_PATH = './data/naval_warfare.db'

Write-Host ''
Write-Host 'Starting Naval Warfare on http://localhost:3000/navalwarfare'
Write-Host 'Keep this window open while you test.'
Write-Host ''

& $nodePath $tsNodeCli 'server/index.ts'
