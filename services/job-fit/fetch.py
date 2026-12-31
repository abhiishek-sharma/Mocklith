from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen

root = Path("weights")
root.mkdir(exist_ok=True)
url = "https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/1110a243fdf4706b3f48f1d95db1a4f5529b4d41/"
for name, path, expected in [
    ("model.onnx", "onnx/model_qint8_arm64.onnx", "4278337fd0ff3c68bfb6291042cad8ab363e1d9fbc43dcb499fe91c871902474"),
    ("tokenizer.json", "tokenizer.json", "be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037"),
]:
    with urlopen(url + path, timeout=90) as response:
        blob = response.read()
    if sha256(blob).hexdigest() != expected:
        raise ValueError(path)
    (root / name).write_bytes(blob)
