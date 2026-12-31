"""Create a skills-only cache, without input titles or employer identifiers."""
import argparse
import json
from pathlib import Path
import sqlite3
import zlib
import numpy as np
from role_data import split, fingerprint, clean, employer, patterns, expanded, batch


def prepare(db, work):
    work.mkdir(mode=0o700, parents=True, exist_ok=True)
    groups = split(db)
    arrays = {}
    for part in ("train", "valid", "test"):
        rows = groups[part]
        selected = [row for row in rows if row[3]]
        arrays[part + "_id"] = fingerprint(rows)
        arrays[part] = [r[3] for r in selected]
        arrays[part + "_labels"] = [r[0] for r in selected]
        print(part, len(selected), np.bincount(arrays[part + "_labels"]), flush=True)
    excluded = {employer(r[1]) for part in ("train", "valid") for r in groups[part]}
    ids, texts, labels = [], [], []
    seen = set()
    with sqlite3.connect(db.resolve().as_uri() + "?mode=ro", uri=True) as con:
        for raw, blob in con.execute("select posting,description from listings where description is not null order by board,id"):
            job = json.loads(raw)
            if employer(job["board"]) in excluded or blob in seen:
                continue
            title = clean(job["title"])
            matches = [i for i, (p,q) in enumerate(zip(patterns, expanded)) if p.search(title) or q.search(title)]
            if len(matches) != 1:
                continue
            seen.add(blob)
            text = zlib.decompress(blob, -15).decode().strip()
            if len(text) >= 200:
                ids.append(job["id"])
                texts.append(text)
                labels.append(matches[0])
    arrays["desc_id"] = fingerprint(ids)
    arrays["desc_labels"] = labels
    (work / "descriptions.json").write_text(json.dumps(texts))
    for part in ("train", "valid"):
        arrays[part + "_encoded"] = batch(arrays[part])
    np.savez(work / "masked.npz", **arrays)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("db", type=Path)
    parser.add_argument("work", type=Path)
    prepare(**vars(parser.parse_args()))
