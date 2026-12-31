"""Distinguish what an applicant does from employer copy, collaborators and tools."""

import re
from dataclasses import dataclass

from app.analysis.schemas import JDAnalysis
from app.core.config import get_settings

_UNRELATED = re.compile(
    r"^(?:not (?:a|an|just) |what (?:we|you|success)|how (?:we|to apply)|about |why |"
    r"who (?:we|you)|"
    r"our |we |you['’](?:ve|re)|you (?:have|can|are|bring|must)|this (?:role|position)|"
    r"must have|ability to |prior |previous |proven |experienced? (?:in|with)|"
    r"strong (?:communication|analytical|knowledge|understanding)|other (?:duties|relevant)|"
    r"(?:annual |regular )?(?:salary|benefits|attendance|punctuality)|"
    r"(?:job|role|position) (?:type|title|description|summary)|location:|contract type:|"
    r"responsibilities|requirements|qualifications|preferred|bonus|ignore |system:|"
    r"(?:initial|first|second|third|final|technical|panel|onsite|virtual) interviews?\b|"
    r"(?:the |our )?(?:recruitment|interview|application|hiring) (?:process|steps|timeline)|"
    r"(?:join (?:our|a|the) team|travel,? as required|salary range|compensation|"
    r"bachelor|master['’]?s degree|proficien(?:t|cy) (?:in|with)|familiarity with|"
    r"ability to|comfortable with|hands.on (?:experience|and)|detail.oriented|"
    r"self.motivated|fluent in|calm (?:and|under)|a (?:strong|proven) (?:understanding|"
    r"track record))|"
    r"you(?:['’]ll| will) (?:thrive|be successful|enjoy|receive|benefit)|"
    r"(?:at least |minimum )?\d+\+? (?:years|yrs))"
    r"|(?:(?:grow|scal|advanc)\w* your career|informal environment|duties as assigned|"
    r"company vision|safe and efficient manner|equal opportunity|"
    r"attention to detail|not (?:required|necessary)|nice.to.have)",
    re.I,
)
# Retain the deliverable after a collaborator clause. A person working with a
# database team to build a React dashboard owns the dashboard, not the database.
_COLLEAGUES = re.compile(
    r"\b(?:collaborat\w*|partner(?:ing)?|liais\w*|work(?:ing)? (?:closely )?with|"
    r"coordinat\w* with|alongside|assist(?:ing)?|support(?:ing)?)\s+"
    r"[^.;]{0,110}?\b(?:engineers?|developers?|designers?|teams?|analysts?|"
    r"specialists?|colleagues|managers?|departments?|stakeholders?)\b",
    re.I,
)
_PEERS = re.compile(
    r"\b(?:front.end|frontend|backend|sales|marketing|data science|product|"
    r"security|QA|DevOps|AI|analytics)\s+(?:engineers|developers|specialists|"
    r"teams?|designers|staff|colleagues|partners|managers)\b",
    re.I,
)
_COMMERCIAL = re.compile(
    r"\b(?:sales|account (?:executive|manager)|business development|commercial|marketing|"
    r"customer success|recruit\w*|talent acquisition|partnerships?|product manager|"
    r"project manager|customer support|copywriter|human resources|finance manager)\b",
    re.I,
)
_BUILDER = re.compile(
    r"\b(?:developer|programmer|software|full.stack|backend|frontend|engineer|"
    r"data scientist|architect|programming|coding)\b",
    re.I,
)
_IMPLEMENT = re.compile(
    r"\b(?:build|develop|implement|program|code|deploy|design|train|tune|debug|"
    r"optimi[sz]e|architect|integrate|automate|write|maintain|operate|test|evaluate)"
    r"(?:s|ing)?\b",
    re.I,
)
_SELL = re.compile(
    r"\b(?:sell(?:ing)?|pitch|prospect(?:ing)?|promot\w*|demonstrat\w*|"
    r"market(?:ing)?|position(?:ing)?|evangeli[sz]\w*|sales|demos?|recruit\w*)\b",
    re.I,
)
_AI = {"Retrieval and search", "Language models", "Agents and tool use", "AI evaluation"}
_EXPLAINS = re.compile(
    r"\b(?:teach(?:ing)?|instruct(?:ing)?|educate|train (?:\w+ ){0,3}"
    r"(?:people|engineers|developers|clients|users|students|staff)|"
    r"course(?:s|ware)?|tutorials?|curricul\w*|instructional (?:materials?|content)|"
    r"training (?:programs?|courses?|materials?|content|videos?)|lessons?|"
    r"(?:write|create|maintain|publish|update) (?:\w+ ){0,3}(?:documentation|guides?|manuals?)|"
    r"hire|recruit\w*|source candidates|"
    r"(?:demonstrat\w*|show\w*|advis\w*|coach\w*) (?:\w+ ){0,5}how|"
    r"demonstrat\w* .{0,80}\b(?:buyers?|customers?|prospects?))\b",
    re.I,
)
_INSTRUCTIONAL = re.compile(
    r"\b(?:curriculum|courseware|instructional|technical writer|content (?:developer|writer)|"
    r"learning designer|training (?:specialist|manager)|recruit\w*|talent acquisition)\b",
    re.I,
)
_SOFTWARE = _AI | {
    "Production systems",
    "Frontend engineering",
    "Testing and quality",
    "Data engineering",
}


# Negated ownership and qualifications are not positive evidence. Preserve subsequent
# assignments (including those joined by "but"), and leave "not only" intact.
_EXCLUDED = re.compile(
    r"\b(?:(?:you (?:will |do |are )?|we (?:do |will )?)?(?:not (?!only\b|just\b)|never )"
    r"(?:be |expected to |required to |responsible for )*"
    r"(?:own|manage|implement|develop|write|build|deploy|maintain|support|operate|run|"
    r"design|sell|handle|administer|train|test|create|perform|lead|work)\w*|"
    r"no (?:ownership of|responsibility for|involvement in|need to)|"
    r"(?:outside|out of) (?:your )?scope|(?:you |we )?(?:do not|don['’]t|won['’]t) "
    r"(?:need to|have to|own|manage|support|run|handle|use))"
    r"[^.,;!?]*?(?=\s+(?:but|instead)\b|[.,;!?]|$)",
    re.I,
)
_QUALIFICATION = re.compile(
    r"^(?:you (?:will |should |must |ideally )*(?:have|bring|possess|hold) "
    r"(?:.{0,48}\b(?:experience|degree|skills|knowledge|years|certification)\b)|"
    r"(?:experience|proficiency|familiarity|expertise|background|knowledge) (?:in|of|with)|"
    r"(?:a |the )?(?:successful|ideal) candidate (?:has|brings|will have)|"
    r"(?:preferably |ideally )?(?:at least )?\d+(?:\s*[-–]\s*\d+)?\+? (?:years|yrs)\b)",
    re.I,
)


def positive_text(text: str) -> str:
    clean = _EXCLUDED.sub("", text).strip(" .,;!?-")
    return re.sub(r"^(?:but |instead )+", "", clean, flags=re.I)


def owned_text(duty: str) -> str:
    if get_settings().mocklith_topic_search:
        duty = positive_text(duty)
    return _PEERS.sub("colleagues", _COLLEAGUES.sub("collaborate", duty))


def clean_duties(jd: JDAnalysis) -> list[str]:
    lines = jd.responsibilities
    if not lines and jd.source == "jd":
        lines = re.split(r"(?<=[.!?])\s+|[\n•]", jd.raw_summary)
    result = {}
    for line in lines:
        clean = " ".join(line.split()).strip("-* •")
        if get_settings().mocklith_topic_search:
            if _QUALIFICATION.search(clean) or re.match(
                r"^(?:your (?:first |main |key )?(?:priorities|tasks|responsibilities|duties)|"
                r"as (?:a|an|the) [^:]{1,90},?\s+you(?:'ll| will)|"
                r"(?:the )?(?:role|position) (?:includes|involves))\s*[:.!]?$"
                r"|^(?:today,? )?(?:users|customers|merchants|clients) use our\b",
                clean,
                re.I,
            ):
                continue
            if _EXCLUDED.search(clean):
                clean = positive_text(clean)
        if len(clean.split()) < 3 or _UNRELATED.search(clean):
            continue
        if (
            len(clean) < 70
            and clean.istitle()
            and not clean.endswith(".")
            and not _IMPLEMENT.match(clean)
        ):
            continue
        if re.search(r"\binterviews?\b.{0,45}\b(?:minutes?|mins?)\b", clean, re.I):
            continue
        if clean.casefold().rstrip(".") == jd.job_title.casefold():
            continue
        # Collapse punctuation and case variants of the same duty.
        result.setdefault(" ".join(re.findall(r"\w+", clean.casefold())), clean[:320])
    return list(result.values())[:16]


@dataclass(frozen=True)
class Evidence:
    role: str
    duties: list[str]
    required: list[str]
    skills: list[str]
    resume: bool

    @classmethod
    def from_jd(cls, jd: JDAnalysis):
        required = [s.text for s in jd.required_skills if s.source == "explicit"]
        optional = {s.text.casefold() for s in jd.preferred_skills}
        skills = list(
            dict.fromkeys(
                s
                for s in [*jd.technical_competencies, *jd.tools_and_technologies]
                if s.casefold() not in optional or s in required
            )
        )
        return cls(jd.job_title, clean_duties(jd), required, skills, jd.source == "resume")

    def builds_software(self, text: str) -> bool:
        """Selling or using a product alone does not imply implementing it."""
        if get_settings().mocklith_topic_search and _EXPLAINS.search(text):
            return False
        if re.search(
            r"\b(?:curriculum|courseware|instructional|technical writer|content developer|"
            r"learning designer|training specialist|property developer)\b",
            self.role,
            re.I,
        ) and not re.search(
            r"\b(?:implement|deploy|debug|code|develop|build)\b.{0,40}"
            r"\b(?:software|services?|apis?|applications?|microservices?)\b",
            text,
            re.I,
        ):
            return False
        if _SELL.search(text) and not _IMPLEMENT.search(text):
            return False
        if _COMMERCIAL.search(self.role) or (get_settings().mocklith_topic_search and self.sells):
            return bool(
                re.search(
                    r"\b(?:build|develop|implement|deploy|code|debug|train|maintain|design|"
                    r"automate)\b"
                    r".{0,50}\b(?:agents?|models?|software|apis?|code|applications?|systems?|"
                    r"services?|tests?|pipelines?|rag|websites?|interfaces?)\b",
                    text,
                    re.I,
                )
            )
        return True

    def builds_ai(self, text: str) -> bool:
        if re.search(
            r"\b(?:access|infrastructure|data|api|tools?) (?:for|to) (?:ai |llm )?agents",
            text,
            re.I,
        ):
            return False
        if re.search(
            r"\b(?:use|using|leverage|adopt|access for|expose\w* .{1,35} to)\b", text, re.I
        ):
            return bool(_IMPLEMENT.search(text))
        return True

    def supports(self, name: str, pattern: re.Pattern) -> tuple[list[str], bool]:
        """Return supporting tasks and whether title/qualification evidence suffices."""
        direct = []
        commercial = bool(_COMMERCIAL.search(self.role)) or (
            get_settings().mocklith_topic_search and self.sells
        )
        # System design can describe a battery, building or circuit. Likewise,
        # using an AI assistant in a design tool does not establish model ownership.
        physical_role = get_settings().mocklith_topic_search and re.search(
            r"\b(?:mechanical|electrical|civil|structural|pcb|bim|hvac|electronics|"
            r"industrial design|construction|manufacturing)\b",
            self.role,
            re.I,
        )
        if physical_role and name in _AI | {"Production systems"}:
            implements = (
                r"(?:agents?|retrieval|rag|embeddings?|llms?|models?|prompts?|vector search)"
                if name in _AI
                else (
                    r"(?:backend|back.end|software|apis?|microservices?|"
                    r"web services?|distributed systems?)"
                )
            )
            owned = re.compile(
                r"\b(?:build|develop|implement|deploy|train|evaluate|design|maintain|debug)"
                r"\w*\b[^.;]{0,55}\b" + implements + r"\b",
                re.I,
            )
            direct = [
                d
                for d in self.duties
                if pattern.search(owned_text(d)) and owned.search(owned_text(d))
            ]
            return direct, bool(
                pattern.search(self.role)
                and re.search(r"\b(?:software|backend|ai|ml)\b", self.role, re.I)
            )
        for duty in self.duties:
            text = owned_text(duty)
            if not pattern.search(text):
                continue
            if (
                name == "Analytics"
                and re.search(
                    r"\b(?:support|feed|supply|for|upstream of) (?:the )?(?:power bi|tableau|bi|"
                    r"analytics|reporting|business intelligence)\b",
                    text,
                    re.I,
                )
                and not re.search(
                    r"\b(?:creat|develop|build|design|maintain)\w* .{0,30}"
                    r"(?:reports?|dashboards?)\b",
                    text,
                    re.I,
                )
            ):
                continue
            if name == "Commercial decisions" and re.search(
                r"\b(?:liaise|partner|support|collaborate|work)\b.{0,50}\b(?:sales|"
                r"business development)\b",
                text,
                re.I,
            ):
                continue
            if (
                name == "Language models"
                and re.search(
                    r"\bprompt (?:support|response|delivery|resolution|attention|payment|"
                    r"service|action|communication)\b",
                    text,
                    re.I,
                )
                and not re.search(r"\b(?:llms?|ai|prompts?|prompting)\b", self.role, re.I)
            ):
                continue
            if (
                get_settings().mocklith_topic_search
                and name in {"Data and SQL", "Analytics"}
                and _EXPLAINS.search(text)
            ):
                continue
            if name in _SOFTWARE and not self.builds_software(text):
                continue
            if name in _AI and not self.builds_ai(text):
                continue
            direct.append(duty)
        title = bool(pattern.search(self.role))
        required = any(pattern.search(s) for s in self.required)
        supplied = any(pattern.search(s) for s in self.skills)
        # Isolated technology mentions cannot open a new speciality. SQL is
        # often specified in a language list with alternatives rather than a duty.
        if name == "Commercial decisions" and not (self.sells or direct):
            return [], False
        if (
            get_settings().mocklith_topic_search
            and (name in _SOFTWARE or name in {"Data and SQL", "Analytics"})
            and _INSTRUCTIONAL.search(self.role)
        ):
            return direct, False
        if name in _SOFTWARE and commercial:
            return direct, False
        standalone = self.resume or not self.duties
        if name == "Data and SQL":
            standalone |= bool(
                re.search(
                    r"\b(?:analyst|data|software|developer|backend|engineer)\b", self.role, re.I
                )
            )
        return direct, title or required or (standalone and supplied)

    @property
    def sells(self):
        if get_settings().mocklith_topic_search and re.search(
            r"\b(?:account (?:director|lead|executive)s?|key account manager|sales|"
            r"business development|bdr|sdr|revenue development|channel manager)\b",
            self.role,
            re.I,
        ):
            return True
        return bool(
            re.search(
                r"\b(?:sales|account executive|business development|commercial|"
                r"account management)\b",
                self.role,
                re.I,
            )
            or any(
                re.search(
                    r"\b(?:prospecting|sales quota|sales cycle|closing deals|"
                    r"new business development)\b",
                    d,
                    re.I,
                )
                for d in self.duties
            )
        )

    @property
    def programs(self):
        if _COMMERCIAL.search(self.role) or (get_settings().mocklith_topic_search and self.sells):
            return any(
                re.search(r"\b(?:code|program|implement)\b", d, re.I) and not _SELL.search(d)
                for d in self.duties
            )
        return bool(
            _BUILDER.search(self.role)
            or re.search(
                r"\b(?:python|typescript|javascript)\b",
                " ".join(self.duties + self.required + self.skills),
                re.I,
            )
        )
