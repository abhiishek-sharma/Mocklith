"""Research only. Cross-fit a CPU short-answer scorer without exposing held-out prompts.

Consumes public MohlerASAG raw open-ended pages. Reads instructor answers,
unlike the compact interviewer. Never use this classifier for a hiring decision.
"""

import argparse
import hashlib
import html
import json
import re
import time
from pathlib import Path

import numpy as np

from runtime import encode


def clean(text):
    return " ".join(
        html.unescape(re.sub(r"<br\s*/?>", " ", text, flags=re.IGNORECASE)).split()
    )


def key(text):
    return hashlib.sha256(" ".join(text.casefold().split()).encode()).hexdigest()


def table(folder):
    records = {}
    for file in folder.glob("page*.json"):
        for entry in json.loads(file.read_text())["rows"]:
            i = entry["row_idx"]
            if i in records:
                raise ValueError("Duplicate row")
            records[i] = entry["row"]
    if set(records) != set(range(2273)):
        raise ValueError("Incomplete question set")
    return [records[i] for i in range(len(records))]


def embeddings(values):
    unique = list(dict.fromkeys(values))
    lookup = {text: i for i, text in enumerate(unique)}
    vectors = np.concatenate(
        [encode(unique[i : i + 16]) for i in range(0, len(unique), 16)]
    )
    return vectors[[lookup[v] for v in values]]


def words(text):
    return set(re.findall(r"[\w+#]+", text.casefold())) - {
        "the",
        "a",
        "an",
        "in",
        "of",
        "to",
        "for",
        "as",
        "at",
        "is",
        "was",
        "are",
        "be",
        "that",
        "and",
        "or",
        "it",
        "by",
        "this",
        "with",
    }


def features(records):
    question, ref, response = (
        [clean(row[field]) for row in records]
        for field in ["question", "instructor_answer", "student_answer"]
    )
    q, r, a = np.split(embeddings(question + ref + response), 3)
    semantic = np.column_stack(((r * a).sum(1), (q * a).sum(1), (q * r).sum(1)))
    other = []
    for prompt, gold, answer in zip(question, ref, response, strict=True):
        qw, rw, aw = words(prompt), words(gold), words(answer)
        overlaps = [
            len(left & right) / max(len(left), 1)
            for left, right in (
                (rw, aw),
                (aw, rw),
                (qw, aw),
                (rw - qw, aw),
                (aw - qw, rw),
            )
        ]
        other.append(
            [
                *overlaps,
                np.log1p(len(aw)),
                np.log1p(len(aw - qw)),
                np.log((len(aw) + 1) / (len(rw) + 1)),
                float("not" in aw),
                float(
                    bool(
                        re.search(
                            r"\b(?:don't know|no idea|unsure|not sure)\b",
                            answer,
                            re.IGNORECASE,
                        )
                    )
                ),
            ]
        )
    return np.column_stack((semantic, other)), a


def fit_predict(x, y, test):
    # L2 logistic regression, parameters fixed before evaluating the panels.
    mean, scale = x.mean(0), np.maximum(1e-6, x.std(0))

    def transform(values):
        return np.column_stack([np.ones(len(values)), (values - mean) / scale])

    train = transform(x)
    w = np.zeros(train.shape[1])
    reg = 4 * np.eye(len(w))
    reg[0, 0] = 0

    def sigmoid(logits):
        return 1 / (1 + np.exp(-np.clip(logits, -30, 30)))

    for _ in range(16):
        p = sigmoid(train @ w)
        gradient = train.T @ (p - y) + reg @ w
        hessian = (train.T * (p * (1 - p))) @ train + reg
        w -= np.linalg.solve(hessian, gradient)
    return sigmoid(transform(test) @ w)


def crossfit(rows, x, y):
    questions = np.asarray([key(row["question"]) for row in rows])
    answers = np.asarray([key(clean(row["student_answer"])) for row in rows])
    fold = np.asarray([int(q, 16) % 5 for q in questions])
    predicted = np.full(len(rows), np.nan)
    for f in range(5):
        test = fold == f
        train = ~test & ~np.isin(answers, answers[test])
        if np.intersect1d(questions[train], questions[test]).size:
            raise ValueError("Question leakage")
        predicted[test] = fit_predict(x[train], y[train], x[test])
    if not np.all(np.isfinite(predicted)):
        raise ValueError("Missing predictions")
    sample = [
        min(np.flatnonzero(questions == q), key=lambda i: key(f"mocklith-v1-{i}"))
        for q in sorted(set(questions))
    ]
    return predicted, sample


def metrics(y, p):
    def report(pred):
        return {
            "correct": int((pred == y).sum()),
            "false_pass": int((pred & ~y).sum()),
            "false_fail": int((~pred & y).sum()),
        }

    return {
        "n": len(y),
        "human_pass": int(y.sum()),
        "always_pass": report(np.ones(len(y), bool)),
        "half": report(p >= 0.5),
        "conservative": report(p >= 0.9),
        "confident_n": int(((p >= 0.9) | (p <= 0.1)).sum()),
        "confident_wrong": int(((p >= 0.9) & ~y).sum() + ((p <= 0.1) & y).sum()),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    rows = table(parser.parse_args().folder)
    start = time.monotonic()
    x, _ = features(rows)
    y = np.asarray([row["score_avg"] >= 3.5 for row in rows])
    p, subset = crossfit(rows, x, y)
    print(
        json.dumps(
            {
                "full": metrics(y, p),
                "same_questions": metrics(y[subset], p[subset]),
                "seconds_after_load": round(time.monotonic() - start, 2),
            }
        )
    )
