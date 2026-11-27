# ==============================================================================
# INSTASITE (اینستاسایت) — POWERSHELL PRODUCTION DEPLOYMENT SCRIPT
# ==============================================================================
# Usage:
#   .\deploy\deploy.ps1
# ==============================================================================

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootDir = Split-Path -Parent $ScriptDir
Set-Location $RootDir

Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host "  INSTASITE (اینستاسایت) — Production Deployment (PowerShell)" -ForegroundColor Cyan
Write-Host "  Working directory: $RootDir" -ForegroundColor Cyan
Write-Host "==================================================================" -ForegroundColor Cyan

# 1. Prerequisites check
Write-Host "`n--- [1/6] Checking Prerequisites ---" -ForegroundColor Yellow
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Error "Node.js is not installed."
}
Write-Host "Node.js version: $(node -v)"

if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
    Write-Error "pnpm is not installed."
}
Write-Host "pnpm version: $(pnpm -v)"

$EnvFile = Join-Path $RootDir ".env.production"
if (-not (Test-Path $EnvFile)) {
    $EnvExample = Join-Path $ScriptDir ".env.production.example"
    Write-Warning ".env.production not found. Copying template from $EnvExample..."
    Copy-Item $EnvExample $EnvFile
    Write-Host "Please edit $EnvFile with your real values before deploying." -ForegroundColor Yellow
}

# 2. Storage
Write-Host "`n--- [2/6] Ensuring Storage Directories ---" -ForegroundColor Yellow
New-Item -ItemType Directory -Force -Path (Join-Path $RootDir "storage\logs") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $RootDir "storage\sites") | Out-Null
Write-Host "✓ Storage directories verified" -ForegroundColor Green

# 3. Dependencies
Write-Host "`n--- [3/6] Installing Dependencies ---" -ForegroundColor Yellow
pnpm install
Write-Host "✓ Dependencies installed" -ForegroundColor Green

# 4. Database migration
Write-Host "`n--- [4/6] Initializing & Migrating SQLite Database ---" -ForegroundColor Yellow
pnpm --filter "./packages/*" build
node deploy/init-db.mjs
Write-Host "✓ Database schema verified" -ForegroundColor Green

# 5. Build
Write-Host "`n--- [5/6] Building Production Bundles ---" -ForegroundColor Yellow
pnpm --filter "./apps/*" build
Write-Host "✓ Production bundles compiled" -ForegroundColor Green

# 6. Verification
Write-Host "`n--- [6/6] Verifying Frontend Dist ---" -ForegroundColor Yellow
$FrontendDist = Join-Path $RootDir "apps\pwacreat-web\dist\index.html"
if (Test-Path $FrontendDist) {
    Write-Host "✓ Frontend SPA static files verified ($FrontendDist)" -ForegroundColor Green
} else {
    Write-Error "Frontend dist/index.html is missing!"
}

Write-Host "`n==================================================================" -ForegroundColor Cyan
Write-Host "  ✓ INSTASITE DEPLOYMENT COMPLETE" -ForegroundColor Green
Write-Host "==================================================================" -ForegroundColor Cyan
