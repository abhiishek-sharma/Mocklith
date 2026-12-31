"""Separate employers for background regularization, calibration and a new stress test."""
import argparse
import sqlite3
import re
import json
from pathlib import Path
import numpy as np
from role_data import batch, clean, split, employer, fingerprint, patterns, expanded, outside

# Separate job families from the original outside-role check.
background = re.compile(r"\b(?:physical therapist|dentist|barista|plumber|cashier|mechanic|attorney|bookkeeper|financial analyst|financial controller|radiologist|physician|medical assistant|occupational therapist|school teacher|construction manager|tax manager|bank teller|cook|bartender|housekeeper|receptionist|claims adjuster|civil engineer|chemical engineer|mechanical engineer|manufacturing engineer|structural engineer|architectural designer|patient coordinator|veterinary technician|forklift operator|courier|delivery driver|loan officer|credit analyst|underwriter)s?\b")


def prepare(path, output):
    parts = split(path)
    reserved = {employer(row[1]) for data in parts.values() for row in data}
    used = set()
    groups = {"background": [], "calibrate": [], "challenge": []}
    with sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True) as db:
        for raw, in db.execute("select posting from listings order by board,id"):
            job = json.loads(raw)
            title = clean(job["title"])
            if not background.search(title) or outside.search(title):
                continue
            owner = employer(job["board"])
            if not owner or owner in reserved or any(p.search(title) for p in patterns + expanded):
                continue
            text = job["title"] + "\n" + ", ".join(job.get("skills", [])) + "\n"
            if clean(text) in used:
                continue
            used.add(clean(text))
            bucket = int(fingerprint(owner)[:8], 16) % 5
            group = ["challenge", "calibrate", "background", "background", "background"][bucket]
            groups[group].append(text)
    print({k:len(v) for k,v in groups.items()}, flush=True)
    np.savez(output, **{k:batch(v) for k,v in groups.items()})


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("path", type=Path)
    parser.add_argument("output", type=Path)
    prepare(**vars(parser.parse_args()))
