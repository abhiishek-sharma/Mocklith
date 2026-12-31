"""Offline diagnostic using the job-fit ONNX environment. No downloads or JD data."""

import json
import os
import sys
import time
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
FIT = HERE.parents[3] / "services/job-fit"


def measure():
    os.environ["FIT_WEIGHTS"] = str(FIT / "weights")
    sys.path.insert(0, str(FIT))
    from reranker import Runner
    from runtime import encode

    rows = [line.split("|") for line in (HERE / "duties.psv").read_text().splitlines()]
    texts = [text for _, _, *train, _ in rows for text in train]
    queries = [r[-1] for r in rows]
    result = {}

    def compare(name, matrix, elapsed):
        ranks = np.argsort(-matrix, axis=1)
        result[name] = {
            f"top{k}": int((ranks[:, :k] == np.arange(len(rows))[:, None]).any(1).sum())
            for k in [1, 3, 5]
        }
        result[name]["ms_per_query"] = round(1000 * elapsed / len(rows), 2)
        print(name, result[name], flush=True)
        return ranks

    for model in ("MiniLM", "bge", "e5"):
        if model == "MiniLM":

            def run(items):
                return np.concatenate([encode(items[i : i + 16]) for i in range(0, len(items), 16)])
        else:
            run = Runner(model).run
        documents = run([("passage: " if model == "e5" else "") + t for t in texts])
        start = time.perf_counter()
        query = run([("query: " if model == "e5" else "") + t for t in queries])
        similarities = (query @ documents.T).reshape(len(rows), len(rows), 3)
        scores = similarities.max(axis=2)
        elapsed = time.perf_counter() - start
        ranks = compare(model, scores, elapsed)
        if model != "MiniLM":
            continue
        candidates = [
            (q, texts[3 * idx + similarities[i, idx].argmax()])
            for i, q in enumerate(queries)
            for idx in ranks[i, :5]
        ]
        for cross in ("tiny", "mini"):
            runner = Runner(cross)
            start = time.perf_counter()
            reranked = np.full_like(scores, -np.inf)
            logits = runner.run(candidates).reshape(len(rows), 5)
            np.put_along_axis(reranked, ranks[:, :5], logits, axis=1)
            compare(model + "+" + cross, reranked, elapsed + time.perf_counter() - start)
    out = HERE.parents[1] / ".interview-data"
    out.mkdir(exist_ok=True)
    (out / "encoders.json").write_text(json.dumps(result, indent=2) + "\n")


if __name__ == "__main__":
    measure()
