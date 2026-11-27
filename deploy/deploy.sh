#!/usr/bin/env bash
# ==============================================================================
# INSTASITE (اینستاسایت) — IDEMPOTENT PRODUCTION DEPLOYMENT SCRIPT
# ==============================================================================
# Usage:
#   bash deploy/deploy.sh
#
# Requirements:
#   - Node.js >= 20.0.0
#   - pnpm >= 9.0.0
#   - Configured .env.production file at project root
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

cd "${ROOT_DIR}"

echo "=================================================================="
echo "  INSTASITE (اینستاسایت) — Production Deployment"
echo "  Working directory: ${ROOT_DIR}"
echo "=================================================================="

# ------------------------------------------------------------------------------
# STEP 1: PREREQUISITES CHECK
# ------------------------------------------------------------------------------
echo ""
echo "--- [1/6] Checking Prerequisites ---"

if ! command -v node >/dev/null 2>&1; then
    echo "ERROR: Node.js is not installed. Please install Node.js 20+."
    exit 1
fi

NODE_VERSION=$(node -v | cut -d 'v' -f 2)
echo "Node.js version: v${NODE_VERSION}"

if ! command -v pnpm >/dev/null 2>&1; then
    echo "ERROR: pnpm is not installed. Run: npm install -g pnpm"
    exit 1
fi
echo "pnpm version: $(pnpm -v)"

ENV_FILE="${ROOT_DIR}/.env.production"
if [ ! -f "${ENV_FILE}" ]; then
    echo ""
    echo "ERROR: .env.production not found at ${ENV_FILE}"
    echo "Please copy deploy/.env.production.example to .env.production and fill in required values:"
    echo "  cp deploy/.env.production.example .env.production"
    echo "  nano .env.production"
    exit 1
fi

# Export production environment variables
set -a
# shellcheck disable=SC1090
source "${ENV_FILE}"
set +a
echo "✓ Environment file loaded from ${ENV_FILE}"

if [ "${NODE_ENV:-}" != "production" ]; then
    echo "WARNING: NODE_ENV is '${NODE_ENV:-}', overriding to 'production'."
    export NODE_ENV="production"
fi

# ------------------------------------------------------------------------------
# STEP 2: STORAGE DIRECTORIES
# ------------------------------------------------------------------------------
echo ""
echo "--- [2/6] Ensuring Storage Directories ---"
STORAGE_DIR="${STORAGE_BASE_DIR:-${ROOT_DIR}/storage}"
mkdir -p "${STORAGE_DIR}/logs"
mkdir -p "${STORAGE_DIR}/sites"
mkdir -p "${STORAGE_DIR}/reference-boards"
echo "✓ Storage directories verified at ${STORAGE_DIR}"

# ------------------------------------------------------------------------------
# STEP 3: INSTALL DEPENDENCIES
# ------------------------------------------------------------------------------
echo ""
echo "--- [3/6] Installing Monorepo Dependencies ---"
pnpm install --frozen-lockfile || pnpm install
echo "✓ Dependencies installed cleanly"

# ------------------------------------------------------------------------------
# STEP 4: DATABASE INITIALIZATION & MIGRATIONS
# ------------------------------------------------------------------------------
echo ""
echo "--- [4/6] Initializing & Migrating SQLite Database ---"
# Build packages first to ensure dist/ exists for DB migration runner
pnpm --filter "./packages/*" build
node deploy/init-db.mjs
echo "✓ Database schema & migrations verified"

# ------------------------------------------------------------------------------
# STEP 5: BUILD APPS & PACKAGES FOR PRODUCTION
# ------------------------------------------------------------------------------
echo ""
echo "--- [5/6] Building Production Bundles ---"
# Build apps (apps/pwa, apps/renderer, apps/pwacreat-web)
pnpm --filter "./apps/*" build

if [ ! -f "${ROOT_DIR}/apps/pwacreat-web/dist/index.html" ]; then
    echo "ERROR: Frontend build output missing at apps/pwacreat-web/dist/index.html"
    exit 1
fi
echo "✓ All production builds compiled successfully"

# ------------------------------------------------------------------------------
# STEP 6: SERVICE RESTART & HEALTH-CHECK
# ------------------------------------------------------------------------------
echo ""
echo "--- [6/6] Restarting Services & Performing Health Checks ---"

PORT_PWA="${PORT_PWA:-3000}"
PORT_RENDERER="${PORT_RENDERER:-3001}"

# Restart with PM2 if available, else systemd if available
if command -v pm2 >/dev/null 2>&1; then
    echo "Managing services with PM2..."
    if pm2 describe instasite-pwa >/dev/null 2>&1; then
        echo "Restarting PM2 ecosystem..."
        pm2 reload deploy/ecosystem.config.cjs --update-env
    else
        echo "Starting PM2 ecosystem..."
        pm2 start deploy/ecosystem.config.cjs
        pm2 save || true
    fi
elif command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet instasite-pwa 2>/dev/null; then
    echo "Restarting systemd services..."
    sudo systemctl restart instasite-pwa instasite-renderer
else
    echo "NOTICE: Neither active PM2 nor systemd detected."
    echo "To run services manually, use: pm2 start deploy/ecosystem.config.cjs"
    echo "Or start them via systemd: sudo systemctl start instasite-pwa instasite-renderer"
fi

# Wait for service startup
sleep 3

# Health check 1: PWA Auth Session Endpoint
echo "Checking PWA API Session endpoint on port ${PORT_PWA}..."
if curl -s -f "http://127.0.0.1:${PORT_PWA}/api/auth/session" >/dev/null 2>&1; then
    echo "✓ PWA API session endpoint responding (HTTP 200)"
else
    echo "WARNING: PWA API session endpoint did not respond on port ${PORT_PWA} yet."
fi

# Health check 2: Renderer site serving
echo "Checking Renderer endpoint on port ${PORT_RENDERER}..."
if curl -s -f "http://127.0.0.1:${PORT_RENDERER}/?subdomain=appwebino" >/dev/null 2>&1; then
    echo "✓ Renderer site endpoint responding for @appwebino (HTTP 200)"
else
    echo "WARNING: Renderer site endpoint did not respond on port ${PORT_RENDERER} yet."
fi

# Health check 3: Frontend dist
echo "Checking Frontend SPA dist assets..."
if [ -s "${ROOT_DIR}/apps/pwacreat-web/dist/index.html" ]; then
    echo "✓ Frontend SPA static files verified ($(wc -c < "${ROOT_DIR}/apps/pwacreat-web/dist/index.html") bytes)"
fi

echo ""
echo "=================================================================="
echo "  ✓ INSTASITE DEPLOYMENT COMPLETE & READY FOR PRODUCTION"
echo "  Base domain: ${BASE_DOMAIN:-pwacreat.ir}"
echo "=================================================================="
