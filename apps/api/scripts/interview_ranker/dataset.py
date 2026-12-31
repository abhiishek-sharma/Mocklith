"""Build synthetic topic preferences without ingesting job archives or interview logs."""

import argparse
import csv
import gzip
import io
import json
import random
from collections import Counter
from hashlib import sha256
from itertools import combinations, product
from pathlib import Path

from app.interview.situations import CASES, SCENARIOS

HERE = Path(__file__).resolve().parent
DATA = HERE.parents[1] / ".interview-data"
HEADER = ("role", "focus", "other_duty", "preferred", "alternative")
SEED = 27031
SIZE = 1_000_000


def catalog():
    roles = {}
    topics = {}
    for line in (HERE / "roles.psv").read_text().splitlines():
        group, *titles = line.split("|")
        roles[group] = titles
    for line in (HERE / "duties.psv").read_text().splitlines():
        name, group, *duties = line.split("|")
        if name in topics or group not in roles:
            raise ValueError(line)
        topics[name] = (group, duties)
    if set(topics) != {item.skill for item in (*SCENARIOS, *CASES)}:
        raise ValueError("Catalog must match the planner's topics")
    for fields in (roles.values(), [d for _, d in topics.values()]):
        unique = {value.casefold() for row in fields for value in row if value.strip()}
        if len(unique) != 4 * len(fields) or any(len(row) != 4 for row in fields):
            raise ValueError("Expected four distinct phrases per entry")
    return roles, topics


def examples(roles, topics, training, size=SIZE):
    """Index combinations without replacement. A title never identifies the winning topic."""
    rng = random.Random(SEED + int(training))
    rows = []
    for i, (topic, (group, duties)) in enumerate(topics.items()):
        peers = [s for s, (g, _) in topics.items() if g == group and s != topic]
        outside = [s for s, (g, _) in topics.items() if g != group]
        if not training:
            # Only sibling topics. Include the case where the other duty favors the rival.
            for support, rival in product(peers, repeat=2):
                rows.append((roles[group][-1], duties[-1], topics[support][1][-1], topic, rival))
            continue
        single = duties[:3]
        focus = single + [f"{a}. {b}" for a, b in combinations(single, 2)]
        other = [text for p in peers for text in topics[p][1][:3]]
        contexts = list(product(roles[group][:3], focus, other))
        rng.shuffle(contexts)
        count = size // len(topics) + (i < size % len(topics))
        # Balance topic frequency, with similar alternatives oversampled within each job.
        for j, context in enumerate(contexts):
            n = count // len(contexts) + (j < count % len(contexts))
            hard = min(len(peers), (n + 1) // 2)
            rivals = rng.sample(peers, hard) + rng.sample(outside, n - hard)
            rows.extend((*context, topic, rival) for rival in rivals)
    rng.shuffle(rows)
    return rows


def digest(path):
    with path.open("rb") as f:
        return sha256(f.read()).hexdigest()


def generate(folder, size=SIZE):
    roles, topics = catalog()
    folder.mkdir(parents=True, exist_ok=True)
    summary = {"seed": SEED, "topics": len(topics), "families": len(roles)}
    train_text = set()
    for name in ("train", "test"):
        training = name == "train"
        rows = examples(roles, topics, training, size)
        if (training and len(rows) != size) or len(set(rows)) != len(rows):
            raise ValueError("Missing or duplicate preferences")
        if training:
            train_text = {s for row in rows for s in row[:3]}
        elif any(s in train_text for row in rows for s in row[:3]):
            raise ValueError("Held-out text found in training")
        path = folder / f"{name}.csv.gz"
        with (
            path.open("wb") as raw,
            gzip.GzipFile(
                filename="", fileobj=raw, mode="wb", compresslevel=3, mtime=0
            ) as compressed,
            io.TextIOWrapper(compressed, encoding="utf-8", newline="") as out,
        ):
            writer = csv.writer(out, lineterminator="\n")
            writer.writerow(HEADER)
            writer.writerows(rows)
        counts = Counter(r[3] for r in rows)
        summary[name] = {
            "comparisons": len(rows),
            "distinct_inputs": len({r[:3] for r in rows}),
            "same_family": sum(topics[p][0] == topics[n][0] for *_, p, n in rows),
            "min_per_topic": min(counts.values()),
            "max_per_topic": max(counts.values()),
            "sha256": digest(path),
        }
        del rows
    (folder / "manifest.json").write_text(json.dumps(summary, indent=2) + "\n")
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--folder", type=Path, default=DATA)
    args = parser.parse_args()
    print(json.dumps(generate(args.folder), indent=2))
