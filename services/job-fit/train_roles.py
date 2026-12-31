"""Train a balanced, regularized projection on frozen ARM int8 features."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np
from safetensors.numpy import save_file
from runtime import encode, normalize, root
from evaluate_index import rules

# Development profiles. The benchmark profiles do not enter training or selection.
development = [
    "Frontend engineer building apps with Angular HTML CSS",
    "Backend developer building Java Spring REST APIs",
    "Machine learning specialist training AI models with Python",
    "Data analyst working on reporting, Power BI, Excel",
    "DevOps specialist provisioning infrastructure with Docker and Azure",
    "Product designer UI UX prototyping",
    "Sales executive developing a pipeline of enterprise accounts",
    "Information security engineer specializing in network security",
    "QA engineer performing software tests and quality assurance",
    "Recruitment consultant screening applicants for openings",
]


# Short profiles help separate similar generic engineering titles on the skill evidence.
anchors = [
    "Software developer, web components, React and Vue.js, Tailwind",
    "Software developer, Python, Java, MongoDB, REST, Django",
    "AI developer, PyTorch, fine tuning, Hugging Face",
    "Data analytics, spreadsheets, SQL, dashboard reporting",
    "Platform engineer, Ansible, Kubernetes, containers",
    "UX designer, wireframes, Sketch",
    "Business development, B2B SaaS, HubSpot",
    "Security analyst, SIEM, Splunk",
    "Software developer, Selenium, Cypress, test cases, JUnit",
    "HR, recruiting, sourcing, interviews",
]


def fit(features, labels, regularization, background, extra=None):
    # Weighted ridge classifier. Center targets so unrelated dimensions don't
    # acquire a universal positive offset. Append its logits to the base vector.
    x = features.astype(np.float64)
    k = len(rules)
    counts = np.bincount(labels, minlength=k)
    if np.any(counts == 0):
        raise ValueError("All role families must occur in the training data.")
    weight = len(x) / (k * counts[labels])
    y = np.eye(k)[labels] - 1 / k
    # Unrelated roles map to a zero residual, leaving their base representation intact.
    x = np.vstack([x, background, encode(anchors)])
    y = np.vstack([y, np.zeros((len(background), k)), np.eye(k) - 1 / k])
    weight = np.concatenate([weight, np.full(len(background), len(features) / len(background)), np.full(k, 20.)])
    if extra is not None:
        vectors, targets, strength = extra
        x = np.vstack([x, vectors])
        y = np.vstack([y, np.eye(k)[targets] - 1 / k])
        weight = np.concatenate([weight, strength])
    xt = x.T * weight
    matrix = np.linalg.solve(xt @ x + regularization * np.eye(x.shape[1]), xt @ y)
    return np.ascontiguousarray(matrix.T, dtype=np.float32)


def validate(x, y, profiles, projection, negatives):
    def transform(v):
        return normalize(np.concatenate([v, v @ projection.T], axis=1))
    scores = transform(x) @ transform(profiles).T
    correct = scores.argmax(1) == y
    recall = np.mean([correct[y == i].mean() for i in range(len(rules))])
    # Retrieval quality per profile, independent of the frequency of its role.
    average_precision = []
    for i in range(len(rules)):
        hits = y[np.argsort(-scores[:, i])] == i
        precisions = hits.cumsum() / np.arange(1, len(y) + 1)
        average_precision.append(precisions[hits].mean())
    bad = ((transform(negatives) @ transform(profiles).T) >= .45).any(axis=1).mean()
    return float(recall), float(np.mean(average_precision)), float(bad)


def train(cache, background, output, version="v2"):
    with np.load(cache) as data:
        meta = json.loads(str(data["metadata"]))
        if hashlib.sha256((root / "model.onnx").read_bytes()).hexdigest() != meta["model_sha256"]:
            raise ValueError("Model mismatch")
        x, y = data["train"], data["train_labels"]
        valid, labels = data["valid"], data["valid_labels"]
    with np.load(background) as negative_data:
        other, calibrate = negative_data["background"], negative_data["calibrate"]
    profiles = encode(development)
    best = None
    extra = None
    if version == "v3":
        from practice_examples import supplements, engineering_titles, stacks
        from role_data import batch
        examples = [(i, t) for i, name in enumerate(rules) for t in supplements[name]]
        additional = [(i, title + "\n" + stack + "\n") for i, role in enumerate(rules)
                      for title in engineering_titles.get(role, []) for stack in stacks]
        weights = np.array([12.] * len(examples) + [4.] * len(additional))
        examples.extend(additional)
        extra = (batch([text for _, text in examples]), [i for i, _ in examples], weights)
    for penalty in [1, 5, 20, 80]:
        weights = fit(x, y, penalty, other, extra)
        for scale in [.25, .5, .75, 1., 1.25, 1.5, 2.]:
            candidate = weights * scale
            recall, ap, bad = validate(valid, labels, profiles, candidate, calibrate)
            objective = recall + ap - 2 * bad
            if best is None or objective > best[0]:
                best = (objective, candidate, dict(penalty=penalty, scale=scale, macro_recall=recall,
                                                  map=ap, outside_hit_rate=bad, n_background=len(other),
                                                  n_calibration=len(calibrate)))
    _, projection, selection = best
    if extra is not None:
        selection.update(n_additional=len(extra[1]), weight_levels=np.unique(extra[2]).tolist())
    provenance = dict(train=meta["train"]["sha256"], valid=meta["valid"]["sha256"],
                      encoder=meta["model_sha256"], selection=json.dumps(selection))
    save_file({"project.weight": projection}, output, metadata=provenance)
    output.chmod(0o644)
    print("Selected on validation only", selection)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("cache", type=Path)
    parser.add_argument("background", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--version", choices=["v2", "v3"], default="v2")
    args = parser.parse_args()
    train(args.cache, args.background, args.output, args.version)
