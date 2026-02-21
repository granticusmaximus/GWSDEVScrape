#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET="${1:-}"

case "$TARGET" in
  scraped)
    shift || true
    bash "$ROOT_DIR/scripts/send-articles-email.sh" "$@"
    ;;
  "")
    echo "Usage: npm run send <scraped>" >&2
    exit 1
    ;;
  *)
    echo "Unknown send target: $TARGET" >&2
    echo "Supported targets: scraped" >&2
    exit 1
    ;;
esac
