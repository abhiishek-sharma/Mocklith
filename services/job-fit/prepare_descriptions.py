"""Build separate offline research pools, with provenance and conservative quality flags."""
from collections import Counter
import csv
import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
import tempfile
import unicodedata

from collect_descriptions import ROOT, plain

BASE = Path(__file__).resolve().parent
HIST_HASH = "7d3c201a3b0481930220b4c043b4678bad09582c1e40bd9886b6128085e69a3b"
URL = re.compile(r"https?://\S+|www\.\S+", re.I)
PHONE = re.compile(r"(?<!\w)\+?\d(?:[ ().-]*\d){9,14}(?!\w)")
WORDS = re.compile(r"[a-zA-Z]{2,}")
ENGLISH = re.compile(r"\b(?:and|the|you|with|working|for|have|our|to|are|from|your|this|will|experience|of)\b", re.I)


def historical():
    path = ROOT / "historical.csv"
    with path.open("rb") as f:
        if hashlib.file_digest(f,"sha256").hexdigest() != HIST_HASH:
            raise ValueError("Historical CSV checksum mismatch")
    with path.open(encoding="utf-8-sig",newline="") as f:
        for r in csv.DictReader(f):
            yield (r["record_id"],r["source_name"],r["company_name"],r["job_title"],
                   plain(r["job_description"]),r["posting_date"])


def snapshot():
    with sqlite3.connect((ROOT/"details.sqlite").as_uri()+"?mode=ro",uri=True) as src:
        yield from src.execute("SELECT url,source,employer,title,text,collected FROM details ORDER BY url")


def normalize(text):
    text = unicodedata.normalize("NFKC", text)
    return PHONE.sub("[phone]", URL.sub("[link]", text)).strip()


def digest(text):
    # Ignore tracking links, punctuation, whitespace, case and changing numeric identifiers.
    key = " ".join(re.findall(r"[^\W\d_]+[+#]*", text.casefold()))
    return hashlib.sha256(key.encode()).hexdigest()


def substantial(text):
    return len(text)>=700 and len(WORDS.findall(text))>=100 and len(set(ENGLISH.findall(text.lower())))>=5


def build(pool):
    os.umask(0o077)
    data = historical() if pool=="historical" else snapshot()
    output = ROOT / (pool+".sqlite")
    with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
        tmp = Path(tmp)
        db = sqlite3.connect(tmp/"out.sqlite")
        db.execute("""CREATE TABLE corpus (
            hash TEXT PRIMARY KEY, origin_id TEXT, source TEXT, employer TEXT, title TEXT,
            description TEXT, source_date TEXT, features TEXT, rich INTEGER DEFAULT 0)""")
        counts = Counter()
        with (tmp/"input").open("w") as stream:
            for identity,source,owner,title,text,stamp in data:
                counts["received"]+=1
                text = normalize(text)
                if not substantial(text) or not title.strip():
                    counts["short_or_language"]+=1
                    continue
                added = db.execute("INSERT OR IGNORE INTO corpus VALUES (?,?,?,?,?,?,?,NULL,0)",
                                   (digest(text),identity,source,owner,title,text,stamp))
                if not added.rowcount:
                    counts["duplicate"]+=1
                    continue
                print(json.dumps(text),file=stream)
        db.commit()
        print(pool,dict(counts),flush=True)
        with (tmp/"input").open("rb") as inp, (tmp/"features").open("wb") as out:
            subprocess.run([BASE/"../../apps/web/node_modules/.bin/vite-node", "description_features.ts"],
                           cwd=BASE,stdin=inp,stdout=out,check=True)
        with (tmp/"features").open() as features:
            ids = db.execute("SELECT rowid FROM corpus ORDER BY rowid").fetchall()
            for (rowid,),line in zip(ids,features,strict=True):
                f = json.loads(line)
                rich = len(f["skills"])>=2 and bool(f["duties"])
                db.execute("UPDATE corpus SET features=?,rich=? WHERE rowid=?", (line.strip(),int(rich),rowid))
        db.commit()
        db.close()
        os.replace(tmp/"out.sqlite",output)
    (ROOT/(pool+".json")).write_text(json.dumps(dict(counts)))


if __name__=="__main__":
    if sys.argv[1:] not in (["historical"],["snapshot"]):
        sys.exit("Specify historical or snapshot")
    build(sys.argv[1])
