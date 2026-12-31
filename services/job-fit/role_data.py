"""Prepare cached embeddings from a read-only Mocklith index. Reserve the prior 5K first."""
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import numpy as np

from evaluate_index import sample, patterns, rules
from runtime import encode, root

# Expand coverage where the original test used very narrow forms, especially QA.
extra = [
    r"front ?end|web ui developer|reactjs developer",
    r"back ?end|server side engineer|api developer|django developer",
    r"machine learning|llm engineer|nlp scientist|deep learning|computer vision engineer",
    r"business intelligence developer|bi analyst|product analyst|analytics specialist",
    r"site reliability|cloud operations engineer|infrastructure automation engineer",
    r"interaction designer|ux ui designer|digital product designer",
    r"sales representative|business development representative|sales manager",
    r"information security|cyber ?security|threat hunter|soc analyst|penetration tester",
    r"quality assurance (?:automation|analyst|engineer)|qa tester|qa analyst|test automation|software tester|qa lead",
    r"talent sourcer|talent acquisition|recruiting specialist|recruitment consultant",
]
expanded = [re.compile(r"\b(?:" + p + r")s?\b") for p in extra]
# Unrelated job families, for a separate stress test.
outside = re.compile(r"\b(?:registered nurse|truck driver|pharmacist|dental hygienist|warehouse associate|sous chef|veterinarian|paralegal|electrician|physiotherapist|flight attendant|restaurant manager|payroll specialist|tax accountant|legal counsel)s?\b")


def clean(text):
    return " ".join(re.findall(r"\w+", text.casefold()))


def employer(name):
    return re.sub(r"(?:\s+(?:inc|corp|corporation|llc|ltd|limited|gmbh|pvt|plc))+$", "", clean(name))


def key(title, skills):
    return clean(title), tuple(sorted(s.casefold() for s in skills))


def fingerprint(value):
    return hashlib.sha256(json.dumps(value).encode()).hexdigest()


def split(path):
    test = sample(path, 5000)
    owners = {employer(r[1]) for r in test}
    ids = {r[4] for r in test}
    used = {key(r[2], r[3].split(", ")) for r in test}
    partitions = {"train": [], "valid": [], "test": test, "outside": []}
    seen = set()
    with sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True) as db:
        for raw, in db.execute("select posting from listings order by board,id"):
            job = json.loads(raw)
            company = employer(job["board"])
            if not company or company in owners or job["id"] in ids:
                continue
            title, skills = key(job["title"], job.get("skills", []))
            if (title, skills) in used or (company, title) in seen:
                continue
            matches = [i for i, (a, b) in enumerate(zip(patterns, expanded))
                       if a.search(title) or b.search(title)]
            validation = int(fingerprint(company)[:8], 16) % 5 == 0
            if len(matches) == 1:
                label = matches[0]
                part = "valid" if validation else "train"
            elif validation and not matches and outside.search(title):
                label, part = -1, "outside"
            else:
                continue
            used.add((title, skills))
            seen.add((company, title))
            ids.add(job["id"])
            partitions[part].append((label, job["board"], job["title"], ", ".join(job.get("skills", [])), job["id"]))
    return partitions


def batch(texts):
    return np.vstack([encode(texts[i:i+16]) for i in range(0, len(texts), 16)])


def prepare(path, output):
    groups = split(path)
    report = {}
    arrays = {}
    train_owners = {employer(r[1]) for r in groups["train"]}
    for part, data in groups.items():
        owners = {employer(r[1]) for r in data}
        if part != "train":
            assert owners.isdisjoint(train_owners)
        counts = Counter(r[0] for r in data)
        if part != "outside":
            assert len(counts) == len(rules)
        report[part] = dict(n=len(data), companies=len(owners), sha256=fingerprint(data),
                            counts={k: counts[i] for i, k in enumerate(rules)} if part != "outside" else {})
        print(part, len(data), len(owners), sorted(counts.items()), flush=True)
    report["model_sha256"] = hashlib.sha256((root / "model.onnx").read_bytes()).hexdigest()
    for part, data in groups.items():
        arrays[part] = batch([r[2] + "\n" + r[3] + "\n" for r in data])
        arrays[part + "_labels"] = np.array([r[0] for r in data])
        if part == "test":
            arrays["skills_only"] = batch([r[3] for r in data])
        print("Encoded", part, flush=True)
    np.savez(output, metadata=json.dumps(report), **arrays)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("db", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    prepare(args.db, args.output)
