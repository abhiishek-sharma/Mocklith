"""Create a private tag-only training supplement. Raw bodies never enter model files."""
import json
import os
from pathlib import Path
import re
import sqlite3
import sys
from collections import Counter
from collect_descriptions import ROOT
from prepare_descriptions import digest
from role_data import clean, employer, expanded, fingerprint, patterns, split
from evaluate_index import rules


def label(title):
    match = [i for i, (a,b) in enumerate(zip(patterns,expanded))
             if a.search(clean(title)) or b.search(clean(title))]
    return match[0] if len(match)==1 else None


def prepare(db, work):
    os.umask(0o077)
    groups = split(db)
    frozen = json.loads(Path("roles-results.json").read_text())
    for part in ("train","valid","test"):
        if fingerprint(groups[part]) != frozen[part]["sha256"]:
            raise ValueError("Changed employer split: "+part)
    blocked = {employer(r[1]) for group in groups.values() for r in group}
    blocked.update({"", "unknown", "undisclosed", "confidential", "anonymous", "none", "n a"})
    approved = set((ROOT/"historical-review-ids.txt").read_text().splitlines())
    with sqlite3.connect((ROOT/"snapshot.sqlite").as_uri()+"?mode=ro",uri=True) as conn:
        excluded = {k for k, in conn.execute("SELECT hash FROM corpus")}
    excluded.update(digest(body) for body in json.loads((work/"descriptions.json").read_text()))
    records = []
    seen = set()
    counts = Counter()
    with sqlite3.connect((ROOT/"historical.sqlite").as_uri()+"?mode=ro",uri=True) as conn:
        sql = """SELECT hash,employer,title,description,features FROM corpus
                 WHERE rich=1 AND source='djinni_recruitment_dataset_hf' ORDER BY hash"""
        for key,company,title,body,raw in conn.execute(sql):
            if key not in approved or key in excluded:
                continue
            owner = employer(company)
            if owner in blocked or digest(body)!=key:
                raise ValueError("Stale review list")
            target = label(title)
            if target is None:
                continue
            features = json.loads(raw)
            skills = features["skills"]
            if len(skills)<2 or not features["duties"] or any(line not in body for line in features["duties"]):
                raise ValueError("Invalid skill evidence")
            # Strip numeric changes and ignore repeated templates within one employer.
            template = (owner, target, tuple(sorted(skills)))
            if template in seen:
                counts["repeated_employer_role_tags"]+=1
                continue
            seen.add(template)
            # Retain only skill labels. Preferentially preserve duty-backed terms during dropout.
            duties = clean(" ".join(features["duties"]))
            supported = [s for s in skills if clean(s) and re.search(r"\b"+re.escape(clean(s))+r"\b",duties)]
            records.append([fingerprint(owner),key,target,skills,supported])
    counts["retained"] = len(records)
    print(dict(counts), Counter(list(rules)[r[2]] for r in records), flush=True)
    (ROOT/"v6-tags.json").write_text(json.dumps(records))


if __name__ == "__main__":
    prepare(Path(sys.argv[1]),Path(sys.argv[2]))
