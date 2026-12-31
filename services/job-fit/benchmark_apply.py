"""Model selection by paired wins. No deployment or form submission."""
import json
from pathlib import Path
import sys
import time
import resource
import numpy as np
from application_models import Cross
from collect_descriptions import ROOT
from role_data import fingerprint


def paired(scores):
    assert len(scores)%2==0 and np.isfinite(scores).all()
    diff=scores[::2]-scores[1::2]
    return dict(wins=int((diff>0).sum()),ties=int((diff==0).sum()),jobs=len(diff))


def score(model,split):
    data=json.loads((ROOT/f"pairs-{split}.json").read_text())
    assert all(a["target"]==1 and b["target"]==0 and a["key"]==b["key"] for a,b in zip(data[::2],data[1::2]))
    if model=="v6":
        from runtime import adapt, encode, load_projection
        from skill_model import SkillModel,combine
        from role_data import batch
        head=SkillModel(Path("skills-v6.safetensors"))
        projection=load_projection("roles-v3")
        start=time.perf_counter()
        qs=list(dict.fromkeys(r["profile"] for r in data))
        profiles=encode(qs)
        tags=[r["skills"] for r in data[::2]]
        s=adapt(batch([", ".join(t) for t in tags]),projection) @ adapt(profiles,projection).T
        scores=combine(s,head.affinity(tags,profiles @ projection.T),head.blend)
        out=[scores[i//2,qs.index(r["profile"])] for i,r in enumerate(data)]
    else:
        ranker=Cross(model)
        start=time.perf_counter()
        out=[]
        for i in range(0,len(data),8):
            out.extend(ranker.run([(r["profile"],r["document"]) for r in data[i:i+8]]))
            if i%32==0:
                print(model,split,len(out),round(time.perf_counter()-start,2),flush=True)
    result=dict(model=model,split=split,seconds=round(time.perf_counter()-start,2),**paired(np.array(out)),
                peak_mib=round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/(1048576 if sys.platform=="darwin" else 1024),1),
                input_sha256=fingerprint(data))
    print(result,flush=True)
    np.save(ROOT/f"{model}-{split}.npy",np.asarray(out,dtype=np.float64))
    (ROOT/f"{model}-{split}.json").write_text(json.dumps(result))


if __name__=="__main__":
    for split in sys.argv[2:]:
        score(sys.argv[1],split)
