"""Optional CPU-only reranker for topics already supported by an interview duty."""

import gzip
import json
import math
import re
from collections import Counter
from functools import lru_cache
from pathlib import Path

ARTIFACT = Path(__file__).with_name("topic_weights.json.gz")
VERSION = 1
SCALE = 1000
STOP_WORDS = (
    "a an and are as at be before between by can do for from have in into is it of on or "
    "our that the their this to through use using when which while with will work you your"
)
STOP = frozenset(STOP_WORDS.split())


def terms(text: str) -> set[str]:
    """Keep technical acronyms. Add short word stems for inflectional variants."""
    tokens = set()
    for word in re.findall(r"[a-z][a-z0-9+#]*", text.lower()[:2048]):
        if len(word) < 2 or word in STOP:
            continue
        tokens.add(word)
        if len(word) >= 5:
            tokens.add("~" + word[:5])
    return tokens


def features(role: str, focus: str, others: tuple[str, ...]) -> dict[str, float]:
    """The focal duty dominates. Other duties supply context, never the target class."""
    weights = Counter({word: 1.0 for word in terms(focus)})
    for word in terms(role):
        weights["@" + word] = 0.35
    for other in others:
        for word in terms(other):
            weights[word] += 0.12 / len(others)
    length = math.sqrt(sum(w * w for w in weights.values())) or 1
    return {k: v / length for k, v in weights.items()}


def load_model(path: Path) -> dict[str, dict[str, int]]:
    with gzip.open(path, "rt", encoding="utf-8") as f:
        doc = json.load(f)
    if not isinstance(doc, dict) or doc.get("version") != VERSION or doc.get("scale") != SCALE:
        raise ValueError("Incompatible ranker")
    weights = doc.get("weights")
    if (
        not isinstance(weights, dict)
        or not weights
        or any(
            not isinstance(row, dict)
            or not row
            or any(type(w) is not int or abs(w) > 32767 for w in row.values())
            for row in weights.values()
        )
    ):
        raise ValueError("Invalid weights")
    return weights


@lru_cache(maxsize=1)
def deployed_model() -> dict[str, dict[str, int]]:
    import zlib

    try:
        return load_model(ARTIFACT)
    except (OSError, EOFError, ValueError, zlib.error):
        return {}


def score(row: dict[str, int], x: dict[str, float]) -> float:
    return sum(row.get(term, 0) * v for term, v in x.items()) / SCALE


def rank_topics(role: str, duties: list[str], index: int, labels: set[str]) -> dict[str, float]:
    if len(labels) < 2:
        return {}
    model = deployed_model()
    if not labels.issubset(model):
        return {}
    context = tuple(d for i, d in enumerate(duties) if i != index)[:8]
    x = features(role, duties[index], context)
    return {label: score(model[label], x) for label in labels}
