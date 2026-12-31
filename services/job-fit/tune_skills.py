"""Evaluate employer-balanced skill updates on the frozen V6 benchmark."""
import sys
from pathlib import Path

from evaluate_v6 import check
from train_v6 import train


if __name__ == "__main__":
    work, cache = map(Path, sys.argv[1:])
    output = Path("skills-v8.safetensors")
    train(work, output, Path("v8-skills-training.json"), balance_sources=True)
    output.chmod(0o644)
    # The regenerated 154-description subset failed its frozen V4 baseline check.
    # Keep that assertion intact in evaluate_v6 and exclude this subset from V8 claims.
    check(work, cache, output, Path("v8-skills-results.json"), "v8",
          sources=("historical", "new_holdout"))
