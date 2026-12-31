"""Run each model in a separate process. Save only aggregate metrics and temporary scores."""
import json
import resource
import sys
from pathlib import Path
from time import perf_counter
import numpy as np
from ranking_cases import load, metrics
from runtime import adapt, encode, load_projection
from reranker import Runner


def run(work, name):
    queries, jobs, grades = load(work)
    docs = ["\n".join([", ".join(j["skills"]), *j["duties"]])[:2400] for j in jobs]
    runner = Runner(name) if name != "v4" else None
    start = perf_counter()
    if name in ("tiny", "mini"):
        scores = runner.run([(q,j) for q in queries for j in docs]).reshape(len(queries),len(jobs))
    elif name == "v4":
        weights = load_projection("roles-v3")
        vectors = np.vstack([encode(docs[i:i+16]) for i in range(0,len(docs),16)])
        scores = adapt(encode(queries),weights) @ adapt(vectors,weights).T
    else:
        prefix = "query: " if name == "e5" else "Represent this sentence for searching relevant passages: "
        scores = runner.run([prefix+q for q in queries]) @ runner.run([("passage: " if name == "e5" else "")+j for j in docs]).T
    report = dict(model=name, seconds=round(perf_counter()-start,3),
                  process_peak_mib=round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/
                                         (1048576 if sys.platform=="darwin" else 1024),1),
                  **metrics(scores, grades))
    if not np.isfinite(scores).all():
        raise ValueError("Nonfinite score")
    np.save(work / (name+".npy"), scores)
    (work/(name+".json")).write_text(json.dumps(report))
    print(report, flush=True)


if __name__ == "__main__":
    run(Path(sys.argv[1]), sys.argv[2])
