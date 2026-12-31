"""Create offline pilot forms, blinded packets and input for the existing grading audit."""

import argparse
import json
import secrets
from pathlib import Path
from random import SystemRandom

if __package__:
    from .pilot_grading import key, reviews
else:
    from pilot_grading import key, reviews

FIELDS = ("role", "skill", "question", "answer")


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def save(path, content):
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with path.open("x", encoding="utf-8") as f:
        path.chmod(0o600)
        f.write(content if isinstance(content, str) else json.dumps(content, indent=2))


def form(path, **data):
    html = Path(__file__).with_name("pilot_forms.html").read_text()
    escaped = json.dumps(data).replace("<", r"\u003c")
    save(path, html.replace("__PACKET__", escaped))


def create(root, n=5):
    if not 1 <= n <= 1000:
        raise ValueError("Choose 1 to 1000 participants")
    codes = {secrets.token_hex(16): f"participant-{i + 1:02d}" for i in range(n)}
    save(root / "private" / "enrolment.json", codes)
    for token, name in codes.items():
        form(root / (name + ".html"), kind="pilot", token=token)
    (root / "returns").mkdir(mode=0o700, exist_ok=True)


def text(item, field, maximum=800):
    value = item.get(field)
    if not isinstance(value, str) or not 1 <= len(value.strip()) <= maximum:
        raise ValueError("Invalid " + field)
    return value.strip()


def booleans(row, *keys):
    if any(type(row.get(k)) is not bool for k in keys):
        raise ValueError("Missing or invalid decision")


def example(row):
    if row.get("consent") is not True:
        raise ValueError("Consent required")
    return {k: text(row, k, limit) for k, limit in zip(FIELDS, (120, 120, 1100, 3300), strict=True)}


def collect(root):
    codes = read(root / "private" / "enrolment.json")
    received = {}
    examples = []
    for p in sorted((root / "returns").glob("*.json")):
        row = read(p)
        t = row["token"]
        if (
            row["kind"] != "pilot"
            or t not in codes
            or t in received
            or row.get("consent") is not True
        ):
            raise ValueError("Unrecognized, duplicate or unconsented return")
        booleans(row, "completed", "useful", "returned", "learned")
        for k in ("comment", "device", "wait"):
            text(row, k)
        if "example" in row:
            examples.append(dict(candidate_id=codes[t], consent=True, **example(row["example"])))
        received[t] = row
    n = len(received)
    counts = {
        k: sum(row[k] for row in received.values()) for k in ("completed", "returned", "learned")
    }
    useful = sum(row["completed"] and row["useful"] for row in received.values())
    return dict(
        enrolled=len(codes),
        responses=n,
        **counts,
        useful=useful,
        useful_pct=round(100 * useful / n, 2) if n else None,
        eligible_answers=len(examples),
        pilot_signal=(
            n >= 5
            and n == len(codes)
            and counts["completed"] == n
            and useful / n >= 0.80
            and counts["returned"] / n >= 0.60
        ),
        verification="Check real participant identity and consent separately.",
    ), examples


def packet(root, slot, items, demo=False):
    if not items:
        raise ValueError("No answers to review")
    ids = [(secrets.token_hex(10), i) for i in items]
    SystemRandom().shuffle(ids)
    mapping = dict(ids)
    token = secrets.token_hex(16)
    save(root / "private" / (slot + ".json"), dict(token=token, mapping=mapping, demo=demo))
    form(
        root / ("review-" + slot + ".html"),
        kind="review",
        token=token,
        slot=slot,
        demo=demo,
        items=[dict(id=k, **{field: items[i][field] for field in FIELDS}) for k, i in ids],
    )


def prepare(root, rows, demo=False):
    participants, questions, items = set(), set(), {}
    for row in rows:
        item = example(row)
        who = text(row, "candidate_id", 100).casefold()
        prompt = key(item["question"])
        if who in participants or prompt in questions:
            raise ValueError("One answer per person and question")
        participants.add(who)
        questions.add(prompt)
        items[str(len(items))] = dict(candidate_id=who, **item)
    if not items:
        raise ValueError("No consented answers")
    save(root / "private" / "answers.json", items)
    for slot in "AB":
        packet(root, slot, items, demo)


def validate(root, slot, path):
    record = read(root / "private" / (slot + ".json"))
    data = read(path)
    if (
        data["kind"] != "review"
        or data["token"] != record["token"]
        or data.get("independent") is not True
    ):
        raise ValueError("Wrong packet or missing attestation")
    mapping = record["mapping"]
    reviewer = text(data, "reviewer", 60).casefold()
    votes = {}
    for vote in data["votes"]:
        k = vote["id"]
        if k not in mapping or mapping[k] in votes:
            raise ValueError("Unexpected or duplicate answer")
        booleans(vote, "pass", "direct")
        text(vote, "reason", 500)
        votes[mapping[k]] = vote
    if len(votes) != len(mapping):
        raise ValueError("Incomplete review")
    return reviewer, votes


def reconcile(root, paths):
    items = read(root / "private" / "answers.json")
    a, av = validate(root, "A", paths[0])
    b, bv = validate(root, "B", paths[1])
    if a == b:
        raise ValueError("Independent reviewer codes required")
    disputes = {
        i: item
        for i, item in items.items()
        if any(av[i][k] != bv[i][k] for k in ["pass", "direct"])
    }
    demo = read(root / "private" / "A.json")["demo"]
    if disputes:
        path = root / "private" / "C.json"
        if not path.exists():
            packet(root, "C", disputes, demo)
            save(root / "private" / "first-round.json", [a, b, av, bv])
        if read(root / "private" / "first-round.json") != [a, b, av, bv]:
            raise ValueError("First round changed after adjudication started")
        if len(paths) == 2:
            return dict(adjudication_required=len(disputes))
        c, cv = validate(root, "C", paths[2])
        if c in (a, b) or set(cv) != set(disputes):
            raise ValueError("Independent tie-breaker required")
    elif len(paths) != 2 or (root / "private" / "C.json").exists():
        raise ValueError("Unexpected adjudication or changed first round")
    results = []
    for i, item in items.items():
        row = dict(item, reviewer_a=a, reviewer_b=b, pass_a=av[i]["pass"], pass_b=bv[i]["pass"])
        row["direct"] = av[i]["direct"] if av[i]["direct"] == bv[i]["direct"] else cv[i]["direct"]
        if row["pass_a"] != row["pass_b"]:
            row["adjudicated_pass"] = cv[i]["pass"]
        results.append(row)
    if not demo:
        out = root / "private" / "reviews.jsonl"
        save(out, "".join(json.dumps(r) + "\n" for r in results))
        list(reviews(out))
    return dict(
        demo=demo,
        reviewed=len(items),
        disputed=len(disputes),
        direct=sum(r["direct"] for r in results),
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["init", "count", "prepare", "merge", "demo"])
    parser.add_argument("folder", type=Path)
    parser.add_argument("files", nargs="*", type=Path)
    parser.add_argument("--size", type=int, default=5)
    args = parser.parse_args()
    root = args.folder
    if args.action == "init":
        create(root, args.size)
    elif args.action == "count":
        print(json.dumps(collect(root)[0], indent=2))
    elif args.action == "prepare":
        if args.files:
            rows = [json.loads(line) for p in args.files for line in p.read_text().splitlines()]
        else:
            rows = collect(root)[1]
        prepare(root, rows)
    elif args.action == "demo":
        rows = []
        for i, p in enumerate(args.files):
            user = read(p)
            if user.get("synthetic") is not True:
                raise ValueError("Synthetic examples only")
            pair = user["pairs"][0]
            rows.append(
                dict(
                    consent=True,
                    candidate_id=f"synthetic-{i}",
                    role=user["role"],
                    **{k: pair[k] for k in ("question", "answer", "skill")},
                )
            )
        prepare(root, rows, True)
    else:
        if len(args.files) not in (2, 3):
            parser.error("Specify A B and optionally C")
        print(json.dumps(reconcile(root, args.files)))


if __name__ == "__main__":
    main()
