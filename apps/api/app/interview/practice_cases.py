"""Select job-specific decisions when an interview outlasts the available work probes."""

import re

from app.interview.role_evidence import Evidence, owned_text

# The role and the owned work must agree. Secondary skills never activate a bank.
# Prefer multiple distinct decisions over many rewrites of the same question.
BANKS = (
    (
        r"embedded|firmware|microcontroller|autosar|rtos",
        r"hardware|software|driver\w*|embedded|firmware|real.time|microcontroller\w*|autosar|rtos",
        (
            (
                "Timing budget",
                "An embedded task misses its deadline only when two peripherals are active. Which "
                "timings would you capture on the device first?",
            ),
            (
                "Hardware boundary",
                "The application receives an intermittent invalid sensor reading. How would you "
                "separate an electrical issue from a driver or application defect?",
            ),
            (
                "Recovery",
                "The controller resets during a write. How would you tell whether the previous "
                "state is safe to restore?",
            ),
            (
                "Shared state",
                "A value sometimes changes between an interrupt and a periodic task. How would you "
                "reproduce the issue and protect the shared state?",
            ),
            (
                "Memory limits",
                "A firmware update pushes memory close to the device limit. How would you measure "
                "stack and heap use under the worst workload?",
            ),
            (
                "Target validation",
                "A change passes simulation but fails on the board. How "
                "would you make the two runs "
                "comparable?",
            ),
            (
                "Startup sequence",
                "One module starts before another is ready. How should initialization handle late "
                "responses and timeouts?",
            ),
            (
                "Device diagnostics",
                "Logging makes an intermittent timing fault disappear. "
                "How would you collect useful "
                "evidence with minimal disturbance?",
            ),
        ),
    ),
    (
        r"engineer|developer|programmer|software|systems?|firmware",
        r"c\+\+|cplusplus",
        (
            (
                "C++ lifetime",
                "A C++ callback occasionally accesses an object after its owner is destroyed. How "
                "would you change ownership or cancellation to make this safe?",
            ),
            (
                "C++ concurrency",
                "Two threads update a shared queue. How would you show that the implementation "
                "preserves ordering and does not lose work?",
            ),
            (
                "C++ performance",
                "A C++ hot path copies a large buffer repeatedly. How would you reduce copying "
                "without introducing a dangling reference?",
            ),
            (
                "C++ cleanup",
                "Construction of a component can fail halfway through. How would you use RAII to "
                "keep every acquired resource safe?",
            ),
            (
                "C++ regression",
                "An optimized C++ build fails where the debug build passes. What would you check "
                "before blaming the compiler?",
            ),
        ),
    ),
    (
        r"software|developer|programmer|platform|backend|back.end|full.stack|devops|sre",
        r"software|developer|services?|api\w*|code|implementation|debug\w*|backend|deploy\w*",
        (
            (
                "Change isolation",
                "A shared library update changes behavior for only one "
                "caller. How would you narrow "
                "down the regression and test a compatible fix?",
            ),
            (
                "Error propagation",
                "A lower-level operation fails after completing part of its work. What information "
                "should callers receive, and where should recovery happen?",
            ),
            (
                "Code boundaries",
                "Two modules now contain different versions of the same business rule. How would "
                "you consolidate the logic without changing existing behavior?",
            ),
            (
                "Release diagnosis",
                "A release increases errors for a subset of users. Which signals would distinguish "
                "a configuration mismatch from a code defect?",
            ),
            (
                "Testability",
                "A feature depends on both time and an external service. How would you make tests "
                "reproducible without masking integration failures?",
            ),
            (
                "Review strategy",
                "A patch fixes a bug and changes a public interface. How would you split the "
                "changes and verify existing callers?",
            ),
        ),
    ),
    (
        r"data|machine learning|analytics|ai|platform|software",
        r"data pipeline\w*|ingest\w*|feature store\w*|training data\w*|etl|warehouse|data "
        "processing",
        (
            (
                "Source lineage",
                "One downstream record has an unexpected value. How would you trace it back to the "
                "source version and transformation that produced it?",
            ),
            (
                "Schema drift",
                "A source adds a column and changes the meaning of another. What checks would you "
                "use before accepting the next batch?",
            ),
            (
                "Replay safety",
                "You discover a transformation error after consumers have used a week of data. How "
                "would you backfill and verify the corrected results?",
            ),
            (
                "Freshness",
                "The pipeline succeeds but users see yesterday's data. Where would you measure "
                "freshness and how would you find the first stale stage?",
            ),
        ),
    ),
    (
        r"security|cyber\w*|soc",
        r"alerts?|siem|security monitoring|threat\w*|incident response|detection",
        (
            (
                "Alert triage",
                "Several systems flag related events at different times. What evidence would you "
                "gather before treating them as a single incident?",
            ),
            (
                "Monitoring coverage",
                "An expected event never reaches the monitoring dashboard. How would you "
                "distinguish a collection gap from a rule that did not fire?",
            ),
            (
                "Incident coordination",
                "Two analysts disagree about the severity of a security "
                "alert. How would you decide "
                "whether to escalate and record the decision?",
            ),
            (
                "Control validation",
                "A detection rule produces fewer alerts after a change. "
                "How would you check whether "
                "precision improved or coverage dropped?",
            ),
            (
                "Response readiness",
                "A response drill exposes a gap between the playbook and the team's actions. Which "
                "changes would you test in the next exercise?",
            ),
        ),
    ),
    (
        r"language|linguist\w*|locali[sz]\w*|translat\w*|transcri\w*|speech|multilingual|annotat\w*",
        r"language\w*|audio|translat\w*|phrasing|recordings?|transcripts?|dialect\w*|utterances?|calls?",
        (
            (
                "Meaning",
                "A fluent paraphrase changes the speaker's intent. Which words would you cite to "
                "justify the severity of that change?",
            ),
            (
                "Dialect",
                "A local expression is unfamiliar to another reviewer. How would you distinguish a "
                "valid regional usage from a language error?",
            ),
            (
                "Ambiguity",
                "Two interpretations of the same request are plausible. How would you design an "
                "example that distinguishes them?",
            ),
            (
                "Calibration",
                "Two reviewers assign different scores to the same utterance. How would you refine "
                "the rubric and check that agreement improves on new examples?",
            ),
            (
                "Context",
                "A phrase sounds correct alone but contradicts the previous turn. Which context "
                "should be included in your review?",
            ),
            (
                "Code switching",
                "A speaker switches languages halfway through a request. How would you assess "
                "whether the response preserved the intended meaning?",
            ),
            (
                "Severity",
                "How would you distinguish a minor phrasing issue from a change that would cause "
                "someone to take the wrong action?",
            ),
            (
                "Naturalness",
                "A response is grammatically correct but sounds unnatural. How would you explain "
                "the issue and propose a clearer alternative?",
            ),
            (
                "Consistency",
                "An important term is translated differently across examples. When should you "
                "accept variation and when should you enforce a glossary?",
            ),
            (
                "Quality sampling",
                "Your examples mostly use one dialect. How would you check whether a language "
                "quality score generalizes to other speakers?",
            ),
        ),
    ),
    (
        r"construction|civil|electrical|designer|architect|bim|mechanical|building|structural",
        r"bim|drawing\w*|layout\w*|schematics?|revit|cad|elv|construction|design models?",
        (
            (
                "Drawing consistency",
                "The plan and detail views show different dimensions. How "
                "would you determine which "
                "revision governs and update the affected sheets?",
            ),
            (
                "Model coordination",
                "A layout works in isolation but conflicts with another discipline's model. What "
                "would you check before moving the equipment?",
            ),
            (
                "Standards check",
                "A drawing set uses inconsistent symbols and layers. How would you correct it and "
                "check that exported sheets still communicate the design?",
            ),
            (
                "Field verification",
                "A site measurement conflicts with the coordinated model. Which assumptions would "
                "you revisit before issuing a revision?",
            ),
        ),
    ),
    (
        r"support|customer service|client service|customer success|help.?desk|service desk",
        r"customers?|clients?|merchants?|tickets?|requests?|support|troubleshoot\w*",
        (
            (
                "Case ownership",
                "A customer has explained the issue to two other agents. How would you take over "
                "without making them start again?",
            ),
            (
                "Reproduction",
                "A customer reports a failure you cannot reproduce. Which "
                "details would you ask for "
                "and how would you protect private information?",
            ),
            (
                "Queue priorities",
                "A long-running case and several new urgent tickets compete for attention. How "
                "would you set expectations and assign priority?",
            ),
            (
                "Escalation notes",
                "A specialist returns a ticket for missing information. "
                "What would you include next "
                "time so the investigation can proceed?",
            ),
            (
                "Customer communication",
                "A fix is delayed beyond the promised date. What would you communicate now, and "
                "when would you check back?",
            ),
            (
                "Recurring cases",
                "Several customers ask the same question despite an existing help article. How "
                "would you identify and fix the source of confusion?",
            ),
        ),
    ),
)


def depth_cases(evidence: Evidence):
    role = evidence.role
    tasks = [owned_text(d) for d in evidence.duties]
    groups = []
    for context, signal, items in BANKS:
        if not re.search(r"\b(?:" + context + r")\b", role, re.I):
            continue
        if not any(re.search(r"\b(?:" + signal + r")(?!\w)", t, re.I) for t in [role, *tasks]):
            continue
        if evidence.sells and not re.search(r"\bcustomer success\b", role, re.I):
            continue
        groups.append(items)
    for idx in range(max(map(len, groups), default=0)):
        for items in groups:
            if idx < len(items):
                yield items[idx]
