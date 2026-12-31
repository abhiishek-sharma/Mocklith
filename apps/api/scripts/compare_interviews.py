"""Paired planner evaluation. Freeze each version's real prompts before scoring."""

import argparse
import json
import os
import random
import re
import shutil
import sqlite3
import time
from collections import Counter
from pathlib import Path

import httpx

from scripts import review_interviews as audit


def shingles(description):
    words = re.findall(r"[a-z]+", description.casefold())
    return {tuple(words[i : i + 5]) for i in range(len(words) - 4)}


def fresh(db, cohort=1):
    """Keep the original cohort reproducible. Exclude its jobs from the next one."""
    previous = audit.select(db)
    if cohort in (2, 3, 4):
        previous.extend(fresh(db))
        if cohort >= 3:
            previous.extend(fresh(db, 2))
        if cohort == 4:
            previous.extend(fresh(db, 3))
    elif cohort != 1:
        raise ValueError("Unknown cohort")
    seen = [shingles(r["description"]) for r in previous]
    titles = {r["title"].casefold() for r in previous}
    prior = {r["employer"] for r in previous}
    pool = {g: [] for g in audit.FAMILIES}
    with sqlite3.connect(db.resolve().as_uri() + "?mode=ro", uri=True) as conn:
        for key, employer, title, desc in conn.execute("""
            select hash, employer, title, description from corpus
            where length(description) between 850 and 4000 order by hash
        """):
            if (
                not employer.strip()
                or re.sub("[^a-z0-9]", "", employer.lower()) in audit.PREVIOUS
                or title.casefold() in titles
                or len(re.findall(r"\b(and|with|in|for|the|of|to)\b", desc, re.I)) < 10
            ):
                continue
            for group, pattern in audit.FAMILIES.items():
                if re.search(pattern, title, re.I):
                    pool[group].append(
                        dict(key=key, employer=employer, title=title, description=desc, group=group)
                    )
                    break
    counts = Counter()
    rows = []
    for _ in range(4):
        for group in sorted(pool, key=lambda g: len(pool[g])):
            for row in sorted(
                pool[group], key=lambda r: (counts[r["employer"]], r["employer"] in prior)
            ):
                if row["title"].casefold() in titles or counts[row["employer"]] >= 2:
                    continue
                grams = shingles(row["description"])
                if any(len(grams & old) >= 0.6 * min(len(grams), len(old)) for old in seen):
                    continue
                counts[row["employer"]] += 1
                seen.append(grams)
                titles.add(row["title"].casefold())
                rows.append(row)
                break
            else:
                raise ValueError(f"Too few independent postings for {group}")
    return rows


def freeze(folder, cohort=1):
    rows = fresh(audit.DB, cohort)
    folder.mkdir(parents=True, exist_ok=True)
    batch = [dict(row, questions=questions) for row, questions in audit.generate(rows)]
    with (folder / "batch.json").open("x") as f:
        json.dump(batch, f)
    print(len(rows), "postings", len({r["employer"] for r in rows}), "employers")


def score(folder, reuse=None, cohort=1):
    cache = {}
    if reuse is not None:
        cache = {r["key"]: r for r in checked(reuse, fresh(audit.DB, cohort))}
    batch = json.loads((folder / "batch.json").read_text())
    with httpx.Client(base_url="http://127.0.0.1:11434", timeout=120, trust_env=False) as client:
        model = next(
            m["digest"]
            for m in client.get("/api/tags").json()["models"]
            if m["name"] == audit.MODEL
        )
        for i, row in enumerate(batch):
            path = folder / (row["key"] + ".json")
            if path.exists():
                continue
            old = cache.get(row["key"])
            if old and old["model"] == model and all(old[k] == v for k, v in row.items()):
                with path.open("x") as f:
                    json.dump(old, f)
                print(i + 1, "unchanged", flush=True)
                continue
            if shutil.disk_usage(folder).free < 2 * 1024**3:
                raise RuntimeError("Pause and resume after memory recovery")
            start = time.monotonic()
            grades = audit.judge(client, row, row["questions"])
            result = dict(
                row,
                model=model,
                grades=grades[:15],
                controls=grades[15:],
                cache_id=audit.cache_id(row, row["questions"], model),
            )
            with path.open("x") as f:
                json.dump(result, f)
            print(i + 1, "reviewed", round(time.monotonic() - start, 1), "s", flush=True)


def checked(folder, rows):
    """Audit frozen artifacts against the posting, protocol, and question text."""
    batch = json.loads((folder / "batch.json").read_text())
    keys = {row["key"] for row in rows}
    paths = {p.stem for p in folder.glob("*.json")} - {"batch"}
    if not rows or len(keys) != len(rows) or paths != keys or len(batch) != len(rows):
        raise ValueError("Require all paired results exactly once")
    docs = []
    for row, planned in zip(rows, batch, strict=True):
        if any(planned[k] != v for k, v in row.items()):
            raise ValueError("Changed posting or cohort")
        doc = json.loads((folder / (row["key"] + ".json")).read_text())
        if any(doc[k] != v for k, v in planned.items()):
            raise ValueError("Scored response does not match frozen questions")
        questions = doc["questions"]
        if len(questions) != 15 or not all(isinstance(q, str) and q.strip() for q in questions):
            raise ValueError("Invalid question count or text")
        if not doc["model"] or audit.cache_id(row, questions, doc["model"]) != doc["cache_id"]:
            raise ValueError("Reviewer or protocol changed")
        if (
            not isinstance(doc["grades"], list)
            or not isinstance(doc["controls"], list)
            or len(doc["grades"]) != len(questions)
            or len(doc["controls"]) != len(audit.CONTROL)
            or not set(doc["grades"] + doc["controls"]) <= {"D", "G", "X"}
        ):
            raise ValueError("Invalid review labels")
        docs.append(doc)
    return docs


def summary(folder, blind=False, recheck=False, cohort=1):
    rows = fresh(audit.DB, cohort)
    before = checked(folder / "before", rows)
    after = checked(folder / "after", rows)
    current = checked(folder / "recheck", rows) if recheck else after
    if len({d["model"] for d in before + after + current}) != 1:
        raise ValueError("Both runs require the identical model")
    for (_, questions), doc in zip(audit.generate(rows), current, strict=True):
        if doc["questions"] != questions:
            raise ValueError("Revised planner changed after freeze")
    if blind:
        # Equivalent prompts should be judged once. Sort before shuffling so
        # their order and IDs reveal neither the version nor the original rank.
        combined = [
            dict(row, questions=sorted(set(a["questions"] + b["questions"] + c["questions"])))
            for row, a, b, c in zip(rows, before, after, current, strict=True)
        ]
        audit.export_blind(combined, folder / "blind")
    report = compare(before, after)
    if recheck:
        # Once any failures were inspected, treat further results only as a
        # regression check. Always publish the original paired comparison.
        report["post_review_recheck"] = {
            "plans_changed": sum(
                a["questions"] != b["questions"] for a, b in zip(after, current, strict=True)
            ),
            "results": compare(before, current)["after"],
        }
    return report


def repeated_labels(before, after):
    """Measure reviewer instability on identical work, without changing any scores.

    Compare only within a job and ignore whitespace changes in displayed quotes.
    Ambiguous repeats within an interview are excluded from this diagnostic.
    """
    transitions = Counter()
    for a, b in zip(before, after, strict=True):
        if a["key"] != b["key"]:
            raise ValueError("Mismatched posting order")
        old, new = [[" ".join(q.split()) for q in d["questions"]] for d in (a, b)]
        shared = Counter(old) & Counter(new)
        shared = {q for q in shared if old.count(q) == new.count(q) == 1}
        for q in shared:
            transitions[a["grades"][old.index(q)] + b["grades"][new.index(q)]] += 1
    return {
        "count": sum(transitions.values()),
        "different": sum(n for (a, b), n in transitions.items() if a != b),
        "transitions": dict(sorted(transitions.items())),
    }


def compare(before, after):
    """Resample the same employer clusters for both versions of each posting."""
    totals = Counter()
    sizes = Counter()
    delta = []
    for a, b in zip(before, after, strict=True):
        change = b["grades"].count("D") - a["grades"].count("D")
        delta.append(change)
        totals[a["employer"]] += change
        sizes[a["employer"]] += len(a["grades"])
    rng = random.Random(8171)
    clusters = sorted(sizes)
    changes = []
    for _ in range(5000):
        drawn = rng.choices(clusters, k=len(clusters))
        changes.append(sum(totals[e] for e in drawn) / sum(sizes[e] for e in drawn))
    changes.sort()

    def metrics(docs):
        return dict(
            audit.summarize(docs),
            all_direct_plans=sum(all(g == "D" for g in d["grades"]) for d in docs),
            plans_with_off_topic=sum("X" in d["grades"] for d in docs),
            duplicate_questions=sum(len(d["questions"]) - len(set(d["questions"])) for d in docs),
            controls_marked_direct=sum(d["controls"].count("D") for d in docs),
            controls_correct=sum(
                actual == expected
                for d in docs
                for actual, (expected, _) in zip(d["controls"], audit.CONTROL, strict=True)
            ),
        )

    return {
        "before": metrics(before),
        "after": metrics(after),
        "paired": dict(
            repeated_questions=repeated_labels(before, after),
            direct_rate_delta=sum(delta) / sum(sizes.values()),
            employer_bootstrap_95=[changes[125], changes[4874]],
            improved=sum(d > 0 for d in delta),
            tied=delta.count(0),
            regressed=sum(d < 0 for d in delta),
        ),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["freeze", "score", "summary"])
    parser.add_argument("folder", type=Path)
    parser.add_argument("--blind", action="store_true", help="Export shuffled human review packets")
    parser.add_argument("--reuse", type=Path, help="Reuse identical reviewed plans from this run")
    parser.add_argument("--recheck", action="store_true", help="Also check a post-review version")
    parser.add_argument("--cohort", choices=(1, 2, 3, 4), type=int, default=1)
    args = parser.parse_args()
    os.umask(0o077)
    if args.action == "freeze":
        freeze(args.folder, args.cohort)
    elif args.action == "score":
        score(args.folder, args.reuse, args.cohort)
    else:
        print(json.dumps(summary(args.folder, args.blind, args.recheck, args.cohort), indent=2))
