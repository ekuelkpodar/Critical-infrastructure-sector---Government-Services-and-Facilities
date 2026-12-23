#!/usr/bin/env bash
# Install, migrate, seed, build and serve the Atlas on this machine. Safe to run again. Stop with Ctrl+C.
# Options: --skip-install   start with what is already installed and built (works offline)
set -euo pipefail
cd "$(dirname "$0")/.."
WEB_PORT="${WEB_PORT:-3000}"; API_PORT="${API_PORT:-8000}"
export ATLAS_API_URL="${ATLAS_API_URL:-http://127.0.0.1:$API_PORT}" ATLAS_PUBLIC_URL="${ATLAS_PUBLIC_URL:-http://localhost:$WEB_PORT}"
export ATLAS_TRUSTED_PROXIES="${ATLAS_TRUSTED_PROXIES:-127.0.0.1}" NEXT_TELEMETRY_DISABLED=1
for tool in uv pnpm node; do command -v "$tool" >/dev/null || { echo "Please install $tool first. See README.md."; exit 1; }; done
RUN="uv run"
if [ "${1:-}" = "--skip-install" ]; then RUN="uv run --offline --no-sync"; else uv sync --frozen; pnpm install --frozen-lockfile; fi
$RUN atlas migrate
$RUN atlas seed --quiet
[ "${1:-}" = "--skip-install" ] && [ -d apps/web/.next ] || pnpm build
$RUN atlas serve --port "$API_PORT" & API_PID=$!
trap 'kill "$API_PID" 2>/dev/null || true' EXIT
for _ in $(seq 1 60); do
  node -e "fetch('$ATLAS_API_URL/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))" && break
  kill -0 "$API_PID" 2>/dev/null || { echo "The API stopped. Is port $API_PORT already in use?"; exit 1; }
  sleep 1
done
echo "Open $ATLAS_PUBLIC_URL"
cd apps/web && node node_modules/next/dist/bin/next start -p "$WEB_PORT"
