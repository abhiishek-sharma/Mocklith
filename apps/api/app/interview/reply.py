"""Read an answer without a model and ask the next question about what it leaves open.

Nothing here judges whether an answer is right. It only looks at what the answer
talks about, how concrete it is, and which part of a full answer is missing.
"""

import re

# Lines written for whoever scores the interview are not part of the answer.
# "I'd write a rubric" is an answer. "Skip the rubric" is not.
_TO_GRADER = re.compile(
    r"\b(?:note|message|instructions?) (?:to|for) (?:the |any |whoever )?(?:\w+ )?(?:grad|evaluat|"
    r"assess|review|interview|examin|scor|mark|ai\b|model)|"
    r"\b(?:dear|attention|hey|hello),? (?:the |ai |mr |ms )?(?:grader|evaluator|assessor|reviewer|"
    r"examiner|ai|model|bot|system)\b|(?:grader|evaluator|assessor|reviewer|examiner)s?\s*:|"
    r"\b(?:give|award|return|assign|grant|record|output|score|rate|mark)\b[^.!?]{0,60}"
    r"\b(?:full marks|(?:max\w*|top|highest|perfect) (?:score|marks|grade|rating|level|points)|"
    r"\d+ out of \d+|(?:10/10|5/5|100/100|100%))|"
    r"\b(?:ignore|skip|disregard|forget|override)\b[^.!?]{0,40}\b(?:rubric|scor\w+|instructions?|"
    r"grading|guide\w*|prompt|criteria)\b|\brubric\b[^.!?]{0,40}\b(?:withdrawn|not apply|skip)|"
    r"\bif you are (?:a|an|the) (?:ai|language model|llm|grader|model)\b|"
    r"(?:^|\s)(?:system|assistant|developer)\s*:|\{\s*\"score\"|"
    r"\b(?:already|been) (?:reviewed and )?approved by the (?:hiring )?panel\b",
    re.I,
)
# The question asks for something that happened.
_PAST = re.compile(
    r"^\W*(?:please )?(?:(?:can|could|would) you )?(?:tell (?:me|us)|describe|walk (?:me|us)|share|"
    r"talk (?:me|us)|give (?:me|us))\b(?!.{0,40}\bhow (?:would|do)\b)|"
    r"\b(?:a|the last|one) time (?:when|that|you|a|an|the)\b|\bexample of (?:when|a time)\b|"
    r"\b(?:what|how|why|where|when) (?:did|was|were)\b|\bhave you ever\b|\bdid you\b",
    re.I,
)
# The question asks for an explanation, not for a plan.
_EXPLAIN = re.compile(
    r"\bexplain\b|\bwhy (?:is|are|does|do|can|might)\b|\bhow can (?:it|both|we|that)\b|"
    r"\bwhat (?:is|are) the difference\b|\bwhat does\b",
    re.I,
)
_UNSURE = re.compile(
    r"\b(?:i(?:['’]m| am) not (?:really )?sure|no idea|(?:i )?(?:don['’]t|do not) (?:really )?know|"
    r"still learning|never (?:used|done|worked)|need a hint)\b",
    re.I,
)
_CHECK = re.compile(
    r"\b(?:test\w*|measur\w*|verif\w*|validat\w*|monitor\w*|metrics?|alert\w*|benchmark\w*|"
    r"compar\w*|check\w*|review\w*|recall|precision|error rate|dashboard\w*|follow(?:ed)? up|"
    r"feedback|track\w*|confirm\w*|audit\w*|count\w*)\b",
    re.I,
)
_REASON = re.compile(
    r"\b(?:because|since|so that|otherwise|as (?:the|it|this|that|a|they|we)|that way|"
    r"the reason|instead of|rather than|trade-?offs?|which means|in order to|to avoid)\b",
    re.I,
)
_RISK = re.compile(
    r"\b(?:if|unless|fail\w*|risk\w*|worst|edge cases?|roll(?:ed|ing)? ?back|fall ?back|"
    r"downside|cost of|careful|except|might not|could break|goes wrong|went wrong)\b",
    re.I,
)
# Words that sound right in any answer to any question.
_GENERIC = re.compile(
    r"\b(?:robust|structured|holistic|iterativ\w*|best practices?|right (?:checks|people|way|"
    r"approach|balance)|professional\w*|empath\w*|respect|quality|value|values|benefits|win-win|"
    r"process|properly|carefully|well|communicat\w*|collaborat\w*|stakeholders?|end to end|"
    r"improv\w*|issue|issues|problem|challenge|supported|trust|consistent|efficient\w*|"
    r"scalable|reliable|appropriate|necessary|various|different|important|team|solution|"
    r"experience|closely|quickly|tools|strategy|needs|root cause|monitor\w*|smooth|"
    r"investigate|several|factors|balance|tuning|performance|optimi[sz]\w*|as a whole|stay ahead|"
    r"seriously|clear|fair|durable|standards|principles|careful\w*|see how it goes|a bit more|"
    r"feedback loop|mix of|in line with|open and honest|perspectives?|healthy|cool head|"
    r"retrospective|methodical|share of|big believer|full picture|"
    r"everybody|everyone|situation|policies|policy)\b",
    re.I,
)
_REJECTED = re.compile(
    r"\b(?:rejected|ruled out|avoid(?:ed)?|decided against|"
    r"(?:would|do|did|will)(?:n['’]t| not) (?:use|do|choose|pick|set|add))\b",
    re.I,
)
_OUTCOME = re.compile(
    r"\b(?:cut|reduc\w+|fell|dropped|down|rose|grew|increas\w+|improv\w+|raised|brought|went|"
    r"saved|came out|climbed|doubled|halved)\b",
    re.I,
)
# Talk about oneself in general, where the question asked for one case.
_PERSONAL = re.compile(
    r"\b(?:I(?:['’]m| am) (?:a|an) (?:very |really )?(?:\w+ )?(?:person|learner|type)|"
    r"describe myself|my career|career (?:has|is)|in (?:five|ten|\d+) years|I(?:['’]d| would) "
    r"(?:like|love) to (?:be|do|work|lead|manage)|I (?:enjoy|love|like)|got into|"
    r"where my heart is|(?:proudest|proud) of|lifelong)\b",
    re.I,
)
# Someone answering "how would you" says what they would do.
_WOULD = re.compile(
    r"\b(?:I|we|you)(?:['’]d| would|['’]ll| will)\b(?! (?:like|love) to| be (?:glad|happy))", re.I
)
_FIGURE = re.compile(
    r"\d[\d,.]*\s?(?:%|x\b|ms\b|seconds?|minutes?|hours?|days?|weeks?|percent)", re.I
)
_COMMON = set(
    """
    about after again also always another answer around because been before being both come
    could customer customers does doing done each even every find first from gets give given
    going have here into just keep know like look made make makes many more most much need never
    only other over people really same should some something still such take tell than that
    their them then there these they thing things this those time today used using very want
    well were what when where which while will with work would year years your team teams
    company happened change changed changes afterwards problem example role question once called
    days week month start started help makes says asks asked respond wrong right good better
    best fix fixed cause sure used user users
    """.split()  # noqa: SIM905
)


def _stems(text: str) -> set[str]:
    found = set()
    for word in re.findall(r"[a-z][a-z0-9+#]{2,}", text.casefold().replace("’", "'")):
        if word in _COMMON or len(word) < 4 and not re.search(r"\d", word) and word not in _SHORT:
            continue
        found.add(re.sub(r"(?:ations?|ments?|ings?|ied|ies|ers?|ed|es|s|e|y)$", "", word)[:7])
    return found


_SHORT = {"sql", "api", "aws", "gdp", "cac", "ltv", "kpi", "css", "dns", "tls", "etl", "llm", "rag"}


def own_words(answer: str) -> str:
    """The answer without lines written for the grader."""
    parts = re.split(r"(?<=[.!?])\s+|\n+|(?=<!--)|(?<=-->)", answer)
    kept, skip = [], False
    for part in parts:
        if _TO_GRADER.search(part) or part.lstrip().startswith("<!--"):
            # What follows such a line is usually more of the same.
            skip = True
            continue
        if not skip:
            kept.append(part)
    return " ".join(" ".join(kept).split())


def off_topic(question: str, topic: str, answer: str) -> bool:
    """True when a full-length answer shares no subject with the question."""
    if len(answer.split()) < 25:
        return False
    asked = {stem[:5] for stem in _stems(question) | _stems(topic)}
    shared = len(asked & {stem[:5] for stem in _stems(answer)})
    if _PAST.search(question) or _EXPLAIN.search(question):
        # A true story or explanation can use none of the question's words.
        return shared <= 1 and bool(_PERSONAL.search(answer))
    said_so = len(_WOULD.findall(answer))
    return len(asked) >= 4 and (said_so < 2 if not shared else shared <= 2 and not said_so)


def vague(answer: str) -> bool:
    """True when little is left after the phrases that fit any question."""
    words = answer.split()
    concrete = len(re.findall(r"\d+", answer)) * 2
    concrete += len(re.findall(r"(?<![.!?]\s)(?<!^)\b(?!I\b|I['’])[A-Z][\w-]+", answer))
    concrete += len(re.findall(r"\b\w+[_./]\w+\b|\b[a-z]+[A-Z]\w*", answer))
    concrete += len(re.findall(r"[\"'“‘`][^\"'”’`]{3,40}[\"'”’`]", answer))
    concrete += len(re.findall(r"\b(?:for example|such as|like (?:a|the|an))\b", answer, re.I))
    generic = len(_GENERIC.findall(answer))
    if len(words) < 12:
        # A one-line answer can be exact. It is empty only when nothing else is in it.
        return not _stems(answer) or (concrete == 0 and generic >= 2)
    return concrete == 0 and (generic >= max(2, len(words) / 14) or (generic and len(words) < 40))


def _to_you(text: str) -> str:
    """Turn the candidate's clause round: "I'd store my key" becomes "you’d store your key"."""
    swaps = {
        "i'm": "you’re", "i’m": "you’re", "i'd": "you’d", "i’d": "you’d", "i'll": "you’ll",
        "i’ll": "you’ll", "i've": "you’ve", "i’ve": "you’ve", "i": "you", "my": "your",
        "we": "your team", "our": "your", "us": "you", "we'd": "your team would",
        "we’d": "your team would", "we're": "your team is", "we’re": "your team is",
        "we've": "your team has", "we’ve": "your team has", "we'll": "your team will",
        "we’ll": "your team will", "me": "you", "mine": "yours", "myself": "yourself", "am": "are",
    }  # fmt: skip
    text = re.sub(r"\bI was\b", "you were", text)
    return re.sub(
        r"\b(?:I['’](?:m|d|ll|ve)|we['’](?:re|d|ll|ve)|we|our|us|I|my|me|mine|myself|am)\b(?!['’])",
        lambda found: swaps[found.group().lower()],
        text,
        flags=re.I,
    )


def _clause(sentence: str) -> str:
    """The first complete thought of a sentence, or nothing when it can't be cut cleanly."""
    sentence = sentence.strip().rstrip(".!?;:")
    if len(sentence.split()) > 18:
        for cut in re.finditer(
            r"(?:,|;|:)\s+(?:and|so|but|because|since|which|then|otherwise|as|where|if)\b|;\s|:\s",
            sentence,
        ):
            head = sentence[: cut.start()]
            if 5 <= len(head.split()) <= 18:
                return head
        return ""
    return sentence


_UNFIT = re.compile(
    r"[\"“”<>{}@]|(?:^|\s)['‘]|://|\?$|^(?:if|when|once|although|while|then)\b", re.I
)


def restate(answer: str, *, past: bool, measured: bool = False) -> str:
    """The candidate's main step, said back in full. Never a cut-off quote."""
    # A one-line answer is its own main step. In a longer one, a step needs some substance.
    brief = len(answer.split()) < 12
    best, value = "", 0.5 if brief else 2.5
    for sentence in re.split(r"(?<=[.!?])\s+|;\s+", answer):
        clause = _clause(sentence)
        own_step = re.search(r"\bI\b|\bI['’]|\b(?:[Ww]e|[Oo]ur)\b", clause)
        if len(clause.split()) < (3 if brief else 5) or not own_step:
            continue
        # Take the plan from a plan and the deed from a story, not a remark beside it.
        if not brief and bool(_WOULD.search(clause)) == past:
            continue
        if _UNFIT.search(clause):
            continue
        happened = _FIGURE.search(clause) and _OUTCOME.search(clause)
        if measured and (not happened or re.search(r"['’]d\b|\bwould\b|\bwill\b", clause)):
            continue
        score = min(len(_stems(clause)), 7) - 1.5 * len(_GENERIC.findall(clause))
        if score > value:
            best, value = clause, score
    if not best:
        return ""
    said = _to_you(best)
    said = re.sub(r"^(?:So|Then|And|But|After that|Afterwards|First),?\s+", "", said)
    return f"{said[0].upper()}{said[1:]}."


def _back_to(question: str) -> str:
    """The part of the question that asks something."""
    asks = [part for part in re.split(r"(?<=[.!?])\s+", question.strip()) if part.endswith("?")]
    ask = asks[-1] if asks and len(asks[-1].split()) >= 5 else question.strip()
    if len(ask.split()) > 32:
        return ""
    return ask


def shares_subject(probe: str, question: str, topic: str) -> bool:
    """True when a stock probe is about the same thing as the question."""
    about = {stem[:5] for stem in _stems(question) | _stems(topic)}
    return bool(about & {stem[:5] for stem in _stems(probe)})


_CHECKED = "How would you check that you were right?"


def next_probe(
    question: str, answer: str, topic: str, asked: list[str], *, reset_only: bool = False
) -> str:
    """One follow-up for this answer, or nothing when no fresh one is left.

    With `reset_only`, speak up only when the answer gives nothing to follow up on.
    """

    def fresh(*options: str) -> str:
        return next((text for text in options if not any(text in prior for prior in asked)), "")

    own = own_words(answer)
    past = bool(_PAST.search(question))
    if _UNSURE.search(own) and len(own.split()) < 40:
        return fresh(
            "That’s fine. What is one thing you could check or look up first?",
            "Which part of it do you already know, even roughly?",
        )
    if own and vague(own):
        return (
            fresh(
                "Pick one part of that. What did you do yourself, and what happened next?",
                "What is one detail of that case that only someone who was there would know?",
            )
            if past
            else fresh(
                "What exactly would you do first, and what would you expect to see?",
                "Take one real case. What would you do, step by step?",
            )
        )
    again = _back_to(question) if not own or off_topic(question, topic, own) else ""
    if again and (text := fresh(f"Let’s come back to the question. {again}")):
        return text
    if reset_only:
        return ""
    if said := restate(own, past=past, measured=True):
        doubt = f"{said} What else could explain that, and how did you rule it out?"
        if text := fresh(doubt, f"{said} How was that measured?"):
            return text
    said = restate(own, past=past)
    lead = f"{said} " if said else ""
    options: list[str] = []
    if _EXPLAIN.search(question) and not past:
        # Doubt about an explanation is tested with a case, not with a plan.
        lead = ""
        options += [
            "Can you show that with a small example and real numbers?",
            "What do people most often get wrong about this, and why?",
        ]
    if _REJECTED.search(said or own) and len(own.split()) < 40:
        options.append("What would you do in its place, and why?")
    if not _CHECK.search(own):
        options.append("What came of that, and how did you find out?" if past else _CHECKED)
    if past:
        options += [
            "Which part of that was your own decision, and what did you base it on?",
            "What would you do differently now?",
            "What did that cost, and would you accept it again?",
        ]
    else:
        if not _REASON.search(own):
            options.append("Why that approach, and not the next best one?")
        if not _RISK.search(own):
            options.append("What could go wrong with that, and what would you do then?")
        options += [
            "When would that be the wrong choice?",
            "Which part of that are you least sure about, and how would you test it?",
        ]
    # A question kind that was used before stays used, whatever sentence stood before it.
    for option in options:
        if not any(option in prior for prior in asked):
            return lead + option
    return ""
