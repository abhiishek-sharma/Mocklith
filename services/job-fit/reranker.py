"""Small local ONNX models. Load a single reranker in the web service."""
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer
from runtime import options, root, normalize


class Runner:
    def __init__(self, name):
        self.name = name
        folder = root / name
        self.tokenizer = Tokenizer.from_file(str(folder / "tokenizer.json"))
        self.tokenizer.enable_padding()
        self.tokenizer.enable_truncation(max_length=192)
        self.model = ort.InferenceSession(str(folder / "model.onnx"), options, providers=["CPUExecutionProvider"])

    def run(self, texts):
        result = []
        for i in range(0, len(texts), 16):
            rows = self.tokenizer.encode_batch(texts[i:i+16])
            mask = np.array([r.attention_mask for r in rows], dtype=np.int64)
            features = dict(input_ids=np.array([r.ids for r in rows], dtype=np.int64),
                            attention_mask=mask, token_type_ids=np.array([r.type_ids for r in rows], dtype=np.int64))
            output = self.model.run(None, features)[0]
            if self.name == "bge":
                output = normalize(output[:, 0])
            elif self.name == "e5":
                output = normalize((output * mask[:, :, None].astype(np.float32)).sum(1))
            else:
                output = output[:, 0]
            result.append(output)
        return np.concatenate(result)


class Ranker:
    def __init__(self, name):
        import json
        from pathlib import Path
        if name not in {"tiny", "mini"}:
            raise ValueError("FIT_RERANKER must be tiny, mini, or off")
        self.runner = Runner(name)
        self.weight = json.loads(Path(__file__).with_name(name+"-ranker.json").read_text())["cross_weight"]

    def adjustments(self, profile, jobs):
        return self.runner.run([(profile, job) for job in jobs]) * self.weight
