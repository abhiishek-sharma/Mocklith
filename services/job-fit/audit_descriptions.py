"""Aggregate only. Keep public detail and historical pools in separate databases."""
from collections import Counter
import json
from pathlib import Path
import sqlite3
import sys
from collect_descriptions import ROOT
from role_data import split, employer, clean, patterns, expanded, fingerprint
from evaluate_index import rules


def audit(pool, reserved, prior):
    seen = set()
    summary = json.loads((ROOT/(pool+".json")).read_text())
    by_source = Counter()
    by_role = Counter()
    rich_role = Counter()
    stats = Counter()
    owners = set()
    review = []
    with sqlite3.connect((ROOT/(pool+".sqlite")).as_uri()+"?mode=ro",uri=True) as db:
        assert db.execute("PRAGMA quick_check").fetchone()[0]=="ok"
        for key,source,owner,title,body,raw,rich in db.execute(
                "SELECT hash,source,employer,title,description,features,rich FROM corpus"):
            seen.add(key)
            features=json.loads(raw)
            assert rich==int(bool(features["duties"]) and len(features["skills"])>=2)
            assert all(line in body for line in features["duties"])
            by_source[source]+=1
            owners.add(employer(owner))
            stats["multi_skill"]+=int(len(features["skills"])>=2)
            stats["duties"]+=int(bool(features["duties"]))
            stats["rich"]+=rich
            stats["years"]+=int(features["years"] is not None)
            stats["mandatory_skills"]+=int(bool(features["required"]))
            stats["same_text_as_snapshot"]+=int(key in prior)
            excluded = employer(owner) in {"", "unknown", "undisclosed", "confidential", "anonymous", "none", "n a"} or employer(owner) in reserved or key in prior
            if not excluded:
                stats["outside_reserved_rich"]+=rich
                if rich:
                    review.append(key)
            label = clean(title)
            match = [name for name,a,b in zip(rules,patterns,expanded) if a.search(label) or b.search(label)]
            if len(match)==1:
                by_role[match[0]]+=1
                rich_role[match[0]]+=rich
                if not excluded:
                    stats["outside_reserved_rich_single_role"]+=rich
    (ROOT/(pool+"-review-ids.txt")).write_text("".join(key+"\n" for key in sorted(review)))
    assert summary["received"]==len(seen)+summary.get("duplicate",0)+summary.get("short_or_language",0)
    return dict(**summary, distinct=len(seen), employers=len(owners-{""}), by_source=dict(by_source),
                **stats,single_role=dict(by_role),rich_single_role=dict(rich_role)),seen


def main(db):
    import os
    os.umask(0o077)
    groups=split(db)
    frozen=json.loads(Path("roles-results.json").read_text())
    for part in ("train","valid","test"):
        assert fingerprint(groups[part])==frozen[part]["sha256"]
    reserved={employer(row[1]) for group in groups.values() for row in group}
    current, prior=audit("snapshot",reserved,set())
    historical,_=audit("historical",reserved,prior)
    result=dict(snapshot=current,historical=historical)
    Path("description-coverage.json").write_text(json.dumps(result,indent=2)+"\n")
    for name, row in result.items():
        print(name,row["distinct"],row["rich"])


if __name__=="__main__":
    main(Path(sys.argv[1]))
