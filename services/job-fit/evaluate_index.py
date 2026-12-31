"""Compare the original frozen model and pilot on a reproducible local employer snapshot."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import random
import re
import resource
import sqlite3
import sys
import time
import numpy as np
from examples import rows
from runtime import encode, adapt, root

# One high-specificity title rule per training profile, in examples.py order.
rules = {
    "Frontend": r"(?:front[ -]?end|react|ui) (?:web |software )?(?:engineer|developer)",
    "Backend": r"(?:back[ -]?end|server[ -]?side|python) (?:software )?(?:engineer|developer)|(?:developer|engineer) (?:back[ -]?end|server[ -]?side)",
    "Machine learning": r"(?:machine learning|ml|nlp|artificial intelligence|ai|deep learning|genai) (?:software |research )?(?:engineer|scientist|developer)",
    "Data analysis": r"data analyst|business intelligence analyst|analytics analyst",
    "DevOps": r"devops|site reliability engineer|cloud infrastructure engineer|sre",
    "Product design": r"(?:product|ux|ui ux|user experience) designer",
    "Sales": r"account executive|sales executive|sales development representative",
    "Security": r"(?:security|soc|cybersecurity) (?:operations |incident response )?(?:analyst|engineer)",
    "QA": r"qa engineer|test automation engineer|software (?:test|quality assurance) engineer|sdet|qa automation",
    "Recruiting": r"recruiter|talent acquisition (?:specialist|partner|manager|consultant)",
}
unseen = [
    "Web UI programmer building accessible interfaces with Vue and JavaScript",
    "Server side developer working on Go microservices, Redis and REST endpoints",
    "Applied AI scientist building computer vision models with TensorFlow",
    "Business intelligence specialist creating Power BI reports and dashboards",
    "Site reliability engineer managing Linux, CI/CD pipelines and Azure",
    "UX designer building interaction flows and user interface prototypes",
    "Enterprise sales representative, lead generation and customer acquisition",
    "Cybersecurity engineer investigating threats and protecting networks",
    "Software test engineer writing automated regression suites with Cypress",
    "Technical recruiter responsible for candidate sourcing and interviews",
]
patterns = [re.compile(r"\b(?:" + p + r")s?\b") for p in rules.values()]


def sample(path, size):
    groups = [[] for _ in rules]
    seen = set()
    inputs = set()
    with sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True) as db:
        for (raw,) in db.execute("select posting from listings order by board,id"):
            job = json.loads(raw)
            title = " ".join(re.findall(r"[a-z0-9]+", job["title"].lower()))
            skills = ", ".join(job.get("skills", []))
            if not skills or (job["board"], title) in seen:
                continue
            matches = [i for i, pattern in enumerate(patterns) if pattern.search(title)]
            key = (title, tuple(sorted(job["skills"])))
            if len(matches) == 1 and key not in inputs:
                inputs.add(key)
                seen.add((job["board"], title))
                groups[matches[0]].append((matches[0], job["board"], job["title"], skills, job["id"]))
    rng = random.Random(42)
    print("Eligible by class", list(map(len, groups)), flush=True)
    assert sum(map(len, groups)) >= size and all(groups)
    for group in groups:
        rng.shuffle(group)
    result = []
    while len(result) < size:
        for group in groups:
            if group and len(result) < size:
                result.append(group.pop())
    rng.shuffle(result)
    assert len(set(r[-1] for r in result)) == size
    return result


def metrics(scores, labels):
    rank = np.argsort(-scores, axis=1)
    pred = rank[:, 0]
    correct = pred == labels
    by_role = {}
    for i, name in enumerate(rules):
        mask = labels == i
        top = np.argsort(-scores[:, i])[:20]
        wrong = Counter(pred[mask & ~correct]).most_common(1)
        by_role[name] = dict(n=int(mask.sum()), correct=int(correct[mask].sum()),
                             top20_hits=int(mask[top].sum()),
                             most_confused_with=list(rules)[wrong[0][0]] if wrong else None)
    above = scores >= .45
    return dict(above_threshold=int(above.sum()), correct_above_threshold=int(above[np.arange(len(labels)), labels].sum()), top1=int(correct.sum()), top3=int((rank[:, :3] == labels[:, None]).sum()),
                macro_recall=round(float(np.mean([v["correct"]/v["n"] for v in by_role.values()])), 5),
                hits_at_20=sum(v["top20_hits"] for v in by_role.values()), by_role=by_role)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("db", type=Path)
    parser.add_argument("--size", type=int, default=5000)
    parser.add_argument("--out", type=Path, default=Path("index-results.json"))
    args = parser.parse_args()
    data = sample(args.db, args.size)
    labels = np.asarray([r[0] for r in data])
    known = encode([r[0] for r in rows])
    fresh = encode(unseen)
    result = dict(n=len(data), employers=len(set(r[1] for r in data)),
                  sample_sha256=hashlib.sha256(json.dumps(data).encode()).hexdigest(),
                  adapter_sha256=hashlib.sha256(Path("pilot.safetensors").read_bytes()).hexdigest(),
                  model_sha256=hashlib.sha256((root / "model.onnx").read_bytes()).hexdigest())
    for mode in ["title_skills", "skills_only"]:
        texts = [r[2] + "\n" + r[3] + "\n" if mode == "title_skills" else r[3] for r in data]
        start = time.perf_counter()
        embeddings = np.vstack([encode(texts[i:i+16]) for i in range(0, len(texts), 16)])
        for suffix, profiles in [("", known), ("_unseen", fresh)]:
            base = embeddings @ profiles.T
            pilot = adapt(embeddings) @ adapt(profiles).T
            elapsed = time.perf_counter() - start
            a = base.argmax(1) == labels
            b = pilot.argmax(1) == labels
            result[mode + suffix] = dict(unique_inputs=len(set(texts)), seconds=round(elapsed, 2),
                                improved=int((b & ~a).sum()), regressed=int((a & ~b).sum()),
                                base=metrics(base, labels), pilot=metrics(pilot, labels))
            print(mode + suffix, elapsed, a.sum(), b.sum(), flush=True)
    result["peak_mib"] = round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss /
                               (1048576 if sys.platform == "darwin" else 1024), 1)
    args.out.write_text(json.dumps(result, indent=2) + "\n")


if __name__ == "__main__":
    main()
