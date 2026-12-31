import os
from pathlib import Path
import numpy as np
import onnxruntime as ort
from safetensors.numpy import load_file
from tokenizers import Tokenizer

root = Path(os.getenv("FIT_WEIGHTS", "weights"))
tokenizer = Tokenizer.from_file(str(root / "tokenizer.json"))
tokenizer.enable_padding()
tokenizer.enable_truncation(max_length=256)
options = ort.SessionOptions()
options.intra_op_num_threads = 2
session = ort.InferenceSession(str(root / "model.onnx"), options, providers=["CPUExecutionProvider"])


def load_projection(version):
    if version not in {"pilot", "roles-v2", "roles-v3"}:
        raise ValueError("FIT_ADAPTER must be pilot, roles-v2 or roles-v3")
    return load_file(Path(__file__).with_name(version + ".safetensors"))["project.weight"]


projection = load_projection("pilot")


def normalize(x):
    return x / np.maximum(np.linalg.norm(x, axis=1, keepdims=True), 1e-8)


def encode(texts):
    rows = tokenizer.encode_batch(texts)
    ids = np.asarray([r.ids for r in rows], dtype=np.int64)
    mask = np.asarray([r.attention_mask for r in rows], dtype=np.int64)
    tokens = session.run(None, {"input_ids": ids, "attention_mask": mask, "token_type_ids": np.zeros_like(ids)})[0]
    return normalize((tokens * mask[:, :, None].astype(np.float32)).sum(1))


def adapt(x, weights=projection):
    return normalize(np.concatenate((x, x @ weights.T), axis=1))
