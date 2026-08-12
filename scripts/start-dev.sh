#!/usr/bin/env bash
#
# Starts the Marketing AutoPilot backend and opens the dashboard.
#
# Usage:
#   ./scripts/start-dev.sh
#   ./scripts/start-dev.sh 8080

set -euo pipefail

PORT="${1:-8000}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVER="$REPO_ROOT/backend-services/server.py"

if [ ! -f "$SERVER" ]; then
  echo "Backend not found at $SERVER" >&2
  exit 1
fi

PYTHON="$(command -v python3 || command -v python || true)"
if [ -z "$PYTHON" ]; then
  echo "Python was not found on PATH. Install it from https://python.org" >&2
  exit 1
fi

echo "Starting backend on port $PORT ..."
exec "$PYTHON" "$SERVER" --port "$PORT"
