"""Run the actual ranking model on the held-out panel and five fictional job searches."""

import json
import subprocess
from pathlib import Path

from application_fit import relevance

ROOT = Path(__file__).resolve().parent


def screen(mode, scores=None):
    raw = subprocess.check_output(
        [ROOT / "../../apps/web/node_modules/.bin/vite-node", "pilot_screen.ts", mode],
        cwd=ROOT,
        input=json.dumps(scores).encode(),
    )
    return json.loads(raw)


def score(pairs):
    values = []
    for i in range(0, len(pairs), 16):
        chunk = pairs[i : i + 16]
        values.extend(
            relevance(
                *[[r[k] for r in chunk] for k in ("profile", "document", "shared")]
            )
        )
        print("scored", len(values), "/", len(pairs), flush=True)
    return values


if __name__ == "__main__":
    pairs = screen("prepare")
    print("1000 listings, 5 searches", screen("report", score(pairs)), flush=True)
    rows = json.loads((ROOT / "private-descriptions/pairs-test.json").read_text())
    assert len(rows) == 140 and all(
        a["key"] == b["key"] and (a["target"], b["target"]) == (1, 0)
        for a, b in zip(rows[::2], rows[1::2], strict=True)
    )
    values = score(rows)
    wins = sum(a > b for a, b in zip(values[::2], values[1::2], strict=True))
    flags = [row for row, s in zip(rows, values, strict=True) if s >= 0.90]
    print(
        "Proxy pairs ranked",
        wins,
        "/",
        len(rows) // 2,
        "flags",
        len(flags),
        "wrong flags",
        sum(r["target"] == 0 for r in flags),
    )
