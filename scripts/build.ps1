<#
.SYNOPSIS
    Verbose local build and launch script for Thoth IDE.

.PARAMETER Run
    Launch Thoth IDE (Electron) after a successful build.

.PARAMETER SkipTests
    Skip running workspace tests during the build.

.PARAMETER SkipInstall
    Skip npm dependency installation even if node_modules is missing.

.PARAMETER Clean
    Clean previous build outputs before building.
#>
[CmdletBinding()]
param(
    [switch]$Run,
    [switch]$SkipTests,
    [switch]$SkipInstall,
    [switch]$Clean
)

$ErrorActionPreference = 'Stop'
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Stopwatch = [System.Diagnostics.Stopwatch]::StartNew()

function Write-Step {
    param([string]$Message)
    $ts = (Get-Date).ToString('HH:mm:ss')
    Write-Host "`n[$ts] === $Message ===" -ForegroundColor Yellow
}

function Write-Info {
    param([string]$Message)
    $ts = (Get-Date).ToString('HH:mm:ss')
    Write-Host "[$ts] $Message" -ForegroundColor Cyan
}

function Invoke-CheckedCommand {
    param(
        [string]$Label,
        [string]$Command
    )
    Write-Info "Executing: $Command"
    Invoke-Expression $Command
    if ($LASTEXITCODE -ne 0) {
        throw "$Label failed with exit code $LASTEXITCODE"
    }
    Write-Info "$Label completed successfully."
}

Push-Location $RepoRoot
try {
    Write-Step "Thoth IDE Build Pipeline"
    Write-Info "Repository Root : $RepoRoot"
    Write-Info "Switches        : Run=$Run | SkipTests=$SkipTests | SkipInstall=$SkipInstall | Clean=$Clean"

    Write-Step "Checking Prerequisites"
    $nodeVer = & node -v
    $npmVer = & npm -v
    Write-Info "Node.js : $nodeVer"
    Write-Info "npm     : $npmVer"

    if ($Clean) {
        Write-Step "Cleaning Build Artifacts"
        Invoke-CheckedCommand -Label "Clean workspaces" -Command "npm run clean"
    }

    if (-not $SkipInstall -and -not (Test-Path (Join-Path $RepoRoot 'node_modules'))) {
        Write-Step "Installing Dependencies"
        Invoke-CheckedCommand -Label "npm install" -Command "npm install --ignore-scripts"
    }
    elseif ($SkipInstall) {
        Write-Info "Skipping dependency installation (-SkipInstall)."
    }
    else {
        Write-Info "node_modules present; skipping npm install."
    }

    Write-Step "Wiring Thoth Crane/Ibis Icons"
    $iconSrcDir = Join-Path $RepoRoot 'apps\electron-app\resources\icons'
    $themeStyleDir = Join-Path $RepoRoot 'packages\thoth-theme\src\browser\style'
    $svgSrc = Join-Path $iconSrcDir 'thoth-icon.svg'
    if (Test-Path $svgSrc) {
        Copy-Item $svgSrc (Join-Path $themeStyleDir 'thoth-icon.svg') -Force
        Write-Info "Synced thoth-icon.svg to theme package."
    }

    Write-Step "Building Thoth Workspace Packages"
    Invoke-CheckedCommand -Label "Build packages" -Command "npm run build:packages"

    if (-not $SkipTests) {
        Write-Step "Running Workspace Tests"
        Invoke-CheckedCommand -Label "Workspace tests" -Command "npm test --workspaces --if-present"
    }
    else {
        Write-Info "Skipping tests (-SkipTests)."
    }

    Write-Step "Building Electron Application Bundle"
    Invoke-CheckedCommand -Label "Build Electron app" -Command "npm run build:app"

    $backendIconDir = Join-Path $RepoRoot 'apps\electron-app\lib\backend\resources\icons'
    if (Test-Path $iconSrcDir) {
        New-Item -ItemType Directory -Path $backendIconDir -Force | Out-Null
        Copy-Item (Join-Path $iconSrcDir '*') $backendIconDir -Force
        Write-Info "Copied Thoth icons (.svg, .png, .ico) to Electron backend resources."
    }

    $mediaSrcDir = Join-Path $RepoRoot 'apps\electron-app\resources\media'
    $frontendMediaDir = Join-Path $RepoRoot 'apps\electron-app\lib\frontend\resources\media'
    if (Test-Path $mediaSrcDir) {
        New-Item -ItemType Directory -Path $frontendMediaDir -Force | Out-Null
        Copy-Item (Join-Path $mediaSrcDir '*') $frontendMediaDir -Force
        Write-Info "Copied Thoth media assets to Electron frontend resources."
    }

    $elapsed = $Stopwatch.Elapsed.ToString('mm\:ss\.ff')
    Write-Step "Build Succeeded in $elapsed"

    if ($Run) {
        Write-Step "Launching Thoth IDE (Electron)"
        Invoke-CheckedCommand -Label "Start Thoth IDE" -Command "npm start"
    }
}
catch {
    Write-Host "`n[ERROR] $_" -ForegroundColor Red
    exit 1
}
finally {
    Pop-Location
}
