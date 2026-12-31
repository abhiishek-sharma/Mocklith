"""Cache training and held-out activations locally, without the source postings."""
from application_models import Cross
from collect_descriptions import ROOT
import json
import time
import numpy as np
from role_data import fingerprint

m=Cross("q4",last=True)
start=time.perf_counter()
for part in ("select","train","test"):
    rows=json.loads((ROOT/f"pairs-{part}.json").read_text())
    src=rows
    dest=ROOT/f"hidden-{part}.npz"
    raw=[]
    hidden=[]
    if dest.exists():
        with np.load(dest) as cache:
            if str(cache["sha"])==fingerprint(rows):
                raw=list(cache["raw"])
                hidden=list(cache["hidden"])
    for r in src[len(raw):]:
        s,h=m.qwen(r["profile"],r["document"],features=True)
        assert h.shape==(1024,) and np.isfinite(h).all()
        raw.append(s)
        hidden.append(h)
        if len(raw)%16==0 or len(raw)==len(src):
            np.savez(dest,sha=fingerprint(rows),raw=raw,hidden=hidden)
            print(part,len(raw),round(time.perf_counter()-start,1),flush=True)
    if part=="select":
        delta=max(abs(np.load(ROOT/"q4-select.npy")-raw))
        print("Original logit delta",delta,flush=True)
        assert delta<.15
