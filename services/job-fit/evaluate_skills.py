"""Evaluate hidden-title ranking on frozen jobs and re-extracted description tags."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np
from safetensors import safe_open
from evaluate_roles import app_profiles, rows, unseen
from evaluate_index import rules
from role_data import batch
from runtime import encode, load_projection, adapt
from skill_model import SkillModel, combine


def report(scores, y, present):
    # Keep examples without tags in the denominator as misses.
    rank = np.argsort(-scores, axis=1)
    top1 = (rank[:, 0] == y) & present
    top3 = (rank[:, :3] == y[:, None]).any(axis=1) & present
    return dict(n=len(y), coverage=int(present.sum()), correct=int(top1.sum()), top3=int(top3.sum()),
                by_role={role: [int(top1[y == i].sum()), int((y == i).sum())] for i,role in enumerate(rules)})


def run(work, cache, output):
    masked = np.load(work / "masked.npz")
    stored = np.load(cache)
    meta = json.loads(str(stored["metadata"]))
    features = json.loads((work / "features.json").read_text())
    reference = json.loads(Path("roles-results.json").read_text())
    assert str(masked["desc_id"]) == reference["description_sha256"]
    assert meta["test"]["sha256"] == reference["test"]["sha256"] == str(masked["test_id"])
    np.testing.assert_array_equal(masked["test_labels"], stored["test_labels"])
    with safe_open("skills-v4.safetensors", framework="numpy") as file:
        for part in ("train", "valid"):
            assert file.metadata()[part] == meta[part]["sha256"]
    projection = load_projection("roles-v3")
    model = SkillModel()
    output_data = dict(test_hash=str(masked["test_id"]), description_hash=str(masked["desc_id"]),
                       model_hash=hashlib.sha256(Path("skills-v4.safetensors").read_bytes()).hexdigest(),
                       blend=model.blend, postings_with_duties=sum(bool(r["duties"]) for r in features["postings"]),
                       postings_with_years=sum(r["years"] is not None for r in features["postings"]))
    fixtures = json.loads(Path("../../apps/web/src/lib/fit-profiles.json").read_text())
    panels = {"alternate":unseen, "original":[r[0] for r in rows], "generic":app_profiles,
              "app":[r["query"] for r in fixtures]}
    encoded = {name:encode(texts) for name, texts in panels.items()}
    for source in ("historical", "original", "skills"):
        if source == "historical":
            tags = [s.split(", ") for s in masked["test"]]
            y = masked["test_labels"]
            embeddings = stored["skills_only"]
        else:
            tags = [r[source] for r in features["postings"]]
            y = masked["desc_labels"]
            embeddings = batch([", ".join(row) or "unspecified" for row in tags])
        present = np.array([bool(t) for t in tags])
        section = output_data[source] = {"mean_tags": float(np.mean([len(t) for t in tags]))}
        for name, p in encoded.items():
            semantic = adapt(embeddings, projection) @ adapt(p, projection).T
            evidence = model.affinity(tags, p @ projection.T)
            v4 = combine(semantic, evidence, model.blend)
            section[name] = dict(v3=report(semantic, y, present), v4=report(v4, y, present))
            if source == "historical":
                # Isolate the effect of the V4 mixer on unchanged title + skill inputs.
                title_scores = adapt(stored["test"], projection) @ adapt(p, projection).T
                section[name]["titles_v3"] = report(title_scores, y, present)
                section[name]["discarded_direct_blend"] = report(title_scores + .04 * evidence, y, present)
            print(source, name, [v["correct"] for v in section[name].values()], int(present.sum()))
    output.write_text(json.dumps(output_data,indent=2)+"\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for arg in ("work","cache","output"):
        parser.add_argument(arg,type=Path)
    run(**vars(parser.parse_args()))
