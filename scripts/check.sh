#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Checking API lint & tests..."
(cd apps/api && .venv/bin/ruff check app tests && .venv/bin/pytest -q)

echo "==> Checking Code Runner lint & tests..."
(cd services/code-runner && .venv/bin/ruff check app tests && .venv/bin/pytest -q)

echo "==> Checking Web typecheck, lint, & unit tests..."
(cd apps/web && npm run typecheck && npm run lint && npm test)
