"""A small title-independent tag classifier alongside the semantic encoder."""
import json
from pathlib import Path
import numpy as np
from safetensors import safe_open


def matrix(tags, index):
    features = np.zeros((len(tags), len(index)), dtype=np.float32)
    for row, terms in enumerate(tags):
        for tag in terms:
            key = index.get(tag.strip().casefold())
            if key is not None:
                features[row, key] = 1
    return features


def softmax(logits):
    e = np.exp(logits - logits.max(axis=1, keepdims=True))
    return e / e.sum(axis=1, keepdims=True)


class SkillModel:
    def __init__(self, path=Path(__file__).with_name("skills-v4.safetensors")):
        with safe_open(path, framework="numpy") as f:
            self.index = json.loads(f.metadata()["index"])
            self.weights = f.get_tensor("weights")
            self.bias = f.get_tensor("bias")
            self.blend = float(f.metadata()["blend"])

    def affinity(self, tags, profile_roles):
        return affinity(matrix(tags, self.index), self.weights, self.bias, profile_roles)


def affinity(x, weights, bias, profile_roles):
    # Center on chance agreement. No evidence contributes no adjustment.
    probabilities = softmax(x @ weights + bias)
    queries = softmax(profile_roles * 6)
    return np.where(x.any(axis=1)[:, None], probabilities @ queries.T - 1 / weights.shape[1], 0)


def combine(semantic, evidence, blend):
    """Normalize the skill-only ranking score without changing candidate order."""
    return (semantic + blend * evidence) / (1 + blend)
