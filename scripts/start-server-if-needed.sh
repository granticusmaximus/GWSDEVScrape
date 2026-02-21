#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVER_ENV_FILE="$ROOT_DIR/server/.env"

resolve_port() {
  if [[ -n "${PORT:-}" ]]; then
    printf '%s' "$PORT"
    return
  fi

  if [[ -f "$SERVER_ENV_FILE" ]]; then
    local env_port
    env_port="$(grep -E '^PORT=' "$SERVER_ENV_FILE" | tail -n 1 | cut -d '=' -f 2- | tr -d '\r' || true)"
    if [[ -n "$env_port" ]]; then
      printf '%s' "$env_port"
      return
    fi
  fi

  printf '6798'
}

PORT_VALUE="$(resolve_port)"
HEALTH_URL="http://localhost:${PORT_VALUE}/health"

if curl -fsS "$HEALTH_URL" >/dev/null 2>&1; then
  echo "Backend already running at http://localhost:${PORT_VALUE}. Reusing existing server."
  exit 0
fi

if command -v lsof >/dev/null 2>&1 && lsof -nP -iTCP:"$PORT_VALUE" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Port ${PORT_VALUE} is in use by another process, and health check failed at ${HEALTH_URL}." >&2
  lsof -nP -iTCP:"$PORT_VALUE" -sTCP:LISTEN >&2 || true
  echo "To stop it: lsof -ti :${PORT_VALUE} | xargs kill" >&2
  echo "Stop the conflicting process, then run npm run dev again." >&2
  exit 1
fi

cd "$ROOT_DIR/server"
exec npm start
