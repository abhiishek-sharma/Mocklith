"""Fine-tune Qwen's yes-minus-no classifier on paired hard negatives. Backbone stays frozen."""
import json
import numpy as np
from pathlib import Path
from safetensors.numpy import save_file
from benchmark_apply import paired
from collect_descriptions import ROOT
from role_data import fingerprint

MODELS=("v6","bge","q4")
OUT=Path("application-v7.safetensors")


def read(part):
    rows=json.loads((ROOT/f"pairs-{part}.json").read_text())
    with np.load(ROOT/f"hidden-{part}.npz") as f:
        assert str(f["sha"])==fingerprint(rows) and len(f["raw"])==len(rows)
        raw=f["raw"]
        hidden=f["hidden"].astype(np.float64)
    assert all(pos["target"]==1 and neg["target"]==0 and pos["key"]==neg["key"] for pos,neg in zip(rows[::2],rows[1::2]))
    return rows,raw,hidden,np.array([r["shared"] for r in rows]),np.array([r["target"] for r in rows])


def fit(raw,h,shared,y):
    # Delta to the final token's yes-minus-no direction. Learn a separate shared-skill coefficient.
    # Normalize with training statistics only and fold the scaling into inference weights.
    x=np.column_stack((h,raw,shared))
    scale=x.std(0).clip(.001)
    scale[:-2]*=np.sqrt(h.shape[1])
    center=x.mean(0)
    z=(x-center)/scale
    diffs=z[::2]-z[1::2]
    w=np.zeros(z.shape[1])
    w[-2]=1
    b=0.
    for _ in range(400):
        err=1/(1+np.exp(-(z@w+b)))-y
        ranking=-1/(1+np.exp(diffs@w))
        w-=.15*(z.T@err/len(z)+diffs.T@ranking/len(diffs)+.025*w)
        w[-2:]=np.maximum(0,w[-2:])
        b-=.15*err.mean()
    w/=scale
    if not np.isfinite(w).all() or not np.any(w[:-2]):
        raise ValueError("Invalid update")
    return dict(delta=w[:-2].astype(np.float32),aux=np.array([w[-2],w[-1],b-center@w],np.float32))


def reports(part):
    rows=json.loads((ROOT/f"pairs-{part}.json").read_text())
    stats={}
    for name in MODELS:
        report=json.loads((ROOT/f"{name}-{part}.json").read_text())
        raw=np.load(ROOT/f"{name}-{part}.npy")
        assert report["input_sha256"]==fingerprint(rows) and len(raw)==len(rows)
        assert paired(raw)["wins"]==report["wins"]
        stats[name]=report
    return stats


def train():
    selection=reports("select")
    winner=max(selection,key=lambda k:(selection[k]["wins"],-selection[k]["seconds"]))
    if winner!="q4":
        raise ValueError("Qwen did not win selection")
    sets=[{r["owner"] for r in json.loads((ROOT/f"pairs-{split}.json").read_text())}
          for split in ("train","select","test")]
    assert sum(map(len,sets))==len(set.union(*sets))
    rows,raw,h,shared,y=read("train")
    params=fit(raw,h,shared,y)
    save_file(params,OUT,metadata=dict(training_sha256=fingerprint(rows),model="q4"))
    OUT.chmod(0o644)
    print(winner,len(rows),OUT.stat().st_size,flush=True)


def evaluate():
    from application_fit import predict
    from safetensors.numpy import load_file
    rows,raw,h,shared,y=read("test")
    delta=np.max(np.abs(raw-np.load(ROOT/"q4-test.npy")))
    assert delta<.15
    scores=predict(load_file(OUT),raw,h,shared)
    chosen=scores>=.9
    result=dict(selection=reports("select"),test=reports("test"),max_logit_change=float(delta),
                adapted=dict(model="q4",**paired(scores),flagged=int(chosen.sum()),matched=int(y[chosen].sum()),
                             missed=int(y[~chosen].sum()),training_pairs=len(read("train")[0])))
    print(result["adapted"])
    Path("application-comparison.json").write_text(json.dumps(result,indent=2)+"\n")


if __name__=="__main__":
    import sys
    if sys.argv[1:]==["evaluate"]:
        evaluate()
    else:
        train()
