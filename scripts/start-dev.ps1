<#
    Starts the Marketing AutoPilot backend and opens the dashboard.

    Usage:
        .\scripts\start-dev.ps1
        .\scripts\start-dev.ps1 -Port 8080
#>

param(
    [int]$Port = 8000
)

$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$server   = Join-Path $repoRoot 'backend-services\server.py'

if (-not (Test-Path $server)) {
    Write-Error "Backend not found at $server"
}

$python = (Get-Command python -ErrorAction SilentlyContinue).Source
if (-not $python) {
    $python = (Get-Command py -ErrorAction SilentlyContinue).Source
}
if (-not $python) {
    Write-Error "Python was not found on PATH. Install it from https://python.org"
}

Write-Host "Starting backend on port $Port ..." -ForegroundColor Cyan
Start-Process "http://localhost:$Port/"

& $python $server --port $Port
