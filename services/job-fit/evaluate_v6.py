"""Paired comparison on unchanged skills-only inputs. No training or selection here."""
from pathlib import Path
import hashlib
import json
import sys
import numpy as np
from safetensors import safe_open

from evaluate_skills import report, rows, app_profiles, unseen
from role_data import batch, fingerprint
from runtime import adapt, encode, load_projection
from skill_model import SkillModel, combine
from train_v6 import partition, BASE, OUT


def check(work, cache, candidate=OUT, destination=Path("v6-results.json"), label="v6",
          sources=("historical","skills","new_holdout")):
    train, held = partition()
    with safe_open(candidate,framework="numpy") as f:
        assert f.metadata()["supplement"] == fingerprint(train)
        assert f.metadata()["parent_sha256"] == hashlib.sha256(BASE.read_bytes()).hexdigest()
    models={"v4":SkillModel(BASE),label:SkillModel(candidate)}
    proj = load_projection("roles-v3")
    fixtures = json.loads(Path("../../apps/web/src/lib/fit-profiles.json").read_text())
    panels = {"alternate":unseen,"original":[r[0] for r in rows],"generic":app_profiles,
              "app":[r["query"] for r in fixtures]}
    queries = {panel:encode(p) for panel,p in panels.items()}
    masked = np.load(work/"masked.npz")
    saved = np.load(cache)
    prior = json.loads(Path("skills-v5-results.json").read_text())
    assert prior["test_hash"] == str(masked["test_id"]) == json.loads(str(saved["metadata"]))["test"]["sha256"]
    assert prior["description_hash"]==str(masked["desc_id"])
    np.testing.assert_array_equal(masked["test_labels"],saved["test_labels"])
    features = json.loads((work/"features.json").read_text())["postings"]
    output = dict(test_hash=prior["test_hash"],held_hash=fingerprint(held),
                  held_employers=len({r[0] for r in held}),model_sha256=hashlib.sha256(candidate.read_bytes()).hexdigest())
    for source in sources:
        if source=="historical":
            tags=[s.split(", ") for s in masked["test"]]
            y=masked["test_labels"]
            embeddings=saved["skills_only"]
        else:
            if source=="skills":
                tags=[f["skills"] for f in features]
                y=masked["desc_labels"]
            else:
                tags=[r[3] for r in held]
                y=np.array([r[2] for r in held])
            embeddings=batch([", ".join(t) or "unspecified" for t in tags])
        present=np.array([bool(t) for t in tags])
        result = output[source]={}
        for panel,p in queries.items():
            semantic=adapt(embeddings,proj) @ adapt(p,proj).T
            stats=result[panel]={}
            hits={}
            for version,model in models.items():
                scores=combine(semantic,model.affinity(tags,p @ proj.T),model.blend)
                assert np.isfinite(scores).all()
                hits[version]=(np.argsort(-scores,axis=1)[:,0]==y)&present
                stats[version]=report(scores,y,present)
            if source in prior:
                assert stats["v4"]==prior[source][panel]["v4"], (source, panel, stats["v4"], prior[source][panel]["v4"])
            stats.update(gained=int((hits[label]&~hits["v4"]).sum()),lost=int((hits["v4"]&~hits[label]).sum()))
            print(source,panel,stats["v4"]["correct"],stats[label]["correct"],stats["gained"],stats["lost"],flush=True)
    destination.write_text(json.dumps(output,indent=2)+"\n")


if __name__=="__main__":
    check(Path(sys.argv[1]),Path(sys.argv[2]))
