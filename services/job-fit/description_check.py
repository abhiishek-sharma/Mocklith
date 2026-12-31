"""Additional role check using descriptions from employers absent from training."""
import argparse
from pathlib import Path
import json
import sqlite3
import zlib
import numpy as np
from role_data import split, employer, clean, patterns, expanded, batch, fingerprint


def prepare(db, path):
    partitions = split(db)
    excluded = {employer(row[1]) for row in partitions["train"] + partitions["valid"]}
    ids, texts, labels, listings = [], [], [], []
    seen = set()
    with sqlite3.connect(db.resolve().as_uri() + "?mode=ro", uri=True) as con:
        for raw, blob in con.execute("select posting, description from listings where description is not null order by board,id"):
            job = json.loads(raw)
            if employer(job["board"]) in excluded or blob in seen:
                continue
            title = clean(job["title"])
            matches = [i for i, (a,b) in enumerate(zip(patterns, expanded)) if a.search(title) or b.search(title)]
            if len(matches) != 1:
                continue
            seen.add(blob)
            text = zlib.decompress(blob, -15).decode().strip()
            if len(text) < 200:
                continue
            # No title or skill prefix. The description itself may still mention the role.
            texts.append(text[:2400])
            listings.append("\n".join([job["title"], ", ".join(job.get("skills", [])), text])[:2400])
            ids.append(job["id"])
            labels.append(matches[0])
    print("Eligible description checks", len(texts), flush=True)
    if texts:
        np.savez(path, descriptions=batch(texts), listings=batch(listings), labels=labels, sample=fingerprint(ids))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("db", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    prepare(args.db, args.output)
