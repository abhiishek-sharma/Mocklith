"""Compare three encoders on fixed role, description, and unrelated-role checks."""
import argparse
import json
import hashlib
from pathlib import Path
import numpy as np
from safetensors import safe_open
from evaluate_index import metrics, rows, unseen
from runtime import encode, normalize, projection as pilot

# Generic role + skill stress cases. These are illustrative, not extracted from users.
app_profiles = [
    "software engineer, TypeScript, JavaScript, React, Next.js",
    "software engineer, Python, PostgreSQL, FastAPI, Django",
    "AI engineer, Python, PyTorch, LLMs, RAG",
    "data engineer, SQL, Excel, Tableau, Power BI",
    "DevOps engineer, AWS, Kubernetes, Terraform",
    "UX designer, Figma",
    "business development, Salesforce, CRM",
    "security engineer, SIEM, AWS",
    "software engineer, Java, Selenium, Playwright",
    "recruiter, Talent acquisition",
]


def run(cache, descriptions, background, weights, output):
    fixtures = json.loads(Path("../../apps/web/src/lib/fit-profiles.json").read_text())
    extracted = [r["query"] for r in fixtures]
    data = np.load(cache)
    extra = np.load(descriptions)
    challenge = np.load(background)["challenge"]
    report = json.loads(str(data["metadata"]))
    original = json.loads(Path("index-results.json").read_text())
    report["same_test"] = report["test"]["sha256"] == original["sample_sha256"]
    report["challenge_n"] = len(challenge)
    report["description_n"] = len(extra["labels"])
    report["description_sha256"] = str(extra["sample"])
    report["adapter_sha256"] = hashlib.sha256(weights.read_bytes()).hexdigest()
    with safe_open(weights, framework="numpy") as f:
        metadata = f.metadata()
        if any(metadata[k] != report[k]["sha256"] for k in ("train", "valid")) or metadata["encoder"] != report["model_sha256"]:
            raise ValueError("Training data or model mismatch")
        report["selection"] = json.loads(metadata["selection"])
        candidate = f.get_tensor("project.weight")
    for name, profiles in [("original", [r[0] for r in rows]), ("unseen", unseen), ("app", app_profiles), ("extracted", extracted)]:
        p = encode(profiles)
        entries = report[name] = {}
        for model, matrix in [("base", None), ("pilot", pilot), ("v2", candidate)]:
            def transform(x):
                return x if matrix is None else normalize(np.concatenate((x, x @ matrix.T), axis=1))
            targets = transform(p).T
            false_hits = (transform(data["outside"]) @ targets >= .45).any(axis=1)
            entry = entries[model] = {"unrelated_above_threshold": int(false_hits.sum())}
            entry["challenge_hits"] = int(((transform(challenge) @ targets >= .45).any(axis=1)).sum())
            for task, x, y in [("titles", data["test"], data["test_labels"]),
                               ("skills", data["skills_only"], data["test_labels"]),
                               ("descriptions", extra["descriptions"], extra["labels"])]:
                scores = transform(x) @ targets
                entry[task] = metrics(scores, y)
                if task == "titles":
                    mixed = np.vstack([scores, transform(data["outside"]) @ targets])
                    all_labels = np.concatenate((y, data["outside_labels"]))
                    entry["mixed_hits_20"] = sum(int(np.sum(all_labels[np.argsort(-col)[:20]] == i))
                                                 for i, col in enumerate(mixed.T))
            print(name, model, *(entry[t]["top1"] for t in ("titles","skills","descriptions")),
                  entry["mixed_hits_20"], entry["unrelated_above_threshold"],
                  entry["titles"]["correct_above_threshold"], entry["titles"]["above_threshold"], entry["challenge_hits"])
    output.write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for field in ("cache", "descriptions", "background", "weights", "output"):
        parser.add_argument(field, type=Path)
    run(**vars(parser.parse_args()))
