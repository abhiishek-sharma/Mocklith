"""Build a timed question sequence from work evidence before considering tool names."""

import re
import uuid
from dataclasses import dataclass
from textwrap import shorten

from app.core.config import get_settings
from app.interview.practice_cases import depth_cases
from app.interview.role_evidence import Evidence
from app.interview.schemas import CreatePlanRequest, InterviewPlan, InterviewStage
from app.interview.situations import choices as task_choices
from app.interview.situations import frame
from app.interview.topic_ranker import rank_topics
from app.interview.work_samples import samples

# Primary questions, maximum follow-ups. Durations are targets, never forced endings.
BUDGET = {15: (4, 2), 30: (8, 4), 60: (15, 8), 90: (21, 11)}
RANKING_TASK = "Top K by cosine similarity"


@dataclass(frozen=True)
class Area:
    name: str
    signal: str
    weight: int
    items: tuple[tuple[str, str], ...]


# Order within a topic progresses from design through failure analysis.
AREAS = (
    Area(
        "Retrieval and search",
        r"rag|retrieval.augmented|embeddings?|vector (?:search|databases?|stores?)|"
        r"semantic search|chunking",
        4,
        (
            (
                "Retrieval architecture",
                "A {document} is longer than the model's context window. How would you get "
                "from upload to an answer that cites the right page?",
            ),
            (
                "Chunking",
                "A table spans two pages of a {document}. How would you choose chunk "
                "boundaries and overlap without losing the column headings?",
            ),
            (
                "Hybrid search",
                "Users search by both exact identifiers and paraphrases. How would you "
                "combine keyword search with embeddings and rank the results?",
            ),
            (
                "Retrieval failures",
                "The top five passages look relevant but miss {exception}. How would you "
                "locate the failure in the retrieval pipeline?",
            ),
            (
                "Index freshness",
                "A revised {document} changes one clause. How would you prevent stale "
                "passages from appearing during reindexing?",
            ),
            (
                "Retrieval latency",
                "What would you measure before reducing the number of retrieved passages "
                "to cut latency?",
            ),
        ),
    ),
    Area(
        "Language models",
        r"llms?|language models?|prompt(?:s|ing| design| engineering)|structured outputs?|"
        r"context windows?",
        2,
        (
            (
                "Structured output",
                "You need to extract {fields} as JSON. How would you handle a missing "
                "field or a valid-looking value unsupported by the source?",
            ),
            (
                "Context management",
                "You have 8,000 tokens for instructions, retrieved passages and the "
                "answer. How would you allocate them when two sources disagree?",
            ),
            (
                "Prompt design",
                "How would you keep instructions inside an uploaded document from changing "
                "what the model is asked to do?",
            ),
        ),
    ),
    Area(
        "Agents and tool use",
        r"(?:ai|llm|autonomous|tool.using) agents?|agentic|tool[- ](?:using|calling|use)|"
        r"function calling|agents and tool calling",
        2,
        (
            (
                "Tool selection",
                "Design an agent to compare three {records}. Which tools would it need, "
                "and which decisions would you keep in code?",
            ),
            (
                "Agent reliability",
                "A tool times out after recording a result. How would you prevent "
                "duplicate actions and stop a retry loop?",
            ),
            (
                "Permissions",
                "How would you restrict an agent to the records and actions authorized for "
                "the current user?",
            ),
        ),
    ),
    Area(
        "AI evaluation",
        r"evaluat\w* (?:of )?(?:model |llm |output |ai |retrieval |prompt )\w*|"
        r"hallucinations?|source.cited|evals?|prompt.testing",
        2,
        (
            (
                "Grounded evaluation",
                "A fluent answer cites the wrong page. How would you measure retrieval "
                "quality and factual support separately on a test set?",
            ),
            (
                "Release criteria",
                "Extraction accuracy rose from 85% to 93%, but some {fields} are now "
                "incorrect. How would you decide whether to release the change?",
            ),
            (
                "Monitoring quality",
                "How would you detect a drop in answer quality when a new document format "
                "starts appearing in production?",
            ),
        ),
    ),
    Area(
        "Data and SQL",
        r"sql|postgres(?:ql)?|mysql|relational databases?|data models?",
        1,
        (
            (
                "SQL",
                "Given {table}(id, customer_id) and extractions(id, record_id, created_at, "
                "status), write SQL for the latest status per record for one customer. "
                "Include records with no extraction and break ties deterministically.",
            ),
            (
                "Query planning",
                "A query that was fast in testing takes seconds in production. How would "
                "you use its execution plan to choose an index?",
            ),
            (
                "Data integrity",
                "Two workers update the same record concurrently. How would you prevent "
                "one update from silently overwriting the other?",
            ),
        ),
    ),
    Area(
        "Data engineering",
        r"data engineer(?:ing|s)?|data warehouses?|data lake(?:house)?s?|etl|elt|"
        r"data transformations?|data ingestion|pyspark|spark sql",
        3,
        (
            (
                "Incremental processing",
                "An overnight load finishes halfway through a batch. What would you store "
                "so a restart neither duplicates rows nor skips records?",
            ),
            (
                "Late data",
                "A source sends corrections three days late. How would you update the affected "
                "partitions and verify the downstream totals?",
            ),
            (
                "Transformation checks",
                "Joining two large tables unexpectedly doubles the output. What would you "
                "check about the keys and the intended grain of each table?",
            ),
            (
                "Processing bottlenecks",
                "Most partitions finish in seconds, but one takes an hour. How would "
                "you find the cause and rebalance the work?",
            ),
        ),
    ),
    Area(
        "Production systems",
        r"backend|back.end services?|distributed systems?|microservices?|"
        r"production.grade|"
        r"system design|(?:develop|design|build|maintain) (?:rest(?:ful)? )?apis?",
        2,
        (
            (
                "Pipeline design",
                "Design a service that processes 10,000 {records} per day. How would you "
                "recover from partial failures without duplicating work?",
            ),
            (
                "Customer isolation",
                "How would you verify that two customers can never see each other's "
                "records through storage, shared caches or search results?",
            ),
            (
                "Observability",
                "The service is slow for a small fraction of customers. How would you "
                "narrow down where time is spent?",
            ),
            (
                "Safe migrations",
                "How would you change a live data format while older clients are still "
                "sending requests?",
            ),
        ),
    ),
    Area(
        "Frontend engineering",
        r"front[- ]?end|react(?! to)|web accessibility|wcag|vue(?:\.js)?|angular(?:js)?|web ui",
        3,
        (
            (
                "Asynchronous UI",
                "Search responses can arrive out of order. How would you keep stale "
                "results out of the interface?",
            ),
            (
                "Accessibility",
                "A keyboard user loses focus when search results update. How would you "
                "reproduce and fix this?",
            ),
            (
                "Rendering performance",
                "A list of 20,000 results freezes the page. What would you profile and "
                "change first?",
            ),
            (
                "UI testing",
                "How would you test loading, empty and error states without relying on "
                "live requests?",
            ),
        ),
    ),
    Area(
        "Analytics",
        r"business analytics|business intelligence|data analys(?:is|ts?)|power bi|tableau",
        3,
        (
            (
                "Metric definition",
                "Sales and finance report different monthly revenue. How would you "
                "reconcile their definitions before publishing the dashboard?",
            ),
            (
                "Data validation",
                "A key metric doubled after a data refresh. How would you distinguish real "
                "growth from a join error?",
            ),
            (
                "Experimentation",
                "Adoption improved after a launch. How would you test whether the launch "
                "caused the change?",
            ),
        ),
    ),
    Area(
        "Customer relationships",
        r"customer success (?:manager|specialist|associate)|customer onboarding|renewals?|"
        r"account management|churn",
        3,
        (
            (
                "Customer onboarding",
                "A new customer has stalled halfway through setup. How would you identify "
                "the obstacle and agree on a next step?",
            ),
            (
                "Retention",
                "An account with strong usage may cancel at renewal. How would you "
                "investigate and respond?",
            ),
            (
                "Customer outcomes",
                "How would you demonstrate the value of a rollout to a skeptical customer "
                "using their own success criteria?",
            ),
        ),
    ),
    Area(
        "Testing and quality",
        r"qa (?:engineer|automation|analyst)|test automation|regression test\w*|"
        r"software testing|selenium|"
        r"playwright|sdet|automated tests?",
        3,
        (
            (
                "Risk-based testing",
                "A release changes a frequently used workflow. Which scenarios would you "
                "test first if you had one hour?",
            ),
            (
                "Test reliability",
                "A test passes locally but fails intermittently in CI. How would you "
                "isolate the cause?",
            ),
            (
                "Regression prevention",
                "A customer found a defect after all automated checks passed. How would "
                "you decide where to add coverage?",
            ),
        ),
    ),
    Area(
        "Commercial decisions",
        r"account executive|sales (?:representative|manager|pipeline|cycle)|prospecting|"
        r"lead generation|"
        r"business development (?:representatives?|managers?)|sales targets|close deals",
        3,
        (
            (
                "Qualification",
                "You have twice as many leads as you can contact. How would you rank buyer "
                "intent, budget and access to a decision maker before the first call?",
            ),
            (
                "Objections",
                "A buyer says a competitor is cheaper. How would you distinguish a budget "
                "ceiling from a negotiation tactic before offering a concession?",
            ),
            (
                "Conversion",
                "Demo bookings increased while closed deals fell. How would you use stage "
                "conversion and deal age to distinguish poor qualification from a slower "
                "buying cycle?",
            ),
        ),
    ),
)

OWNERSHIP = (
    (
        "Ownership",
        "A customer reports {incident} but you cannot reproduce it. What would you do "
        "first and what would you communicate?",
    ),
    (
        "Collaboration",
        "A teammate disagrees with your recommendation for the {role} role. How would you "
        "resolve the disagreement?",
    ),
    (
        "Prioritization",
        "A customer requests an urgent change that puts a release at risk. How would you "
        "decide what to do?",
    ),
)
DESIGN = (
    (
        "Requirements",
        "What workload and failure assumptions would you verify before designing a system "
        "for this {role} role?",
    ),
    (
        "Scaling",
        "Traffic grows tenfold in an hour. What would you measure to decide where to add capacity?",
    ),
    ("Reliability", "How would you keep the system usable during a dependency outage?"),
)
CODING = (
    "Arrays and hashing",
    "Sliding window",
    "Graphs",
    "Binary search",
    "Strings",
    "Trees",
    "Dynamic programming",
    "Sorting",
    "Stacks",
    "Queues",
    "Recursion",
    "Greedy",
    "Heaps",
    "Backtracking",
    "Linked lists",
    "Intervals",
    "Prefix sums",
    "Matrices",
    "Sets",
    "Two pointers",
    "Bit manipulation",
)


def _context(role: str, text: str) -> dict[str, str]:
    insurance = re.search(r"\b(?:insurance|brokerages?|polic(?:y|ies) coverage)\b", text, re.I)
    return dict(
        role=role[:100],
        document="commercial insurance policy" if insurance else "document",
        fields="coverage limits and deductibles" if insurance else "dates and amounts",
        records="insurance quotes" if insurance else "customer records",
        table="policies" if insurance else "records",
        exception="a flood exclusion on page 147" if insurance else "a critical exception",
        incident="a wrong coverage limit in a proposal" if insurance else "an incorrect result",
    )


# For roles outside the catalog, vary the reasoning requested, not just the tool name.
ANGLES = (
    (
        "Approach",
        "How would you approach {topic} as a {role}, and how would you know the result was useful?",
    ),
    ("Validation", "What common error in {topic} could go unnoticed, and how would you catch it?"),
    ("Trade-offs", "When would you choose an alternative to your usual approach to {topic}?"),
    ("Constraints", "How would you handle {topic} if your available time were cut in half?"),
    ("Diagnosis", "Two people get different results for {topic}. How would you investigate?"),
    (
        "Handoff",
        "What would a colleague taking over {topic} need to know to avoid a costly mistake?",
    ),
    (
        "Improvement",
        "Which part of {topic} would you improve first, and how would you measure progress?",
    ),
)


# When a duty is unfamiliar, elicit evidence of judgment on that exact task.
EXTENSIONS = (
    (
        "Method",
        "Which missing detail would force you to stop before starting, and how would you "
        "verify it at the source?",
    ),
    (
        "Quality",
        "A colleague signs off on the work, but you suspect an error. Which independent "
        "check would confirm it before anyone relies on the result?",
    ),
    (
        "Constraints",
        "An urgent request arrives halfway through the work. Which step cannot safely be "
        "interrupted, and how would you decide what to defer?",
    ),
    (
        "Judgment",
        "What would you try on a small scale before committing to an approach, and which "
        "result would make you change course?",
    ),
    (
        "Evidence",
        "A change makes the work faster but creates more corrections. How would you "
        "compare the total cost of both approaches?",
    ),
    (
        "Handoff",
        "A second person reaches a different conclusion using the same inputs. How would "
        "you locate the first point where your decisions diverged?",
    ),
    (
        "Escalation",
        "A mistake surfaces after someone else has used the result. How would you trace "
        "its impact and decide who needs to act first?",
    ),
    (
        "Learning",
        "A recurring problem disappears when you observe the work directly. What evidence "
        "would you collect during the next occurrence to isolate the cause?",
    ),
)


def _shares_subject(duty: str, prompt: str) -> bool:
    def terms(text):
        return {
            word.rstrip("s")
            for word in re.findall(r"[a-z]{5,}", text.casefold())
            if word
            not in {
                "their",
                "while",
                "after",
                "across",
                "first",
                "would",
                "which",
                "these",
                "using",
                "other",
                "under",
                "teams",
                "before",
                "where",
                "working",
                "identify",
                "including",
                "change",
                "different",
                "between",
                "about",
            }
        }

    return bool(terms(duty) & terms(prompt))


# Duty coverage and depth are both useful. Once a duty has a good question,
# prefer a different decision over a generic second pass through every bullet.
def _work_items(
    duties: list[str], count: int, kind: str, evidence: Evidence
) -> list[tuple[str, str]]:
    options = [list(task_choices(d, evidence)) for d in duties]
    if get_settings().mocklith_topic_search:
        for duty, pool in zip(duties, options, strict=True):
            # Add a specific work sample before using broad cross-role extensions.
            pool.extend(samples(duty, evidence))
    # Resolve competing supported topics for one duty. Never manufacture candidates,
    # move work ahead of an uncovered duty or favor a generic extension.
    learned = None
    if get_settings().mocklith_topic_ranker:
        learned = [
            rank_topics(evidence.role, duties, i, {label for label, _, _ in pool})
            for i, pool in enumerate(options)
        ]
    # If this profession has no specialist scenarios, the first duty still
    # introduces the role, even when a later one mentions coordination.
    only_broad = not any(strength > 1 for pool in options for _, _, strength in pool)
    for index, pool in enumerate(options):
        offset = index % len(EXTENSIONS)
        for label, question in EXTENSIONS[offset:] + EXTENSIONS[:offset]:
            pool.append((label, question, 0))

    depth = (
        iter(depth_cases(evidence))
        if (
            get_settings().mocklith_topic_search
            and kind in ("mixed", "technical", "domain")
            and count >= 3
            and not evidence.resume
        )
        else iter(())
    )
    items = []
    uses = [0] * len(duties)
    used_prompts = set()
    used_topics = set()
    labels = set()
    spoken = set()
    last = None
    for _ in range(count):
        best = None
        for index, pool in enumerate(options):
            for position, (label, question, strength) in enumerate(pool):
                if question in used_prompts:
                    continue
                # Cover concrete work first. Preserve source order across equally
                # supported duties. Rotate away from the previous duty when possible.
                if not uses[index]:
                    # First exposure to a new assignment gets a coverage bonus.
                    priority = (1, 3, 6, 6)[strength]
                    if not items and index == 0:
                        priority += 3 if only_broad else 1
                else:
                    priority = strength - (uses[index] - 1)
                rank = (
                    priority,
                    index != last,
                    label not in used_topics,
                    -index,
                    learned[index].get(label, 0.0) if learned and strength else 0.0,
                    strength,
                    -position,
                )
                if best is None or rank > best[0]:
                    best = (rank, index, position)
        if best is None:
            # All distinct decisions for this work have already been asked.
            # Let the role or skills stage fill any slots still needed.
            break
        _, index, position = best
        lens, prompt, strength = options[index][position]
        # Once the specific work is covered, prefer another supported decision
        # over a generic extension or a third variant on the same task.
        if strength < 2 or uses[index] >= 2 or (uses[index] and lens in used_topics):
            extra = next(depth, None)
            if extra is not None:
                label, example = extra
                items.append((f"Practice · {label}", example))
                spoken.add(example.casefold())
                continue
        duty = duties[index]
        # Once the task has been introduced, a self-contained scenario can
        # stand on its own. Keep the context for ambiguous prompts.
        anchored = uses[index] and strength >= 2 and _shares_subject(duty, prompt)
        question = prompt if anchored else frame(duty, prompt, kind, uses[index])
        used_prompts.add(prompt)
        if question.casefold() in spoken:
            continue
        spoken.add(question.casefold())
        uses[index] += 1
        used_topics.add(lens)
        last = index
        label = shorten(duty.rstrip("."), width=46, placeholder="…") or duty[:44]
        base = f"{lens} · {label}"
        topic = base
        variant = 1
        while topic.casefold() in labels:
            variant += 1
            topic = f"{base} ({variant})"
        labels.add(topic.casefold())
        items.append((topic, question))
    return items


def _specialist_questions(area: Area, role: str, core: str):
    """Keep specialist tasks at the level the candidate will use on the job."""
    if get_settings().mocklith_topic_search:
        tester = re.search(r"\b(?:test\w*|qa|quality assurance|sdet)\b", role, re.I)
        if tester and area.name == "Frontend engineering":
            return (
                (
                    "UI automation",
                    "A browser test passes even when search results are stale. "
                    "How would you reproduce the race and assert the correct result?",
                ),
                (
                    "UI coverage",
                    "Which checks would you automate for loading, error and "
                    "empty states, and how would you control the responses?",
                ),
            )
        if area.name == "Commercial decisions" and re.search(
            r"\b(?:bdr|sdr|(?:business|sales) development (?:rep\w*|associate))\b", role, re.I
        ):
            return (
                area.items[0],
                (
                    "Qualification signals",
                    "A prospect agrees to a meeting but cannot describe "
                    "a need. What would you ask before contacting an account executive?",
                ),
                (
                    "Outreach quality",
                    "Responses to your outreach are rising but qualified meetings "
                    "are falling. How would you test the targeting and message separately?",
                ),
            )
        if area.name == "Retrieval and search" and not re.search(
            r"\b(?:documents?|polic(?:y|ies)|insurance|contracts?|pages?|pdfs?|manuals?|citations?)\b",
            core,
            re.I,
        ):
            return (
                (
                    "Retrieval architecture",
                    "How would you choose the items to embed and verify "
                    "that the nearest results help answer a real user request?",
                ),
                (
                    "Chunking",
                    "How would you choose the unit of text to index and test whether "
                    "smaller chunks improve recall without losing context?",
                ),
                (
                    "Search evaluation",
                    "A relevant result appears near the bottom of the list. "
                    "How would you distinguish a retrieval failure from a ranking failure?",
                ),
                (
                    "Index changes",
                    "A new embedding model changes the vector space. How would "
                    "you migrate existing entries and compare search quality during the change?",
                ),
                area.items[5],
            )
        if (
            area.name == "Data and SQL"
            and re.search(r"\b(?:software|developer|backend|platform|full.stack)\b", role, re.I)
            and not tester
            and not re.search(r"\b(?:insurance|extractions?|analytics|data analyst)\b", core, re.I)
        ):
            return (
                (
                    "SQL",
                    "A service needs the latest status for each customer, including customers "
                    "without updates. Which SQL query and index would you use?",
                ),
                *area.items[1:],
            )
        if area.name == "Production systems" and not re.search(
            r"\b(?:multi.tenant|tenants?|insurance|personal data|privacy|isolation|"
            r"permissions?|saas|customer data|access control)\b",
            core,
            re.I,
        ):
            return (
                area.items[0],
                (
                    "Service contracts",
                    "A downstream service starts returning partial responses. "
                    "How would your backend validate the response and protect callers?",
                ),
                area.items[2],
                (
                    "Release safety",
                    "A service update passes integration tests but causes "
                    "intermittent failures in production. What evidence would trigger rollback?",
                ),
            )
    if area.name != "Data and SQL":
        return area.items
    if re.search(r"\b(?:test(?:er|ing)?|qa|quality assurance|sdet)\b", role, re.I):
        return (
            (
                "SQL",
                "A test passes in the UI but the database may contain duplicate "
                "rows. What SQL check would you run to verify both uniqueness and "
                "missing records?",
            ),
            (
                "Test data",
                "A test joins several tables and passes with an empty result. How "
                "would you choose fixtures that reveal an incorrect join?",
            ),
        )
    if re.search(r"\b(?:data|analyst|analytics|reporting|business intelligence)\b", role, re.I):
        return (
            (
                "SQL",
                "A report needs the most recent event per account, including "
                "accounts with no events. How would you express this in SQL and "
                "handle tied timestamps?",
            ),
            (
                "Join cardinality",
                "A left join unexpectedly reduces the number of accounts in a "
                "report. Which filters and keys would you inspect first?",
            ),
            (
                "Query planning",
                "A monthly aggregation reads years of history. How would you "
                "inspect the plan and reduce the amount of data scanned?",
            ),
        )
    return area.items


def _groups(req: CreatePlanRequest, count: int, evidence: Evidence):
    jd, kind = req.jd_analysis, req.interview_type
    role, duties = evidence.role, evidence.duties
    required, skills = evidence.required, evidence.skills
    core = "\n".join([role, *duties, *required, *jd.domain_requirements])
    text = "\n".join([core, *skills])
    context = _context(role, core)
    behavioral = kind in ("hr", "managerial", "behavioral")
    selected: list[tuple[str, str, list]] = []
    if kind == "coding":
        # Runnable exercises come from the existing local problem library.
        topics = list(CODING)
        if re.search(r"\b(?:embeddings?|vector search|rag)\b", text, re.I):
            topics[0] = RANKING_TASK
        return [("Coding", "coding", [(topic, "") for topic in topics[:count]])]

    support = {
        area.name: evidence.supports(area.name, re.compile(r"\b(?:" + area.signal + r")\b", re.I))
        for area in AREAS
    }
    # Reserve room for work the specialist bank misses, even if the JD lists many tools.
    covered = {duty for hits, _ in support.values() for duty in hits}
    unmatched = [d for d in duties if d not in covered]
    ordered = unmatched + [d for d in duties if d not in unmatched]
    reserve = min(count // 2, max(1, len(unmatched))) if duties else 0
    if behavioral:
        selected.append(("Working with others", kind, list(OWNERSHIP)))
    elif kind == "system_design":
        selected.append(("System design", kind, list(DESIGN)))
    else:
        # Evidence in duties outranks incidental tools. Reduce the marginal weight of
        # each additional question so short interviews still sample different areas.
        pool = []
        for area in AREAS:
            hits, standalone = support[area.name]
            if not hits and not standalone:
                continue
            bank = _specialist_questions(area, role, core)
            if (
                get_settings().mocklith_topic_search
                and area.name == "Frontend engineering"
                and re.search(r"\b(?:ai|ml|data|machine learning|back.end|backend)\b", role, re.I)
                and not re.search(r"\b(?:full.stack|frontend|front.end)\b", role, re.I)
            ):
                # A supporting UI responsibility should not consume the core technical round.
                bank = bank[:1]
            if duties and not hits and not re.search(r"\b(?:" + area.signal + r")\b", role, re.I):
                pool.append((area.name, 1, bank[:1], "technical"))
                continue
            weight = area.weight * (1 + min(3, max(0, len(hits) - 1)) * 0.1)
            pool.append((area.name, weight, bank, "technical"))
        if (
            kind == "mixed"
            and count >= 8
            and not any(
                re.search(
                    r"\b(?:collaborate|partner|stakeholders|leadership|ownership)\b", duty, re.I
                )
                for duty in unmatched
            )
        ):
            choices = OWNERSHIP[1:2]
            if duties:
                # Use an observed task for the ownership scenario across professions.
                task = shorten(duties[0].rstrip("."), width=130, placeholder="…")
                choices = (
                    (
                        "Ownership",
                        "Your team is responsible for “{task}”. "
                        "You spot a mistake after handing off the work. "
                        "How would you assess the impact and put it right?",
                    ),
                )
                context["task"] = task
            pool.append(("Working with others", 1, choices, "behavioral"))
        if (
            any(name == "Retrieval and search" for name, *_ in pool)
            and kind in ("mixed", "technical")
            and count >= 8
            and evidence.programs
        ):
            pool.append(("Applied coding", 1, ((RANKING_TASK, ""),), "coding"))
        ranked = sorted(
            (
                (weight / (i + 1), group, i)
                for group, (_, weight, items, _) in enumerate(pool)
                for i in range(len(items))
            ),
            key=lambda item: (-item[0], item[2]),
        )[: count - reserve]
        order = list(dict.fromkeys(g for _, g, _ in ranked))
        for group in sorted(order, key=lambda i: {"coding": 1, "behavioral": 2}.get(pool[i][3], 0)):
            name, _, items, category = pool[group]
            size = sum(g == group for _, g, _ in ranked)
            if category == "technical":
                category = (
                    kind
                    if kind != "mixed"
                    else next(iter(jd.likely_interview_categories), "domain")
                )
                if category in ("mixed", "coding", "behavioral"):
                    category = "domain"
            selected.append((name, category, list(items[:size])))

    selected = [
        (name, category, [(label, prompt.format(**context)) for label, prompt in items])
        for name, category, items in selected
    ]
    remaining = count - sum(len(items) for _, _, items in selected)
    if remaining and ordered:
        work = _work_items(ordered, remaining, kind, evidence)
        category = kind if kind != "mixed" else "scenario"
        position = 0 if len(unmatched) * 2 >= len(duties) or not selected else 1
        if work:
            selected.insert(position, ("Role responsibilities", category, work))
        remaining -= len(work)
    if remaining:
        targets = list(
            dict.fromkeys(
                s.strip()[:80]
                for s in [
                    *required,
                    *jd.domain_requirements,
                    *(skills if evidence.resume or not duties else []),
                    *(
                        []
                        if req.candidate_profile.skipped or not evidence.resume
                        else req.candidate_profile.skills
                    ),
                    "the main deliverable",
                    "quality checks",
                    "delivery risks",
                    "customer needs",
                ]
                if s.strip()
            )
        )
        if behavioral:
            targets = ["teamwork", "mentoring", "conflict resolution", "accountability"]
        if kind == "system_design":
            targets = ["storage design", "API contracts", "observability", "capacity planning"]
        extra = []
        for i in range(remaining):
            topic = targets[i % len(targets)]
            angle, prompt = ANGLES[(i % len(targets) + i // len(targets)) % len(ANGLES)]
            question = prompt.format(topic=topic, role=role[:100])
            if i == 0 and jd.source == "resume" and not req.candidate_profile.skipped:
                question = (
                    f"Which decision involving {topic} did you personally make, and how did "
                    f"you verify the outcome?"
                )
            extra.append((f"{topic} · {angle}", question))
        selected.append(("Role practice", kind if kind != "mixed" else "domain", extra))

    return sorted(selected, key=lambda group: group[1] == "behavioral" and kind == "mixed")


def build_plan(req: CreatePlanRequest) -> InterviewPlan:
    minutes = req.duration_minutes
    count, _ = BUDGET[minutes]
    evidence = Evidence.from_jd(req.jd_analysis)
    groups = _groups(req, count, evidence)
    stages = []
    used = 0
    for name, category, items in groups:
        source = next(
            (
                duty
                for area in AREAS
                if area.name == name
                for duty in evidence.supports(
                    name, re.compile(r"\b(?:" + area.signal + r")\b", re.I)
                )[0]
            ),
            None,
        )
        for start in range(0, len(items), 4):
            chunk = items[start : start + 4]
            labels = [label for label, _ in chunk]
            duration = (used + len(chunk)) * minutes // count - used * minutes // count
            used += len(chunk)
            stages.append(
                InterviewStage(
                    id=f"stage-{len(stages) + 1}",
                    title=name if len(items) <= 4 else f"{name} {start // 4 + 1}",
                    category=category,
                    competencies=labels,
                    primary_questions=[prompt for _, prompt in chunk],
                    estimated_minutes=duration,
                    requires_coding=category == "coding",
                    assessment_objectives=[
                        shorten(source, width=180, placeholder="…")
                        if source
                        else "Discuss the decisions and evidence behind your approach."
                    ],
                    evaluation_criteria=req.jd_analysis.assessment_criteria[:3]
                    or ["Evidence", "Reasoning", "Validation"],
                    expected_difficulty="intermediate"
                    if req.intensity == "standard"
                    else "advanced",
                    question_categories=[category],
                )
            )
    return InterviewPlan(
        id=str(uuid.uuid4()),
        role_title=req.jd_analysis.job_title,
        interview_type=req.interview_type,
        intensity=req.intensity,
        company_environment=req.company_environment,
        estimated_total_minutes=minutes,
        stages=stages,
        opening_question=stages[0].primary_questions[0],
    )
