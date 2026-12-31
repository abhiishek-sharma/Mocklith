"""One complete shuffled pass of pairwise logistic SGD. No downloads or API calls."""

import argparse
import csv
import gzip
import json
import math
from collections import defaultdict
from functools import lru_cache
from pathlib import Path

from app.interview.topic_ranker import ARTIFACT, SCALE, VERSION, features, load_model
from scripts.interview_ranker.dataset import DATA, HEADER, catalog, digest


def read(folder, split):
    path = folder / f"{split}.csv.gz"
    manifest = json.loads((folder / "manifest.json").read_text())[split]
    if digest(path) != manifest["sha256"]:
        raise ValueError(f"Failed {split} integrity check")
    with gzip.open(path, "rt", encoding="utf-8", newline="") as f:
        reader = csv.reader(f)
        if tuple(next(reader)) != HEADER:
            raise ValueError("Unexpected preference schema")
        count = 0
        for row in reader:
            count += 1
            yield row
        if count != manifest["comparisons"]:
            raise ValueError(f"Incomplete {split} split")


def fit(folder: Path, output: Path):
    _, topics = catalog()
    matrix = {key: defaultdict(float) for key in topics}

    # Cache only generated public phrases during training. No serving-side applicant cache.
    @lru_cache(maxsize=60000)
    def vector(role, focus, support):
        return tuple(features(role, focus, (support,)).items())

    total = json.loads((folder / "manifest.json").read_text())["train"]["comparisons"]
    losses = []
    loss = count = 0
    for role, focus, support, preferred, alternative in read(folder, "train"):
        if preferred == alternative:
            raise ValueError("Contradictory example")
        x = vector(role, focus, support)
        good, bad = matrix[preferred], matrix[alternative]
        margin = sum((good[k] - bad[k]) * v for k, v in x)
        loss += math.log1p(math.exp(-margin))
        # Minimize -log(sigmoid(score(preferred) - score(alternative))).
        rate = 0.22 * (1 - 0.9 * count / total)
        step = rate / (1 + math.exp(margin))
        for k, v in x:
            good[k] += step * v
            bad[k] -= step * v
        count += 1
        if count % 100000 == 0 or count == total:
            losses.append(round(loss / ((count - 1) % 100000 + 1), 6))
            print(count, "mean training loss", losses[-1], flush=True)
            loss = 0
    if not count or count != total:
        raise ValueError("No complete training pass")
    vector.cache_clear()
    weights = {
        name: {k: round(w * SCALE) for k, w in row.items() if abs(w) >= 0.01}
        for name, row in matrix.items()
    }
    doc = {"version": VERSION, "scale": SCALE, "examples": count, "weights": weights}
    data = json.dumps(doc, separators=(",", ":"), sort_keys=True).encode()
    output.parent.mkdir(parents=True, exist_ok=True)
    tmp = output.with_suffix(".tmp")
    tmp.write_bytes(gzip.compress(data, mtime=0))
    if load_model(tmp) != weights:
        raise ValueError("Export verification failed")
    tmp.replace(output)
    metrics = {
        "updates": count,
        "loss_per_100k": losses,
        "topics": len(weights),
        "parameters": sum(map(len, weights.values())),
        "bytes": output.stat().st_size,
        "sha256": digest(output),
    }
    (folder / "training.json").write_text(json.dumps(metrics, indent=2) + "\n")
    return metrics


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--folder", type=Path, default=DATA)
    parser.add_argument("--output", type=Path, default=ARTIFACT)
    args = parser.parse_args()
    print(json.dumps(fit(args.folder, args.output), indent=2))
