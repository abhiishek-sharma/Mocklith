"""Generate high-specificity multiword names from the official Software Skills CSV."""
import csv
import json
import re
import sys
from pathlib import Path

# Exclude ambiguous single words and long, generic descriptions. Common short
# technology names and aliases are handled separately by skill-extractor.ts.
rows = list(csv.DictReader(Path(sys.argv[1]).read_text(encoding="utf-8-sig").splitlines()))
if len(rows) != 31821:
    raise ValueError("Expected the complete O*NET 31.1 Software Skills file")
names = set()
for row in rows:
    term = row["Workplace Example"].strip()
    if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9 .+/#-]{4,39}", term) or " " not in term:
        continue
    if re.search(r"\b(?:software|programs?|tools?|systems?|websites?|applications?|platforms?|databases?)$", term, re.I):
        continue
    if not any(re.search(r"[A-Z0-9]", part) for part in term.split()[1:]):
        continue
    names.add(term)
print(len(names))
Path("../../apps/web/src/lib/onet-skills.json").write_text(json.dumps(sorted(names), indent=1)+"\n")
