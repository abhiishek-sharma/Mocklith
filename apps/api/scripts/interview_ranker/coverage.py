"""Can the real planner offer the target at all? One held-out single duty per topic."""

import json
from collections import Counter

from app.core.config import get_settings
from app.interview.outline import _work_items
from app.interview.role_evidence import Evidence
from app.interview.situations import choices
from scripts.interview_ranker.dataset import DATA, catalog


def coverage():
    roles, topics = catalog()
    counts = Counter()
    missing = []
    changed = []
    for target, (group, descriptions) in topics.items():
        role = roles[group][-1]
        duty = descriptions[-1]
        evidence = Evidence(role, [duty], [], [], False)
        candidates = {label for label, _, _ in choices(duty, evidence)}
        counts["duties"] += 1
        counts["eligible"] += target in candidates
        counts["multiple_candidates"] += len(candidates) > 1
        if target not in candidates:
            missing.append(target)
        # Use the live selection path for both rankings. Run in a dedicated CLI process.
        selected = []
        settings = get_settings()
        initial = settings.mocklith_topic_ranker
        try:
            for enabled in (False, True):
                settings.mocklith_topic_ranker = enabled
                item = _work_items([duty], 1, "mixed", evidence)[0]
                selected.append(item[0].split(" · ")[0])
        finally:
            settings.mocklith_topic_ranker = initial
        before, after = selected
        counts["first_default"] += before == target
        counts["first_trained"] += after == target
        if before != after:
            changed.append({"target": target, "before": before, "after": after})
    return {"counts": counts, "changes": changed, "target_not_offered": missing}


if __name__ == "__main__":
    report = coverage()
    DATA.mkdir(exist_ok=True)
    (DATA / "coverage.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report["counts"], indent=2))
