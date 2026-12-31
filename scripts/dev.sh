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
  for pid in $(jobs -p); do kill "$pid" 2>/dev/null || true; done
}
trap cleanup EXIT INT TERM

# A desktop build has a usable API environment even without a separate dev venv.
api_python=apps/api/.venv/bin/python
if [[ ! -x "$api_python" ]]; then api_python=desktop/build/.venv/bin/python; fi
if [[ ! -x "$api_python" ]]; then
  echo "Set up the API environment as described in README.md before starting Mocklith." >&2
  exit 1
fi
api_python="$ROOT_DIR/$api_python"

if [[ -x services/code-runner/.venv/bin/python ]]; then
  echo "Starting Code Runner on port ${CODE_RUNNER_PORT}..."
  (cd services/code-runner && exec .venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port "${CODE_RUNNER_PORT}") &
else
  echo "Server code runner unavailable. Browser exercises remain available." >&2
fi

echo "Starting API on port ${API_PORT}..."
(cd apps/api && exec env CODE_RUNNER_URL="http://127.0.0.1:${CODE_RUNNER_PORT}" \
  API_CORS_ORIGINS="${API_CORS_ORIGINS:-http://localhost:$WEB_PORT,http://127.0.0.1:$WEB_PORT}" \
  "$api_python" -m uvicorn app.main:app --host 127.0.0.1 --port "${API_PORT}") &
api_pid=$!
# Avoid presenting an empty Learn page while the catalog is being read.
ready=false
for ((i=0; i<60; i++)); do
  if ! kill -0 "$api_pid" 2>/dev/null; then break; fi
  if curl -fs --max-time 2 "http://127.0.0.1:$API_PORT/api/v1/coach/curriculum" >/dev/null; then
    ready=true
    break
  fi
  sleep 1
done
if [[ "$ready" != true ]]; then
  echo "The API failed to start or load the curriculum. Check the preceding errors." >&2
  exit 1
fi

echo "Starting Web on port ${WEB_PORT}..."
(cd apps/web && exec env NEXT_PUBLIC_API_URL="${NEXT_PUBLIC_API_URL:-http://127.0.0.1:$API_PORT}" \
  node node_modules/next/dist/bin/next dev -H 127.0.0.1 -p "${WEB_PORT}") &
web_pid=$!
while kill -0 "$api_pid" 2>/dev/null && kill -0 "$web_pid" 2>/dev/null; do sleep 1; done
echo "Web or API process stopped. Shutting down the other development services." >&2
exit 1
