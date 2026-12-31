#!/usr/bin/env bash
# Grade the same labelled answers and resumes with the code before the accuracy work and
# with the code here, using the model in local Ollama. Nothing leaves this computer.
# Usage: scripts/check-accuracy.sh [earlier commit]    REPEATS=3 for a steadier result
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
before="${1:-3a1ce60}"
work="$(mktemp -d)"
trap 'git -C "$root" worktree remove --force "$work/before" >/dev/null 2>&1 || true; rm -rf "$work"' EXIT

python=""
for candidate in "$root/apps/api/.venv/bin/python" "$root/desktop/build/.venv/bin/python" "${PYTHON:-}"; do
  if [[ -n "$candidate" && -x "$candidate" ]]; then python="$candidate"; break; fi
done
if [[ -z "$python" ]]; then
  echo "Set up the API environment as described in README.md first." >&2
  exit 1
fi
url="${MOCKLITH_OLLAMA_URL:-http://127.0.0.1:11434/v1}"
if ! curl -fs --max-time 5 "$url/models" >/dev/null; then
  echo "Ollama does not answer at $url. Start it and try again." >&2
  exit 1
fi

git -C "$root" worktree add -q --detach "$work/before" "$before"
run() {
  echo "$1:"
  (cd "$2/apps/api" && env PYTHONPATH="$2/apps/api" DATABASE_URL="sqlite:///$work/$3.db" \
    "$python" "$root/apps/api/scripts/check_accuracy.py" --repeats "${REPEATS:-1}" --save "$work/$3.json")
}
run "Before ($before)" "$work/before" before
run "Now" "$root" now
"$python" - "$work" <<'PY'
import json, pathlib, sys
folder = pathlib.Path(sys.argv[1])
old, new = (json.loads((folder / f"{name}.json").read_text()) for name in ("before", "now"))
print(f"\n{'':<48}{'before':>8}{'now':>8}")
for name in new:
    print(f"{name:<48}{old.get(name, ''):>8}{new[name]:>8}")
PY
