"""Compare a rewritten resume with the original and list what the original does not support.

Models add skills, promote people, shift dates and drop old jobs even when told not to. Every
check here is plain text comparison, so it works the same for any model. A finding is a prompt
for the candidate to look, not proof of a mistake.
"""

import re
import unicodedata
from typing import Literal, Protocol

from pydantic import BaseModel

Kind = Literal["figure", "date", "name", "heading", "claim", "missing"]


class Finding(BaseModel):
    kind: Kind
    text: str
    message: str


class Entry(Protocol):
    title: str
    subtitle: str
    dates: str
    bullets: list[str]


MONTHS = {
    name: number
    for number, names in enumerate(
        (
            "jan january",
            "feb february",
            "mar march",
            "apr april",
            "may",
            "jun june",
            "jul july",
            "aug august",
            "sep sept september",
            "oct october",
            "nov november",
            "dec december",
        ),
        start=1,
    )
    for name in names.split()
}
_MONTH = "|".join(sorted(MONTHS, key=len, reverse=True))
_YEAR = r"(?:19|20)\d{2}"
_DATE = re.compile(
    rf"\b(?:(?P<name>{_MONTH})\.?,?\s+(?P<y1>{_YEAR})|(?P<num>0?[1-9]|1[0-2])\s?[/.]\s?(?P<y2>{_YEAR})"
    rf"|(?P<y4>{_YEAR})-(?P<iso>0[1-9]|1[0-2])\b|(?P<y3>{_YEAR})(?!\s?[%\d]))",
    re.I,
)
_NOW = r"(?:present|current|now|today|till date|to date|ongoing)"
_RANGE = re.compile(
    rf"(?P<start>(?:(?:{_MONTH})\.?,?\s+|\d{{1,2}}\s?[/.]\s?)?{_YEAR})\s*(?:[-–—]|to|until)+\s*"
    rf"(?P<end>(?:(?:{_MONTH})\.?,?\s+|\d{{1,2}}\s?[/.]\s?)?{_YEAR}|{_NOW})",
    re.I,
)
_FIGURE = re.compile(r"\d+(?:,\d{2,3})*(?:\.\d+)?(?:\s?%)?")
_WORD = re.compile(r"[^\W_]+(?:[.+#/&'-]+[^\W_]+)*[+#]*")

# Different spellings of one thing. Keep this to pairs nobody would call a new skill.
_ALIASES = {
    "k8s": "kubernetes",
    "postgres": "postgresql",
    "js": "javascript",
    "ts": "typescript",
    "golang": "go",
    "gcp": "google cloud platform",
    "aws": "amazon web services",
    "ml": "machine learning",
    "ai": "artificial intelligence",
    "ms": "microsoft",
    "qa": "quality assurance",
    "ui": "user interface",
    "ux": "user experience",
    "api": "apis",
    "sr": "senior",
    "jr": "junior",
}
_COMMON = set(
    re.findall(
        r"\w+",
        "a an and any are as at be been both but by can did do for from had has have her his "
        "how i in into is it its more most my no not now of off on one or other our out over "
        "per she so some such than that the their them then these they this those through to "
        "under up us used using was we were what when where which while who will with within "
        "without you your also across after all before between each every including new role "
        "work worked working team teams about during via well year years month months week "
        "weeks day days",
    )
)
# Words a layout adds around facts.
_LAYOUT = set(
    re.findall(
        r"\w+",
        "summary profile experience skills education projects languages tools certifications "
        "present current other general technical professional work additional core key "
        "relevant selected certificate certification degree interests achievements awards "
        "contact remote and testing programming frameworks databases cloud monitoring methods "
        "soft hard clinical design operations infrastructure platforms platform automation "
        "analysis data web backend frontend volunteering references activities history career "
        "employment objective about",
    )
)
_STRONG = re.compile(
    r"\b(?:single[- ]handed(?:ly)?|sole(?:ly)?|founded|founder|co-founded|spearhead\w*|led|lead|"
    r"leads|leading|headed|heads|owned|owns?|directed|directs?|dictates?d?|took (?:sole )?charge|"
    r"in charge of|entire(?:ly)?|personally|run a team|ran a team|managed a team|"
    r"chief|commanded|from scratch|oversaw|oversee|oversees)\b",
    re.I,
)
_LEADING = re.compile(
    r"\b(?:led|lead\w*|head\w*|own\w*|manag\w*|direct\w*|found\w*|supervis\w*|charge|run|ran|"
    r"running|captain|principal|sole\w*|alone|myself|coordinat\w*|oversaw|overs\w+|architect\w*|"
    r"responsib\w*|single\w*|mentor\w*|in-charge|personally|chair\w*)\b",
    re.I,
)
_STRONGEST = re.compile(
    r"\b(?:single[- ]handed(?:ly)?|sole(?:ly)?|founded|founder|co-founded|spearhead\w*|dictates?d?|"
    r"entire(?:ly)?|from scratch)\b",
    re.I,
)
_EDUCATION = re.compile(
    r"^(?:education|academic|qualification|certificat|licen[cs]e|courses|training|registration|"
    r"projects?\b|degrees?)",
    re.I,
)
SECTION_HEADING = re.compile(
    r"^(?:(?:professional|work|career|clinical|technical|selected|key|core|relevant|personal|"
    r"academic|side|other|additional|teaching|industry)\s+)*"
    r"(?:experience|employment|history|skills?|tools?|summary|profile|objective|about(?: me)?|"
    r"education|qualifications?|certificat\w+|licen[cs]es?|projects?|awards?|achievements?|"
    r"publications?|talks?|languages?|interests|hobbies|activities|volunteering|references|"
    r"personal|registration|courses|training|work|contact|strengths|technologies|expertise|"
    r"competencies|details)"
    r"(?:\s*(?:and|&|,|/)\s*\w+(?:\s+\w+)?)*\s*:?$",
    re.I,
)


def plain(text: str) -> str:
    """Fold case, accents and typographic marks, so that only wording is compared."""
    text = text.translate(str.maketrans("’‘“”–—‑·•", "''\"\"---  "))
    text = unicodedata.normalize("NFKD", text)
    return "".join(c for c in text if not unicodedata.combining(c)).casefold()


def stem(word: str) -> str:
    word = _ALIASES.get(word, word)
    for ending in ("ing", "ies", "ed", "es", "s", "e"):
        if len(word) - len(ending) >= 4 and word.endswith(ending):
            return word[: -len(ending)]
    return word


def words(text: str) -> set[str]:
    """Content words, with compounds such as "sentence-transformers" also split up."""
    found = set()
    for token in _WORD.findall(plain(text)):
        for part in {token, *re.split(r"[./&'-]", token)}:
            if part and part not in _COMMON and not part.isdigit():
                found.update(stem(p) for p in _ALIASES.get(part, part).split())
    return found


def figures(text: str) -> list[str]:
    """Find numbers with their percent sign, written without thousands separators."""
    return [m.group().replace(",", "").replace(" ", "") for m in _FIGURE.finditer(text)]


def dates(text: str) -> set[tuple[int, int]]:
    """Return (year, month) pairs. Month 0 means that only the year is given."""
    found = set()
    for match in _DATE.finditer(plain(text)):
        year = next(match[name] for name in ("y1", "y2", "y3", "y4") if match[name])
        month = MONTHS.get(match["name"] or "", 0) or int(match["num"] or match["iso"] or 0)
        found.add((int(year), month))
    return found


def _without_dates(text: str) -> str:
    text = re.sub(rf"(?i)\b(?:{_MONTH})\.?,?\s+{_YEAR}\b", " ", text)
    return re.sub(
        rf"\b(?:0?[1-9]|1[0-2])\s?[/.]\s?{_YEAR}\b|\b{_YEAR}-(?:0[1-9]|1[0-2])\b", " ", text
    )


def _known_date(date: tuple[int, int], source: set[tuple[int, int]]) -> bool:
    year, month = date
    return any(y == year and (not month or not m or m == month) for y, m in source)


def source_lines(text: str) -> list[str]:
    """Undo the line wraps of a PDF. Bullets, headings and blank lines start a new line."""
    lines: list[str] = []
    fresh = True
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            fresh = True
            continue
        wrapped = (
            lines
            and not fresh
            and re.match(r"[a-z(€$£\d]", line)
            and len(lines[-1]) >= 50
            and not re.search(r"[.:;!?]$", lines[-1])
        )
        if wrapped:
            lines[-1] += " " + line
        else:
            lines.append(line)
        fresh = False
    return lines


class Original:
    """The resume, and evidence such as GitHub projects, that a rewrite may draw on."""

    def __init__(self, resume: str, extra: str = ""):
        self.lines = source_lines(resume)
        self.words = words(f"{resume} {extra}")
        self.figures = set(figures(f"{resume} {extra}"))
        self.extra_figures = set(figures(extra))
        self.dates = dates(f"{resume} {extra}")
        self.line_words = [words(line) for line in self.lines]
        self.squeezed = re.sub(r"[^a-z0-9]", "", plain(f"{resume} {extra}"))

    def support(self, text: str) -> list[int]:
        """Rank the source lines that a rewritten line could come from."""
        target = words(text)
        scored = [(len(target & line), -i) for i, line in enumerate(self.line_words)]
        return [-i for score, i in sorted(scored, reverse=True) if score]

    def knows(self, token: str) -> bool:
        parts = words(token)
        if not parts or parts <= self.words:
            return True
        # "Node JS" for "Node.js", or "e-mail" for "email".
        tight = re.sub(r"[^a-z0-9]", "", plain(token))
        return len(tight) > 3 and tight in self.squeezed


def _names(text: str, *, listed: bool = False) -> list[str]:
    """Return words written like names: capitals or symbols that are not just a sentence start."""
    found = []
    for sentence in re.split(r"(?<=[.!?;])\s+", text):
        for position, match in enumerate(_WORD.finditer(sentence)):
            token = match.group()
            start = position == 0 or sentence[: match.start()].rstrip()[-1:] in (":", "•", "-")
            shaped = bool(re.search(r"[A-Z].*[A-Z]|[a-z][A-Z]|\d[a-zA-Z]|[a-zA-Z]\d|[+#]", token))
            if shaped or (token[0].isupper() and not start) or (listed and not token.isdigit()):
                found.append(token)
    return found


def check_line(text: str, original: Original, *, near: str = "") -> list[Finding]:
    """Check one rewritten line. `near` is the original line, when the edit quotes it."""
    findings = []
    bare = _without_dates(text)
    for date in sorted(dates(text)):
        if not _known_date(date, original.dates):
            shown = f"{date[1]:02}/{date[0]}" if date[1] else str(date[0])
            findings.append(
                Finding(kind="date", text=shown, message=f"The date {shown} is not in your resume.")
            )
    target = words(text)
    for figure in dict.fromkeys(figures(bare)):
        if figure not in original.figures:
            findings.append(
                Finding(kind="figure", text=figure, message=f"{figure} is not in your resume.")
            )
        elif len(target) >= 4 and figure not in original.extra_figures and len(figure) > 1:
            homes = [i for i, line in enumerate(original.lines) if figure in figures(line)]
            shared = max((len(target & original.line_words[i]) for i in homes), default=0)
            best = max((len(target & line) for line in original.line_words), default=0)
            if shared < 2 and best > shared + 1:
                findings.append(
                    Finding(
                        kind="figure",
                        text=figure,
                        message=f"{figure} is in your resume, but about something else.",
                    )
                )
    unknown = [
        name
        for name in dict.fromkeys(_names(bare))
        if not original.knows(name) and plain(name) not in _LAYOUT
    ]
    for name in unknown:
        findings.append(Finding(kind="name", text=name, message=f"“{name}” is not in your resume."))
    if strong := _STRONG.search(text):
        ranked = original.support(near or text)
        backing = near or (original.lines[ranked[0]] if ranked else "")
        strongest = _STRONGEST.search(text)
        if not _LEADING.search(backing) or (
            strongest and stem(plain(strongest.group())) not in original.words
        ):
            findings.append(
                Finding(
                    kind="claim",
                    text=strong.group(),
                    message=f"“{strong.group()}” claims a bigger part than your resume does.",
                )
            )
    return findings


def _check_heading(entry: Entry, original: Original) -> list[Finding]:
    """A title, employer and dates must stand together in the original."""
    heading = f"{entry.title} {entry.subtitle}"
    if len(heading) > 200:
        return check_line(heading, original)
    findings = []
    wanted = {w for w in words(_without_dates(heading)) if not w[0].isdigit()}
    found_dates = dates(f"{heading} {entry.dates}")
    size = len(original.lines)
    best: tuple[int, int, set, set] | None = None
    for start in range(size):
        for span in (1, 2, 3, 4):
            if start + span > size:
                break
            window = set().union(*original.line_words[start : start + span])
            window_dates = dates(" ".join(original.lines[start : start + span]))
            missing = wanted - window
            wrong = {d for d in found_dates if not _known_date(d, window_dates)}
            score = (len(missing) + len(wrong), span)
            if best is None or score < best[:2]:
                best = (*score, missing, wrong)
    if best is None:
        return []
    _, _, missing, wrong = best
    layout = {stem(w) for w in _LAYOUT}
    unknown = [
        token
        for token in dict.fromkeys(_WORD.findall(_without_dates(heading)))
        if words(token) & (missing - layout)
    ]
    # A heading such as "Languages and tools" is the layout's own, not a job.
    if unknown and (found_dates or entry.subtitle or not entry.bullets):
        findings.append(
            Finding(
                kind="heading",
                text=" ".join(heading.split()),
                message=(
                    f"Your resume does not show “{' '.join(unknown)}” for "
                    f"“{' '.join(heading.split())}”."
                ),
            )
        )
    elif unknown:
        findings += [
            Finding(kind="name", text=name, message=f"“{name}” is not in your resume.")
            for name in unknown
            if not original.knows(name)
        ]
    if wrong:
        findings.append(
            Finding(
                kind="date",
                text=entry.dates or heading,
                message=f"Your resume gives other dates for “{' '.join(entry.title.split())}”.",
            )
        )
    return findings


def _missing(original: Original, draft_text: str, draft_dates: list[set]) -> list[Finding]:
    """Find jobs, degrees, certificates, projects and contact details that the rewrite lost."""
    findings = []
    kept = words(draft_text)
    squeezed = re.sub(r"[^a-z0-9]", "", plain(draft_text))
    section = ""
    for index, line in enumerate(original.lines):
        if len(line) <= 60 and SECTION_HEADING.match(line):
            section = line
            continue
        bullet = re.match(r"^[-•*▪●>]\s", line)
        span = _RANGE.search(plain(line))
        if span and not bullet:
            ends = dates(span["start"]) | dates(span["end"])
            present = any(
                len(found) >= len(ends) and all(_known_date(d, found) for d in ends)
                for found in draft_dates
            )
            if not present:
                around = " ".join(original.lines[max(0, index - 2) : index + 1])
                label = line if len(words(_RANGE.sub("", plain(line)))) > 1 else around
                findings.append(
                    Finding(
                        kind="missing",
                        text=label[:160],
                        message=f"The draft leaves out “{label[:160]}”.",
                    )
                )
            continue
        for contact in re.findall(r"[\w.+-]+@[\w-]+\.[\w.-]+", line):
            if re.sub(r"[^a-z0-9]", "", plain(contact)) not in squeezed:
                findings.append(
                    Finding(
                        kind="missing", text=contact, message=f"The draft leaves out {contact}."
                    )
                )
        facts = original.line_words[index]
        if not bullet and _EDUCATION.match(section) and len(facts) >= 2 and len(line) <= 160:
            share = len(facts & kept) / len(facts)
            if share < 0.5:
                findings.append(
                    Finding(
                        kind="missing",
                        text=line,
                        message=f"The draft leaves out “{line}”.",
                    )
                )
    return findings


def check_draft(draft, original: Original) -> list[Finding]:
    """List what a whole rewritten resume adds, changes or loses."""
    findings: list[Finding] = []
    texts = [draft.name, *draft.contact]
    found_dates = []
    for section in draft.sections:
        texts.append(section.title)
        skills = re.search(r"\b(?:skills?|tools?|technolog\w+|competenc\w+)\b", section.title, re.I)
        for entry in section.entries:
            findings += _check_heading(entry, original)
            # An entry can carry its dates in the first bullet.
            found_dates.append(dates(" ".join([entry.title, entry.subtitle, entry.dates])))
            for bullet in entry.bullets:
                findings += check_line(bullet, original)
                found_dates.append(dates(bullet))
            if skills:
                listed = ", ".join([entry.title, entry.subtitle, *entry.bullets])
                for item in re.split(r"[,;|•\n]|:\s", listed):
                    name = item.strip(" .")
                    if name and not original.knows(name) and plain(name) not in _LAYOUT:
                        unknown = words(name) - original.words - {stem(w) for w in _LAYOUT}
                        if unknown and len(name) <= 60:
                            findings.append(
                                Finding(
                                    kind="name",
                                    text=name,
                                    message=f"“{name}” is not in your resume.",
                                )
                            )
            texts += [entry.title, entry.subtitle, entry.dates, *entry.bullets]
    findings += _missing(original, "\n".join(texts), found_dates)
    unique: dict[tuple[str, str], Finding] = {}
    for finding in findings:
        unique.setdefault((finding.kind, plain(finding.text)), finding)
    return list(unique.values())


def find_excerpt(excerpt: str, resume: str) -> str:
    """Return the resume's own wording of a quoted line, or nothing if it is not there."""
    wanted = " ".join(excerpt.split()).strip("\"'“”‘’ ")
    source = " ".join(resume.split())
    if not wanted:
        return ""
    if wanted in source:
        return wanted
    # Same letters and digits, other quotes, dashes, bullets, case or spacing.
    positions = [i for i, c in enumerate(source) if c.isalnum()]
    letters = "".join(source[i].casefold()[:1] for i in positions)
    target = "".join(c.casefold()[:1] for c in wanted if c.isalnum())
    start = letters.find(target) if len(target) >= 12 else -1
    if start < 0:
        return ""
    return source[positions[start] : positions[start + len(target) - 1] + 1]
