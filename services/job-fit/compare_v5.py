"""Compare fixed blends; use V4 ordering beyond the reranked candidate pool."""
from pathlib import Path
import sys
import json
import numpy as np
from ranking_cases import load, metrics


def compare(work):
    queries, docs, grades = load(work)
    assert grades.shape == (20, 50)
    base = np.load(work/"v4.npy")
    report = dict(queries=len(queries), jobs=len(docs), pairs=grades.size,
                  direct=int((grades == 2).sum()), adjacent=int((grades == 1).sum()),
                  models=[json.loads((work/(name+".json")).read_text()) for name in ("v4","tiny","mini","bge","e5")])
    for key in ["tiny","mini"]:
        weight = json.loads((work/(key+"-ranker.json")).read_text())["cross_weight"]
        scores = np.load(work/(key+".npy"))
        blended = base + weight * scores
        report[key] = dict(weight=weight, full=metrics(blended,grades))
        chosen = np.argsort(-base,axis=1)[:, :30]
        limited = base - 100
        np.put_along_axis(limited, chosen, np.take_along_axis(blended,chosen,axis=1), axis=1)
        report[key]["top30"] = metrics(limited, grades)
        print(key,report[key],flush=True)
    Path("v5-results.json").write_text(json.dumps(report,indent=2)+"\n")


if __name__ == "__main__":
    compare(Path(sys.argv[1]))
