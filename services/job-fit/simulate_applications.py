"""Offline snapshot exercise. Strip all URLs and use isolated files. Never open a browser."""
from pathlib import Path
import json
import sqlite3
import subprocess
import os
import sys
from collect_descriptions import ROOT

BASE=Path(__file__).resolve().parent


def simulate(db):
    os.umask(0o077)
    rows=[]
    with sqlite3.connect(db.resolve().as_uri()+"?mode=ro",uri=True) as src:
        src.execute("ATTACH DATABASE ? AS snap",((ROOT/"snapshot.sqlite").as_uri()+"?mode=ro",))
        sql="""SELECT c.hash,c.description,c.features,l.posting FROM snap.corpus c
               JOIN listings l ON l.id=c.origin_id JOIN boards b ON l.board=b.id
               WHERE c.rich=1 AND json_extract(b.settings,'$[4]')=0
               AND b.system=c.source ORDER BY c.hash LIMIT 1000"""
        for key,body,features,posting in src.execute(sql):
            j=json.loads(posting)
            f=json.loads(features)
            record={k:j.get(k) for k in ("title","locations","workplaceType","annualSalaries","remoteEligibility")}
            rows.append(dict(**record,id=key,board="Snapshot",jobUrl="",applyUrl="",description=body,
                             minimumYears=f["years"],skills=f["skills"],requiredSkills=f["required"]))
    if len(rows)!=1000:
        raise ValueError(f"Found {len(rows)} records")
    (ROOT/"simulation.json").write_text(json.dumps(rows))
    cmd=[str(BASE/"../../apps/web/node_modules/.bin/vite-node"),"dry_screen.ts"]
    subprocess.run([*cmd,"prepare"],check=True)
    pairs=json.loads((ROOT/"simulation-pairs.json").read_text())
    print("Ranking",len(pairs),flush=True)
    from application_fit import relevance
    scores=[]
    for i in range(0,len(pairs),16):
        group=pairs[i:i+16]
        scores.extend(relevance(*[[r[k] for r in group] for k in ("profile","document","shared")]))
    (ROOT/"simulation-scores.json").write_text(json.dumps(scores))
    subprocess.run([*cmd,"report"],check=True)


if __name__=="__main__":
    simulate(Path(sys.argv[1]))
