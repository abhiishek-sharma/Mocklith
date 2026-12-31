"""5,000-listing role-label regression. Raw descriptions are absent for most of these."""
import json
from pathlib import Path
import sys
import time
import numpy as np
from evaluate_index import sample, unseen
from role_data import fingerprint
from runtime import encode, adapt, load_projection
from reranker import Runner


def report(scores, labels):
    order = np.argsort(-scores, axis=0)
    result = {}
    for n in (5,20,30):
        result[f"hits{n}"] = int((labels[order[:n]] == np.arange(len(unseen))).sum())
    return result


def main(db, cache, work):
    rows = sample(db, 5000)
    data = np.load(cache)
    assert fingerprint(rows) == json.loads(str(data["metadata"]))["test"]["sha256"]
    docs = [r[2]+"\n"+r[3]+"\n" for r in rows]
    labels = data["test_labels"]
    weights = load_projection("roles-v3")
    base = adapt(data["test"],weights) @ adapt(encode(unseen),weights).T
    results = {"v4": report(base,labels)}
    for name in ("tiny","mini","bge","e5"):
        model = Runner(name)
        start = time.perf_counter()
        if name in ("tiny","mini"):
            coefficient = json.loads((work / (name+"-ranker.json")).read_text())["cross_weight"]
            chosen = np.argsort(-base,axis=0)[:100]
            scores = base - 100
            for j,q in enumerate(unseen):
                idx = chosen[:,j]
                scores[idx,j] = base[idx,j] + coefficient * model.run([(q,docs[i]) for i in idx])
        else:
            prefix = "query: " if name == "e5" else "Represent this sentence for searching relevant passages: "
            q = model.run([prefix + text for text in unseen])
            scores = model.run([("passage: " if name=="e5" else "")+d for d in docs]) @ q.T
        results[name] = dict(**report(scores,labels), seconds=round(time.perf_counter()-start,2))
        print(name,results[name],flush=True)
        Path("retrieval-results.json").write_text(json.dumps(results,indent=2)+"\n")
        del model


if __name__ == "__main__":
    main(*map(Path,sys.argv[1:]))
