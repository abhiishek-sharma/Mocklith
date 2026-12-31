"""Evaluate a second encoder and a bank of human examples. Offline only."""

import argparse
import json
import time
from pathlib import Path

import numpy as np

from grade_reference import clean, crossfit, features, fit_predict, key, metrics, table
from reranker import Runner


def neighbor_features(rows, embeddings, labels, train):
    # Reference examples may come only from the training fold. Neither the
    # answer itself nor any normalized duplicate can be its own neighbor.
    groups = {}
    answers = []
    for i, row in enumerate(rows):
        groups.setdefault(key(row["question"]), []).append(i)
        answers.append(key(clean(row["student_answer"])))
    answers = np.array(answers)
    out = np.zeros((len(rows), 5))
    for indices in groups.values():
        idx = np.asarray(indices)
        sim = embeddings[idx] @ embeddings[idx].T
        for j, i in enumerate(idx):
            valid = train[idx] & (answers[idx] != answers[i])
            pos = sim[j, valid & labels[idx]]
            neg = sim[j, valid & ~labels[idx]]
            out[i] = [
                pos.max(initial=0),
                neg.max(initial=0),
                np.sort(pos)[-3:].mean() if pos.size else 0,
                np.sort(neg)[-3:].mean() if neg.size else 0,
                (1 + pos.size) / (2 + pos.size + neg.size),
            ]
    return out


def evaluate(rows):
    start = time.monotonic()
    x, emb = features(rows)
    y = np.array([r["score_avg"] >= 3.5 for r in rows])
    pairs = [(clean(r["question"]), clean(r["student_answer"])) for r in rows]
    refs = [
        (clean(r["instructor_answer"]), a)
        for r, (_, a) in zip(rows, pairs, strict=True)
    ]
    for name in ("tiny", "mini"):
        ranker = Runner(name)
        augmented = np.column_stack((x, ranker.run(pairs), ranker.run(refs)))
        pred, subset = crossfit(rows, augmented, y)
        print(
            json.dumps(
                {
                    "model": name,
                    "unseen_questions": metrics(y, pred),
                    "same_panel": metrics(y[subset], pred[subset]),
                    "cumulative_seconds": round(time.monotonic() - start, 2),
                }
            ),
            flush=True,
        )
        del ranker
    # Distinct task for recurring, reviewed questions. Hold out answers across
    # all questions by normalized text, accounting for repeated submissions.
    folds = np.array([int(key(clean(row["student_answer"])), 16) % 5 for row in rows])
    p = np.full(len(rows), np.nan)
    for f in range(5):
        train = folds != f
        v = np.column_stack([augmented, neighbor_features(rows, emb, y, train)])
        p[~train] = fit_predict(v[train], y[train], v[~train])
    assert np.isfinite(p).all()
    print(
        json.dumps(
            {
                "model": "mini+human_examples",
                "seen_questions": metrics(y, p),
                "cumulative_seconds": round(time.monotonic() - start, 2),
            }
        )
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    evaluate(table(parser.parse_args().folder))
