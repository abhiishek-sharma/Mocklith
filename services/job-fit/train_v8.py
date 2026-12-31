"""Conservative Qwen rank adaptation. Select on development employers before reporting test."""
import json
from pathlib import Path

import numpy as np
from safetensors.numpy import load_file, save_file

from application_fit import predict
from benchmark_apply import paired
from role_data import fingerprint
from train_application import fit, read

OUT = Path("application-v8.safetensors")


def metrics(head, data):
    _, raw, hidden, shared, y = data
    scores = predict(head, raw, hidden, shared)
    chosen = scores >= .9
    return {**paired(scores), "flagged": int(chosen.sum()),
            "false_flags": int((chosen & (y == 0)).sum()),
            "brier": float(np.mean((scores - y)**2))}


def train():
    train_set, dev = read("train"), read("select")
    rows, raw, h, shared, y = train_set
    owners = {r["owner"] for r in rows}
    assert owners.isdisjoint(r["owner"] for r in dev[0])
    # Sample whole employer pairs, never individual positives or negatives.
    rng = np.random.default_rng(713)
    heads = []
    for _ in range(12):
        pairs = rng.integers(len(y)//2, size=len(y)//2)
        ix = (2 * pairs[:, None] + [0, 1]).flatten()
        heads.append(fit(raw[ix], h[ix], shared[ix], y[ix]))
    pooled = {k: np.mean([head[k] for head in heads], axis=0) for k in heads[0]}
    original = dict(delta=np.zeros_like(pooled["delta"]), aux=np.array([1, 0, 0], np.float32))
    # Shrink the noisy update toward the original model. Prioritize false flags over volume.
    choices = []
    for fraction in (0., .125, .25, .5, .75, 1.):
        head = {k: original[k] + fraction * (pooled[k] - original[k]) for k in pooled}
        stats = metrics(head, dev)
        choices.append(((stats["false_flags"], -stats["wins"], stats["brier"]), fraction, head))
    _, fraction, selected = min(choices, key=lambda x: x[0])
    save_file(selected, OUT, metadata={"training": fingerprint(rows), "blend": str(fraction)})
    OUT.chmod(0o644)
    test = read("test")
    assert (owners | {r["owner"] for r in dev[0]}).isdisjoint(r["owner"] for r in test[0])
    heads = {"original": original, "v7": load_file("application-v7.safetensors"),
             "v8": load_file(OUT)}
    result = {"training_jobs": len(rows)//2, "update_fraction": fraction,
              "selection": {k: metrics(v, dev) for k,v in heads.items()},
              "test": {k: metrics(v, test) for k,v in heads.items()}}
    Path("v8-results.json").write_text(json.dumps(result, indent=2)+"\n")
    print(result)


if __name__ == "__main__":
    train()
