"""Retrieve evidence-backed topics before applying the question bank's eligibility rules."""

import gzip
import json
import math
import re
import zlib
from collections import Counter, defaultdict
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from app.interview.topic_ranker import STOP, deployed_model, features, score

INDEX = Path(__file__).with_name("topic_index.json.gz")

# A profession provides corroboration, never a match by itself. Deliberately allow overlap.
FAMILIES = {
    "product": r"product|ux|marketing|growth|campaigns?|advertis\w*|usability|researcher",
    "sales": r"sales|account (?:manager|executive|director)|business development|customer success|"
    r"commercial|partnerships?|pre.?sales|bd[rm]|sdr",
    "software": r"software|developer|application engineer|full.stack|platform|programmer|"
    r"back.end|backend|front.end|frontend|devops|sre|machine learning|ai engineer",
    "systems": r"infrastructure|security|cyber\w*|operations engineer|site reliability|"
    r"devops|systems?|cloud|platform|sre|network",
    "quality": r"quality|qa|sdet|test\w*|verification|validation",
    "engineering": r"mechanical|electrical|project engineer|hardware|embedded|construction|"
    r"structural|design engineer|manufacturing|civil|engineering consultant|automation engineer",
    "operations": r"operations|finance|audit\w*|accounting|accounts|legal|risk|support|"
    r"service|compliance|process|procurement|insurance",
    "delivery": r"project|program\w*|delivery|implementation|scrum|pmo|business analyst",
    "data": r"analytics|analyst|data|machine learning|scientist|bi|statistic\w*|ml|ai",
    "people": r"people|team lead|manager|talent|recruit\w*|hiring|learning|training|"
    r"instructional|curriculum|educat\w*|technical lead|human resources|hr",
}
CONTEXTS = {k: re.compile(r"\b(?:" + v + r")\b", re.I) for k, v in FAMILIES.items()}
_EXCLUDE = (
    "across also any company ensure including new other our related strong team teams "
    "their within working responsible ability business various assigned multiple including "
    "end required through such activities knowledge collaborate closely"
)
_NOISE = STOP | frozenset(_EXCLUDE.split())


def words(text):
    return {t for t in re.findall(r"[a-z][a-z0-9+#]+", text.lower()[:2048]) if t not in _NOISE}


def stem(token):
    # Use the same normalization for stored evidence and queries, including plural nouns.
    if len(token) > 5 and token.endswith("ies"):
        token = token[:-3] + "y"
    elif len(token) > 4 and token.endswith("s") and not token.endswith(("ss", "is")):
        token = token[:-1]
    return token[:6]


@dataclass(frozen=True)
class Match:
    value: float
    family: bool
    hits: int
    semantic: float
    learned: float


@lru_cache(maxsize=1)
def index():
    try:
        with gzip.open(INDEX, "rt", encoding="utf-8") as source:
            data = json.load(source)
        if data["version"] != 1:
            return None
        names = list(data["topics"])
        families, examples, counts = {}, {}, Counter()
        for name, (family, phrases) in data["topics"].items():
            if family not in CONTEXTS or len(phrases) != 3:
                return None
            families[name] = family
            docs = [{stem(t) for t in words(s)} for s in [name, *phrases]]
            examples[name] = docs
            counts.update(set.union(*docs))
        idf = {t: math.log((len(names) + 1) / (n + 1)) + 0.3 for t, n in counts.items()}
        related = {
            word: [(names[i], weight / 100) for i, weight in links]
            for word, links in data["related"].items()
        }
        return families, examples, idf, related
    except (
        OSError,
        ValueError,
        TypeError,
        KeyError,
        IndexError,
        AttributeError,
        EOFError,
        zlib.error,
    ):
        return None


def retrieve(role: str, text: str) -> dict[str, Match]:
    """Take the union of word overlap, static semantic associations and learned preferences."""
    table = index()
    if not table:
        return {}
    families, examples, idf, related = table
    tokens = words(text)
    stems = {stem(t) for t in tokens}
    if len(stems) < 2:
        return {}
    domains = {k for k, regex in CONTEXTS.items() if regex.search(role)}
    semantic = defaultdict(dict)
    for token in tokens:
        for label, strength in related.get(token, ()):
            key = stem(token)
            semantic[label][key] = max(semantic[label].get(key, 0), strength)
    x = features(role, text, ())
    weights = deployed_model()
    result = {}
    for label, docs in examples.items():
        family = families[label] in domains
        common = stems & set.union(*docs)
        hits = len(common)
        total = sum(idf[t] for t in common)
        dense = sum(sorted(semantic[label].values(), reverse=True)[:4])
        # One appearance of "data", "manage" or a similar term is not expertise.
        if hits < 2 and not (hits and total >= 2.8 and dense >= 0.27):
            continue
        if not family and (hits < 2 or total < 5.2):
            continue
        learned = score(weights.get(label, {}), x)
        best = max(sum(idf[t] for t in doc & stems) for doc in docs)
        value = 0.35 * total + 0.55 * best + 3.0 * dense + 1.3 * learned + 1.7 * family
        if value >= 7.0 and (learned >= 0.7 or dense >= 0.52 or best >= 6):
            result[label] = Match(value, family, hits, dense, learned)
    return dict(sorted(result.items(), key=lambda item: -item[1].value)[:3])
