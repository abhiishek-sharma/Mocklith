"""Warm-start the V4 skill head. Select checkpoints only on the old validation set."""
from collections import Counter
from pathlib import Path
import hashlib
import json
import sys
import numpy as np
from safetensors.numpy import save_file

from collect_descriptions import ROOT
from evaluate_index import rules
from role_data import fingerprint
from runtime import adapt, encode, load_projection
from skill_model import SkillModel, matrix, affinity, softmax
from train_roles import development, anchors
from train_skills import tags

BASE = Path("skills-v4.safetensors")
OUT = Path("skills-v6.safetensors")


def partition():
    corpus = json.loads((ROOT/"v6-tags.json").read_text())
    train,held = [],[]
    for row in corpus:
        (held if int(row[0][:8],16)%5==0 else train).append(row)
    if not train or not held or {r[0] for r in held} & {r[0] for r in train}:
        raise ValueError("Invalid employer partition")
    return train,held


def validation(semantic, query, x, w, b, y, blend):
    adj = np.stack([affinity(x,w,b,q) for q in query])
    hits = (semantic + blend*adj).argmax(-1)==y
    macro = np.mean([hits[:,y==k].mean() for k in np.unique(y)])
    return float(.7*macro + .3*hits.mean())


def train(work, out=OUT, log=Path("v6-training.json"), *, balance_sources=False):
    new,_ = partition()
    base = SkillModel(BASE)
    frozen = json.loads(Path("roles-results.json").read_text())
    with np.load(work/"masked.npz") as d:
        if any(str(d[p+"_id"])!=frozen[p]["sha256"] for p in ("train","valid")):
            raise ValueError("Wrong role cache")
        old = [s.split(", ") for s in d["train"]]
        labels = d["train_labels"]
        vx_tags = [s.split(", ") for s in d["valid"]]
        vy = d["valid_labels"]
        vectors = d["valid_encoded"]
    # New vocabulary is learned only from training employers.
    index = base.index.copy()
    for term in sorted({s.casefold() for r in new for s in r[3]}):
        index.setdefault(term,len(index))
    w0 = np.zeros((len(index),len(rules)),np.float32)
    w0[:len(base.weights)] = base.weights
    b0 = base.bias
    extra = [(i,[tag]) for i,name in enumerate(rules) for tag in tags[name].split(", ")]
    x = matrix(old+[r[3] for r in new]+[r[1] for r in extra],index)
    y = np.concatenate((labels,[r[2] for r in new],[r[0] for r in extra]))
    truth = np.eye(len(rules),dtype=np.float32)[y]
    # The synthetic single-skill anchors and replay examples protect rare categories.
    replay = len(old)
    end = replay+len(new)
    supported = matrix([r[4] for r in new],index)
    vx = matrix(vx_tags,index)
    proj = load_projection("roles-v3")
    profiles = np.stack([encode(p) for p in [development,anchors]])
    query = profiles @ proj.T
    semantic = np.stack([adapt(vectors,proj) @ adapt(p,proj).T for p in profiles])
    initial = validation(semantic,query,vx,w0,b0,vy,base.blend)
    best = None
    for exponent in (.5,.85,1.):
        for importance in (.5,1.):
            # Class-balanced replay and an adjustable contribution from new labels.
            sw = np.ones(len(x),np.float32)
            sw[replay:end] = importance
            if balance_sources:
                # Bound the effect of overrepresented employers and roles in the supplement.
                counts = Counter(r[0] for r in new)
                sw[replay:end] /= np.sqrt([counts[r[0]] for r in new])
                prior_mass = np.bincount(y[:replay], minlength=len(rules))
                extra_mass = np.bincount(y[replay:end], weights=sw[replay:end], minlength=len(rules))
                sw[replay:end] *= np.minimum(1., prior_mass / (4 * extra_mass.clip(1)))[y[replay:end]]
            mass = np.bincount(y[:end],weights=sw[:end])
            sw[:end] *= (mass.sum()/(len(rules)*mass[y[:end]]))**exponent
            sw[end:] = 5.
            sw /= sw.sum()
            w,b = w0.copy(),b0.copy()
            rng = np.random.default_rng(126)
            batch = x.copy()
            for epoch in range(1,161):
                # Drop optional tags on long lists to simulate sparse archived inputs.
                if epoch%4==1:
                    keep = rng.random(supported.shape)<(.55+.35*supported)
                    batch[replay:end] = x[replay:end]*keep
                    empty = ~batch[replay:end].any(1)
                    batch[replay:end][empty] = x[replay:end][empty]
                err = (softmax(batch @ w + b)-truth)*sw[:,None]
                w -= 2*(batch.T @ err + .001*(w-w0))
                b -= 2*(err.sum(0) + .001*(b-b0))
                if epoch in (20,60,100,160):
                    for blend in (1.,1.5,2.,3.):
                        score = validation(semantic,query,vx,w,b,vy,blend)
                        if best is None or score>best[0]:
                            best = score,w.copy(),b.copy(),dict(epoch=epoch,blend=blend,exponent=exponent,
                                                              importance=importance)
    score,w,b,config = best
    if not np.isfinite(w).all() or not np.isfinite(b).all() or np.array_equal(w[:len(base.weights)],base.weights):
        raise ValueError("Training failed")
    info = dict(parent_sha256=hashlib.sha256(BASE.read_bytes()).hexdigest(), supplement=fingerprint(new),
                train=frozen["train"]["sha256"],valid=frozen["valid"]["sha256"],
                **{k:str(v) for k,v in config.items()})
    save_file(dict(weights=w,bias=b),out,metadata=dict(index=json.dumps(index),**info))
    report=dict(replay=replay,added=len(new),employers=len({r[0] for r in new}),anchors=len(extra),
                added_by_role=dict(Counter(list(rules)[r[2]] for r in new)),validation_n=len(vy),
                v4_validation=initial,selected=config,features=len(index),
                bytes=out.stat().st_size,supplement=info["supplement"],base=info["parent_sha256"])
    report["v8_validation" if balance_sources else "v6_validation"] = score
    log.write_text(json.dumps(report,indent=2)+"\n")
    print(report)


if __name__=="__main__":
    train(Path(sys.argv[1]))
