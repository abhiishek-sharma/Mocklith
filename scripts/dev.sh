#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ -f .env ]]; then
  set -a
  source .env
  set +a
fi

WEB_PORT="${WEB_PORT:-3100}"
API_PORT="${API_PORT:-8100}"
CODE_RUNNER_PORT="${CODE_RUNNER_PORT:-8200}"

cleanup() {
  echo "Stopping Mocklith local services..."
  kill $(jobs -p) 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "Starting Code Runner on port ${CODE_RUNNER_PORT}..."
(cd services/code-runner && .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port "${CODE_RUNNER_PORT}") &

echo "Starting API on port ${API_PORT}..."
(cd apps/api && .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port "${API_PORT}") &

echo "Starting Web on port ${WEB_PORT}..."
(cd apps/web && PORT="${WEB_PORT}" npm run dev) &

wait
