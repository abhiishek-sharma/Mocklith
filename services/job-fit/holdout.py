"""Additional evaluation only. Use employers already reserved for the 5K test."""
import argparse
import json
from pathlib import Path
import random
import sqlite3
import numpy as np
from role_data import batch, employer, fingerprint, key, patterns, expanded, split


def prepare(db, output):
    partitions = split(db)
    owners = {employer(r[1]) for r in partitions["test"]}
    used = {key(r[2], r[3].split(", ") if r[3] else [])
            for group in partitions.values() for r in group}
    ids = {r[4] for group in partitions.values() for r in group}
    seen = set()
    groups = [[] for _ in patterns]
    with sqlite3.connect(db.resolve().as_uri() + "?mode=ro", uri=True) as con:
        for raw, in con.execute("select posting from listings order by board,id"):
            job = json.loads(raw)
            owner = employer(job["board"])
            if owner not in owners or job["id"] in ids:
                continue
            title, skills = key(job["title"], job.get("skills", []))
            if (title, skills) in used or (owner, title) in seen:
                continue
            matches = [i for i, (p, q) in enumerate(zip(patterns, expanded))
                       if p.search(title) or q.search(title)]
            if len(matches) != 1:
                continue
            used.add((title, skills))
            ids.add(job["id"])
            seen.add((owner, title))
            groups[matches[0]].append((job["id"], owner, job["title"], ", ".join(job.get("skills", [])), matches[0]))
    rng = random.Random(598)
    rows = []
    remainder = []
    for group in groups:
        chosen = rng.sample(group, min(len(group), 150))
        rows.extend(chosen)
        chosen_ids = {r[0] for r in chosen}
        remainder.append([r for r in group if r[0] not in chosen_ids])
    rng.shuffle(rows)
    audit = []
    for group in remainder:
        audit.extend(rng.sample(group, min(len(group), 150)))
    rng.shuffle(audit)
    print("Audit", len(audit), flush=True)
    print("New sample", len(rows), len(set(r[1] for r in rows)), flush=True)
    np.savez(output, jobs=batch([r[2]+"\n"+r[3]+"\n" for r in rows]),
             labels=[r[4] for r in rows], sample=fingerprint(rows),
             audit=batch([r[2]+"\n"+r[3]+"\n" for r in audit]),
             audit_labels=[r[4] for r in audit], audit_hash=fingerprint(audit),
             employers=len(set(r[1] for r in rows)), no_skills=sum(not r[3] for r in rows))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("db", type=Path)
    parser.add_argument("output", type=Path)
    prepare(**vars(parser.parse_args()))
