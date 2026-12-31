"""Paired evaluation on the old benchmarks and a separate sample of jobs."""
import argparse
from pathlib import Path
import hashlib
import json
import numpy as np
from safetensors.numpy import load_file
from evaluate_roles import app_profiles, unseen, rows
from evaluate_index import rules
from runtime import adapt, encode, root
from train_roles import development


def compare(cache, background, descriptions, holdout, output):
    data, extra = np.load(cache), np.load(descriptions)
    reserved = np.load(holdout)
    negatives = np.vstack([data["outside"], np.load(background)["challenge"]])
    extracted = json.loads(Path("../../apps/web/src/lib/fit-profiles.json").read_text())
    metadata = json.loads(str(data["metadata"]))
    previous = json.loads(Path("roles-results.json").read_text())
    assert metadata["test"]["sha256"] == previous["test"]["sha256"]
    assert metadata["model_sha256"] == hashlib.sha256((root / "model.onnx").read_bytes()).hexdigest()
    assert previous["description_sha256"] == str(extra["sample"])
    result = dict(holdout_sha256=str(reserved["sample"]), employers=int(reserved["employers"]),
                  no_skills=int(reserved["no_skills"]), negative_count=len(negatives),
                  test_sha256=metadata["test"]["sha256"], weights={})
    versions = {}
    for version in ("v2", "v3"):
        path = Path("roles-" + version + ".safetensors")
        versions[version] = load_file(path)["project.weight"]
        result["weights"][version] = hashlib.sha256(path.read_bytes()).hexdigest()
    assert result["weights"]["v2"] == previous["adapter_sha256"]
    # Round the 98th percentile of nonmatch maxima up to the next hundredth.
    calibration = np.load(background)["calibrate"]
    reference = adapt(encode(development), versions["v3"])
    maxima = (adapt(calibration, versions["v3"]) @ reference.T).max(axis=1)
    cutoff = int(np.ceil(100 * np.quantile(maxima, .98))) / 100
    result["cutoffs"] = {"v2": .45, "v3": cutoff}
    result["audit_hash"] = str(reserved["audit_hash"])
    for name, profiles in [("original", [r[0] for r in rows]), ("alternate", unseen),
                           ("generic", app_profiles), ("extracted", [r["query"] for r in extracted])]:
        features = encode(profiles)
        result[name] = {}
        for version, weights in versions.items():
            threshold = result["cutoffs"][version]
            targets = adapt(features, weights).T
            metrics = result[name][version] = {}
            false_scores = adapt(negatives, weights) @ targets
            metrics["unrelated_above_045"] = int((false_scores >= .45).any(axis=1).sum())
            metrics["unrelated_above_cutoff"] = int((false_scores >= threshold).any(axis=1).sum())
            for task, jobs, labels in [
                ("titles", data["test"], data["test_labels"]),
                ("skills", data["skills_only"], data["test_labels"]),
                ("descriptions", extra["descriptions"], extra["labels"]),
                ("listings", extra["listings"], extra["labels"]),
                ("audit", reserved["audit"], reserved["audit_labels"]),
                ("additional", reserved["jobs"], reserved["labels"]),
            ]:
                scores = adapt(jobs, weights) @ targets
                winners = scores.argmax(axis=1)
                match = winners == labels
                counts = {}
                for role, key in enumerate(rules):
                    mask = labels == role
                    counts[key] = [int(match[mask].sum()), int(mask.sum())]
                metrics[task] = dict(n=len(jobs), correct=int(match.sum()), by_role=counts)
                if task == "titles":
                    mixed = np.vstack([scores, false_scores])
                    actual = np.concatenate((labels, np.full(len(false_scores), -1)))
                    metrics["hits_top20"] = sum(int((actual[np.argsort(-col)[:20]] == i).sum())
                                                for i, col in enumerate(mixed.T))
                    metrics["above_cutoff"] = int((scores >= threshold).sum())
                    metrics["correct_above_cutoff"] = int((scores[np.arange(len(labels)), labels] >= threshold).sum())
                    metrics["above_045"] = int((scores >= .45).sum())
                    metrics["correct_above_045"] = int((scores[np.arange(len(labels)), labels] >= .45).sum())
            print(name, version, *(metrics[t]["correct"] for t in ("titles","skills","descriptions","listings","additional","audit")),
                  metrics["titles"]["by_role"]["QA"], metrics["unrelated_above_cutoff"], metrics["hits_top20"])
    output.write_text(json.dumps(result, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for arg in ("cache", "background", "descriptions", "holdout", "output"):
        parser.add_argument(arg, type=Path)
    compare(**vars(parser.parse_args()))
