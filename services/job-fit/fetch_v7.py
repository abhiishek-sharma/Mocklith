"""Fetch only pinned, checksum-verified data. No remote Python code."""
from pathlib import Path
import hashlib
import json
import sys
from urllib.request import urlopen
from shutil import copyfileobj


def verify(path, sha):
    with path.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != sha:
            raise ValueError(f"Invalid digest for {path}")


def fetch(key):
    spec=json.loads(Path("models-v7.json").read_text())[key]
    root=Path("weights")/("v7-"+key)
    root.mkdir(exist_ok=True,parents=True)
    for name,sha in spec["files"].items():
        path=root/Path(name).name
        if not path.exists():
            tmp=path.with_suffix(".part")
            url=f"https://huggingface.co/{spec['repo']}/resolve/{spec['revision']}/{name}"
            with urlopen(url,timeout=150) as r, tmp.open("wb") as out:
                copyfileobj(r,out,2**20)
            verify(tmp,sha)
            tmp.replace(path)
        verify(path,sha)
        print(key,path,path.stat().st_size,flush=True)


if __name__=="__main__":
    for key in sys.argv[1:]:
        fetch(key)
