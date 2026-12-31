"""Stage an offline npm prerelease without editing the checkout or publishing."""

import argparse
import hashlib
import io
import json
import re
import shutil
import subprocess
import tarfile
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def pack(version: str, out: Path):
    if not re.fullmatch(r"\d+\.\d+\.\d+-beta\.\d+", version):
        raise ValueError("Expected a version like 0.1.17-beta.1")
    out.mkdir(exist_ok=True, parents=True)
    artifact = out / f"mocklith-{version}.tgz"
    if artifact.exists():
        raise FileExistsError(artifact)
    with tempfile.TemporaryDirectory(prefix="mocklith-pack-", dir=out) as directory:
        npm = shutil.which("npm")
        if not npm:
            raise RuntimeError("npm required")
        command = [
            npm,
            "pack",
            "--offline",
            "--ignore-scripts",
            "--json",
            "--cache",
            str(Path(directory) / "cache"),
        ]
        raw = subprocess.check_output([*command, "--dry-run"], cwd=ROOT)
        included = {f["path"] for f in json.loads(raw)[0]["files"]}
        # Stream the npm inclusion list directly to the archive. Avoid staging
        # a second web/API tree or changing the version in the working checkout.
        candidate = Path(directory) / artifact.name
        with tarfile.open(candidate, "w:gz", compresslevel=6) as bundle:
            for name in sorted(included):
                source = ROOT / name
                if (
                    not source.resolve().is_relative_to(ROOT)
                    or Path(name).is_absolute()
                    or source.is_symlink()
                    or not source.is_file()
                    or any(part.startswith(".") for part in Path(name).parts)
                    or source.suffix
                    in {".env", ".db", ".sqlite", ".jsonl", ".pem", ".key"}
                ):
                    raise ValueError(f"Unexpected package entry {name}")
                data = source.read_bytes()
                if name == "package.json":
                    manifest = json.loads(data)
                    manifest.update(version=version, private=True)
                    data = (json.dumps(manifest, indent=2) + chr(10)).encode()
                entry = tarfile.TarInfo("package/" + name)
                entry.mode = 0o755 if name == "scripts/mocklith.mjs" else 0o644
                entry.size = len(data)
                bundle.addfile(entry, io.BytesIO(data))
        with tarfile.open(candidate) as archive:
            names = {
                entry.name.removeprefix("package/")
                for entry in archive
                if entry.isfile()
            }
            required = {
                "scripts/mocklith.mjs",
                "apps/api/app/evaluation/incremental.py",
                "apps/web/src/components/interview/answer-recap.tsx",
                "apps/web/src/components/ui/assessment-wait.tsx",
                "apps/web/src/components/learn/question-card.tsx",
                "apps/api/app/interview/topic_index.json.gz",
                "apps/web/package-lock.json",
            }
            if names != included or not required <= names:
                raise ValueError("Incomplete prerelease")
            for name in required:
                if (
                    archive.extractfile("package/" + name).read()
                    != (ROOT / name).read_bytes()
                ):
                    raise ValueError(f"Incorrect file {name}")
        digest = hashlib.sha256(candidate.read_bytes()).hexdigest()
        candidate.rename(artifact)
        artifact.with_suffix(".sha256").write_text(f"{digest}  {artifact.name}\n")
        print(f"{artifact.name} · {len(names)} files · {artifact.stat().st_size} bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("version")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    pack(args.version, args.output.resolve())
