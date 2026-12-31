"""Download pinned ONNX artifacts. Only TinyBERT is needed for the V5 scorer."""
from pathlib import Path
from hashlib import sha256, sha1
import argparse
import json
from urllib.request import urlopen


def fetch(key):
    spec = json.loads(Path("models-v5.json").read_text())[key]
    root = Path("weights") / key
    root.mkdir(parents=True, exist_ok=True)
    base = f"https://huggingface.co/{spec['repo']}/resolve/{spec['revision']}/"
    for path, name in [("tokenizer.json", "tokenizer.json"), (spec["model"], "model.onnx")]:
        target = root / name
        if key == "bge" and name == "model.onnx":
            target = root / "fp32.onnx"
        if target.exists():
            blob = target.read_bytes()
        else:
            with urlopen(base + path, timeout=150) as r:
                blob = r.read()
        if name == "tokenizer.json":
            valid = sha1(f"blob {len(blob)}\0".encode()+blob).hexdigest() == spec["tokenizer"]
        else:
            valid = sha256(blob).hexdigest() == spec["sha256"]
        if not valid:
            raise ValueError(path)
        if not target.exists():
            target.write_bytes(blob)
        print(key, target, len(blob), flush=True)
    if key == "bge":
        from onnxruntime.quantization import quantize_dynamic, QuantType
        quantize_dynamic(str(root / "fp32.onnx"), str(root / "model.onnx"), weight_type=QuantType.QInt8)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("key", choices=["tiny", "mini", "bge", "e5"])
    fetch(parser.parse_args().key)
