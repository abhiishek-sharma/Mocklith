"""Compress MiniLM associations to a small term-to-topic table, entirely offline.

Run with the job-fit ONNX environment. Only the teacher vocabulary, topic names
and the three training phrases are used. Never feed any applicant or job archive.
"""

import gzip
import json
import os
import re
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
FIT = HERE.parents[3] / "services/job-fit"
OUTPUT = HERE.parents[1] / "app/interview/topic_index.json.gz"


def distill():
    os.environ["FIT_WEIGHTS"] = str(FIT / "weights")
    sys.path.insert(0, str(FIT))
    from runtime import encode, normalize, tokenizer

    topics = {}
    for line in (HERE / "duties.psv").read_text().splitlines():
        label, family, *train, _ = line.split("|")
        topics[label] = [family, train]
    words = sorted(
        {s for s in tokenizer.get_vocab() if re.fullmatch("[a-z]{3,}", s)}
        | {
            s
            for _, tasks in topics.values()
            for t in tasks
            for s in re.findall("[a-z]{3,}", t.lower())
        }
    )

    def embeddings(texts):
        return np.concatenate([encode(texts[i : i + 64]) for i in range(0, len(texts), 64)])

    sentences = [s for label, (_, tasks) in topics.items() for s in [label, *tasks]]
    targets = embeddings(sentences).reshape(len(topics), 4, -1)
    # Average the three complementary duties and the short label. Remove the
    # shared component to avoid promoting content-free words across many topics.
    centers = normalize(targets.mean(1))
    vocab = embeddings(words)
    sims = normalize(vocab - vocab.mean(0)) @ normalize(centers - centers.mean(0)).T
    related = {}
    for word, row in zip(words, sims, strict=True):
        associations = [
            [int(i), int(round(100 * float(row[i])))]
            for i in np.argsort(-row)[:4]
            if row[i] >= 0.22 and row[i] >= row.max() - 0.085
        ]
        if associations:
            related[word] = associations
    data = {"version": 1, "topics": topics, "related": related}
    raw = json.dumps(data, separators=(",", ":")).encode()
    temp = OUTPUT.with_suffix(".tmp")
    temp.write_bytes(gzip.compress(raw, mtime=0))
    temp.replace(OUTPUT)
    print(len(words), "words tested,", len(related), "indexed,", OUTPUT.stat().st_size, "bytes")


if __name__ == "__main__":
    distill()
