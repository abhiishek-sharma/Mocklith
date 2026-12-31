"""Compare small encoders against the frozen skills-only task. No titles or new labels."""
from collections import Counter, defaultdict
import json
from pathlib import Path
import sys
import numpy as np
from evaluate_skills import report, unseen
from reranker import Runner


def run(work):
    data = np.load(work / "masked.npz")
    baseline = json.loads((work / "report.json").read_text())
    assert baseline["test_hash"] == str(data["test_id"]) == json.loads(Path("roles-results.json").read_text())["test"]["sha256"]
    tags, y = data["test"].tolist(), data["test_labels"]
    assert len(tags) == len(y) == 5000 and all(tags)
    groups = defaultdict(Counter)
    for text, label in zip(tags, y):
        groups[text][int(label)] += 1
    result = dict(test_hash=baseline["test_hash"], distinct_strings=len(groups),
                  ambiguous_rows=sum(sum(c.values()) for c in groups.values() if len(c)>1),
                  oracle_ceiling=sum(max(c.values()) for c in groups.values()),
                  v4=baseline["historical"]["alternate"]["v4"])
    for name in ("bge", "e5"):
        runner = Runner(name)
        qprefix = "query: " if name=="e5" else "Represent this sentence for searching relevant passages: "
        dprefix = "passage: " if name=="e5" else ""
        queries = runner.run([qprefix + q for q in unseen])
        unique = list(groups)
        vectors = runner.run([dprefix + t for t in unique])
        lookup = dict(zip(unique, vectors @ queries.T))
        scores = np.stack([lookup[t] for t in tags])
        result[name] = report(scores, y, np.ones(len(tags), bool))
        print(name, result[name]["correct"], flush=True)
        del runner
    Path("encoder-skills-results.json").write_text(json.dumps(result, indent=2)+"\n")


if __name__ == "__main__":
    run(Path(sys.argv[1]))
