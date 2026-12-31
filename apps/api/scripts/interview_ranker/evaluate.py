"""Measure recovery of authored topics, separately from end-to-end JD relevance."""

import argparse
import json
from collections import Counter
from pathlib import Path

from app.interview.topic_ranker import ARTIFACT, features, load_model, score, terms
from scripts.interview_ranker.dataset import DATA, catalog, digest
from scripts.interview_ranker.train import read


def evaluate(folder: Path, model_path: Path):
    roles, topics = catalog()
    weights = load_model(model_path)
    if set(weights) != set(topics):
        raise ValueError("Unexpected topic set")
    # Reference: overlap with the most similar single training phrase, no learned weights.
    reference = {k: [terms(d) for d in duties[:-1]] for k, (_, duties) in topics.items()}
    comparisons = {}
    for role, focus, support, target, other in read(folder, "test"):
        family, duties = topics[target]
        if (
            role != roles[family][-1]
            or focus != duties[-1]
            or topics[other][0] != family
            or support
            not in {ds[-1] for k, (f, ds) in topics.items() if f == family and k != target}
        ):
            raise ValueError("Test row must have unseen text and a same-family alternative")
        group = comparisons.setdefault((role, focus, support, target), set())
        if target == other or other in group:
            raise ValueError("Invalid alternative")
        group.add(other)
    if len(comparisons) != sum(
        sum(other_group == group for other_group, _ in topics.values()) - 1
        for group, _ in topics.values()
    ):
        raise ValueError("Incomplete evaluation contexts")
    counts = {name: Counter() for name in ("lexical", "trained")}
    by_family = {family: Counter() for family in roles}
    all_topics = set(topics)
    for (role, duty, support, target), rivals in comparisons.items():
        family = topics[target][0]
        if rivals | {target} != {k for k, v in topics.items() if v[0] == family}:
            raise ValueError("Incomplete comparison set")
        x = features(role, duty, (support,))
        words = terms(duty)
        lexical = {
            k: max(len(words & r) / len(words | r) for r in docs) for k, docs in reference.items()
        }
        trained = {k: score(row, x) for k, row in weights.items()}
        for name, values in (("lexical", lexical), ("trained", trained)):
            result = counts[name]
            pos = values[target]
            result["pairs"] += len(rivals)
            result["wins"] += sum(pos > values[k] for k in rivals)
            result["ties"] += sum(pos == values[k] for k in rivals)
            result["inputs"] += 1
            # Ties are misses for both retrieval metrics, with no catalog-order advantage.
            correct = all(pos > values[k] for k in rivals)
            result["first_within_family"] += correct
            result["first_among_97"] += all(pos > values[k] for k in all_topics - {target})
            if name == "trained":
                by_family[family]["first_within_family"] += correct
                by_family[family]["inputs"] += 1
    for result in counts.values():
        result["pair_win_pct"] = round(100 * result["wins"] / result["pairs"], 2)
        for key in ("first_within_family", "first_among_97"):
            result[key + "_pct"] = round(100 * result[key] / result["inputs"], 2)
    return {"model_sha256": digest(model_path), **counts, "trained_by_family": by_family}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--folder", type=Path, default=DATA)
    parser.add_argument("--model", type=Path, default=ARTIFACT)
    args = parser.parse_args()
    report = evaluate(args.folder, args.model)
    (args.folder / "evaluation.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))
