"""Private ranking only. The score is a relevance signal, never a probability of eligibility."""
from pathlib import Path
from functools import lru_cache
import os
import numpy as np
from safetensors.numpy import load_file

ROOT=Path(__file__).resolve().parent


@lru_cache(maxsize=1)
def get_model():
    from application_models import Cross
    if not (ROOT/"weights/v7-q4/last.onnx").is_file():
        raise FileNotFoundError("Missing application model")
    version = os.getenv("FIT_APPLICATION_HEAD", "original")
    if version not in ("original", "v7", "v8"):
        raise ValueError("Unknown application head")
    head = None if version == "original" else load_file(ROOT / f"application-{version}.safetensors")
    return Cross("q4", last=True), head


def predict(head,raw,h,shared):
    temperature,weight,bias=head["aux"]
    logits=h @ head["delta"] + raw*temperature + shared*weight + bias
    if not np.isfinite(logits).all():
        raise ValueError("Nonfinite model output")
    return 1/(1+np.exp(-np.clip(logits,-40,40)))


def relevance(profiles, documents, shared):
    model,head=get_model()
    if head is None:
        raw = np.array([model.qwen(p, d) for p, d in zip(profiles, documents, strict=True)])
        if not np.isfinite(raw).all():
            raise ValueError("Nonfinite model output")
        return (1 / (1 + np.exp(-np.clip(raw, -40, 40)))).tolist()
    output=[model.qwen(p,d,features=True) for p,d in zip(profiles,documents,strict=True)]
    raw,h=zip(*output)
    return predict(head,np.array(raw),np.stack(h),np.array(shared)).tolist()
