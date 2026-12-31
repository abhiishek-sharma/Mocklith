"""Compare shortlist sizes without new inference or changing anyone's eligibility."""

import hashlib
import json
import math
from collections import defaultdict
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent / "private-descriptions"


def load(split, model, rows):
    file = ROOT / f"{model}-{split}"
    info = json.loads(file.with_suffix(".json").read_text())
    fingerprint = hashlib.sha256(json.dumps(rows).encode()).hexdigest()
    if (
        info["input_sha256"] != fingerprint
        or info["model"] != model
        or info["split"] != split
    ):
        raise ValueError("Cached scores are not for this panel")
    scores = np.load(file.with_suffix(".npy"), allow_pickle=False)
    if scores.shape != (len(rows),) or not np.isfinite(scores).all():
        raise ValueError("Invalid score vector")
    return scores


def replay(split):
    rows = json.loads((ROOT / f"pairs-{split}.json").read_text())
    fast = load(split, "v6", rows)
    slow = load(split, "q4", rows)
    # The cache stores logits. The deployed original head applies sigmoid.
    strong = set(np.flatnonzero(slow >= math.log(9)))
    profiles = defaultdict(list)
    for i, row in enumerate(rows):
        profiles[row["profile"]].append(i)
    for fraction in [0.10, 0.25, 0.50, 0.75, 1.00]:
        chosen = set()
        for indices in profiles.values():
            # Break ties on the job key, never the position (alternating labels).
            order = sorted(indices, key=lambda i: (-fast[i], rows[i]["key"]))
            chosen.update(order[: math.ceil(len(order) * fraction)])
        lost = strong - chosen
        print(
            json.dumps(
                {
                    "split": split,
                    "profiles": len(profiles),
                    "total": len(rows),
                    "fraction": fraction,
                    "reranked": len(chosen),
                    "saved": len(rows) - len(chosen),
                    "original_flags": len(strong),
                    "retained": len(strong & chosen),
                    "lost": len(lost),
                    "profiles_with_loss": len({rows[i]["profile"] for i in lost}),
                }
            )
        )


if __name__ == "__main__":
    for panel in ["select", "test"]:
        replay(panel)
