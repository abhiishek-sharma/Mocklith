"""Learn a small nonnegative fusion of semantic and cross-encoder scores.
One positive and three difficult alternative queries per training listing.
"""
import argparse
import json
from pathlib import Path
import numpy as np
from runtime import adapt, encode, load_projection
from role_data import split, fingerprint
from reranker import Runner
from train_roles import development


def train(db, cache, work, model):
    rows = split(db)["train"]
    data = np.load(cache)
    assert fingerprint(rows) == json.loads(str(data["metadata"]))["train"]["sha256"]
    projection = load_projection("roles-v3")
    similarity = adapt(data["train"], projection) @ adapt(encode(development), projection).T
    labels = data["train_labels"]
    pairs, indices = [], []
    for i, (label, _, title, skills, _) in enumerate(rows):
        assert label == labels[i]
        hard = [j for j in np.argsort(-similarity[i]) if j != label][:3]
        for query in [label, *hard]:
            indices.append((i, query))
            pairs.append((development[query], title + "\n" + skills))
    cross = Runner(model).run(pairs)
    features = np.column_stack(([similarity[i,j] for i,j in indices], cross))
    # Pair each true job with an impostor for the same query, avoiding query-specific offsets.
    differences = []
    index = np.array(indices)
    rng = np.random.default_rng(91)
    for j in range(len(development)):
        pos = features[(index[:,1] == j) & (labels[index[:,0]] == j)]
        neg = features[(index[:,1] == j) & (labels[index[:,0]] != j)]
        differences.append(pos[rng.integers(len(pos), size=len(neg))] - neg)
    diff = np.vstack(differences)
    scale = features.std(axis=0).clip(.0001)
    x = diff / scale
    w = np.zeros(2)
    for _ in range(500):
        w = np.maximum(0., w + .1 * (x.T @ (1/(1+np.exp(np.clip(x @ w,-50,50)))) / len(x) - .02*w))
    coefficient = (w[1]/scale[1])/(w[0]/scale[0])
    result = dict(model=model, positive=len(rows), negatives=len(x),
                  training_sha256=fingerprint(rows), cross_weight=float(coefficient))
    (work / (model+"-ranker.json")).write_text(json.dumps(result,indent=2)+"\n")
    print(result, flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    for name in ("db","cache","work"):
        p.add_argument(name,type=Path)
    p.add_argument("model",choices=["tiny","mini"])
    train(**vars(p.parse_args()))
