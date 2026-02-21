#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVER_ENV_FILE="$ROOT_DIR/server/.env"
SERVER_LOG_FILE="$ROOT_DIR/.server-email-run.log"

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

  printf '5000'
}

PORT_VALUE="$(resolve_port)"
BASE_PORT="$PORT_VALUE"
API_BASE_URL_OVERRIDE="${API_BASE_URL:-}"
BASE_URL=""
API_BASE_URL=""
HEALTH_URL=""
SERVER_STARTED_BY_SCRIPT=0
SERVER_PID=""

set_urls() {
  local port="$1"
  BASE_URL="http://localhost:${port}"
  HEALTH_URL="${BASE_URL}/health"
  if [[ -n "$API_BASE_URL_OVERRIDE" ]]; then
    API_BASE_URL="$API_BASE_URL_OVERRIDE"
  else
    API_BASE_URL="${BASE_URL}/api"
  fi
}

cleanup() {
  if [[ "$SERVER_STARTED_BY_SCRIPT" -eq 1 && -n "$SERVER_PID" && "${KEEP_SERVER_RUNNING:-0}" != "1" ]]; then
    kill "$SERVER_PID" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Missing required command: $1" >&2
    exit 1
  fi
}

wait_for_server() {
  local attempts=0
  local max_attempts=60

  until curl -fsS "$HEALTH_URL" >/dev/null 2>&1; do
    attempts=$((attempts + 1))
    if (( attempts >= max_attempts )); then
      echo "Server did not become healthy at $HEALTH_URL" >&2
      if [[ -f "$SERVER_LOG_FILE" ]]; then
        echo "Recent server log output:" >&2
        tail -n 40 "$SERVER_LOG_FILE" >&2 || true
      fi
      exit 1
    fi
    sleep 1
  done
}

is_port_available() {
  local port="$1"
  ! lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1
}

find_available_port() {
  local candidate="$((BASE_PORT + 1))"
  local max_port="$((BASE_PORT + 50))"

  while (( candidate <= max_port )); do
    if is_port_available "$candidate"; then
      printf '%s' "$candidate"
      return
    fi
    candidate=$((candidate + 1))
  done

  echo "Could not find an available port between $((BASE_PORT + 1)) and $max_port" >&2
  exit 1
}

start_server() {
  local port="$1"
  set_urls "$port"
  echo "Starting backend server on $BASE_URL..."
  (
    cd "$ROOT_DIR/server"
    PORT="$port" npm start
  ) >"$SERVER_LOG_FILE" 2>&1 &
  SERVER_PID=$!
  SERVER_STARTED_BY_SCRIPT=1
  wait_for_server
  echo "Backend server is ready at $BASE_URL"
}

is_send_route_available() {
  local status
  status="$(
    curl -sS -o /dev/null -w "%{http_code}" \
      -H "Content-Type: application/json" \
      -X POST \
      -d '{"articles":[]}' \
      "$API_BASE_URL/email/send" || true
  )"
  [[ "$status" != "404" && "$status" != "000" ]]
}

require_cmd curl
require_cmd node
require_cmd npm
require_cmd lsof

set_urls "$PORT_VALUE"

if curl -fsS "$HEALTH_URL" >/dev/null 2>&1; then
  echo "Server already running at $BASE_URL"
  if ! is_send_route_available; then
    echo "Running server does not expose /api/email/send. Starting an isolated up-to-date server..."
    ISOLATED_PORT="$(find_available_port)"
    start_server "$ISOLATED_PORT"
  fi
else
  start_server "$PORT_VALUE"
fi

echo "Running scrape..."
SCRAPE_RESPONSE="$(curl -fsS -X POST "$API_BASE_URL/scrape")"
echo "Scrape response: $SCRAPE_RESPONSE"

echo "Collecting current saved articles..."
EMAIL_PAYLOAD="$(
  curl -fsS "$API_BASE_URL/articles" | node -e "
    let data = '';
    process.stdin.on('data', (chunk) => { data += chunk; });
    process.stdin.on('end', () => {
      const parsed = JSON.parse(data);
      const articles = [...(parsed.csharp || []), ...(parsed.javascript || [])].map((a) => ({
        title: a.title,
        url: a.url,
        image: a.image,
        category: a.category,
        author: a.author,
        publishedAt: a.publishedAt,
        date: a.date
      }));
      process.stdout.write(JSON.stringify({ articles }));
    });
  "
)"

ARTICLE_COUNT="$(printf '%s' "$EMAIL_PAYLOAD" | node -e "
  let data = '';
  process.stdin.on('data', (chunk) => { data += chunk; });
  process.stdin.on('end', () => {
    const parsed = JSON.parse(data);
    process.stdout.write(String((parsed.articles || []).length));
  });
")"

if [[ "$ARTICLE_COUNT" == "0" ]]; then
  echo "No articles available to email. Exiting."
  exit 0
fi

echo "Sending email with $ARTICLE_COUNT articles..."
post_email_payload() {
  local endpoint_url="$1"
  local response_file
  response_file="$(mktemp)"

  local http_code
  http_code="$(
    printf '%s' "$EMAIL_PAYLOAD" | \
      curl -sS -o "$response_file" -w "%{http_code}" -H "Content-Type: application/json" -X POST --data-binary @- "$endpoint_url"
  )"

  local response_body
  response_body="$(cat "$response_file")"
  rm -f "$response_file"

  printf '%s\n' "$http_code"
  printf '%s' "$response_body"
}

EMAIL_SEND_URL="$API_BASE_URL/email/send"

SEND_RESULT="$(post_email_payload "$EMAIL_SEND_URL")"
SEND_HTTP_CODE="$(printf '%s' "$SEND_RESULT" | head -n 1)"
SEND_RESPONSE="$(printf '%s' "$SEND_RESULT" | tail -n +2)"

if [[ "$SEND_HTTP_CODE" == "404" ]]; then
  echo "Email route /api/email/send not found on $API_BASE_URL." >&2
  echo "Restart your backend so the latest routes are loaded, then run again." >&2
  exit 1
fi

if [[ "$SEND_HTTP_CODE" != 2* ]]; then
  echo "Email send failed (HTTP $SEND_HTTP_CODE): $SEND_RESPONSE" >&2
  exit 1
fi

echo "Email response: $SEND_RESPONSE"
echo "Done."
