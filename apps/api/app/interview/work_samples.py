"""Concrete decisions for assignments that otherwise fall back to general work probes."""

import re

from app.interview.role_evidence import Evidence, owned_text


# Each example needs positive evidence in the same duty. Neither a job title
# alone nor tools mentioned in a separate qualification trigger these scenarios.
def sample(label, pattern, *questions):
    return label, re.compile(r"\b(?:" + pattern + r")\b", re.I), questions


SAMPLES = (
    sample(
        "Publishing",
        r"social media|social content|schedule posts?|content calendars?|social channels?",
        "A post needs approval from two teams before a fixed publication date. How would "
        "you schedule drafting, review and a final check?",
        "A scheduled post becomes inaccurate after a product change. How would you find "
        "and update all the affected versions?",
    ),
    sample(
        "Short-form content",
        r"short.form video|reels?|video edits?|carousels?|social posts?",
        "How would you turn a technical explanation into a short video while keeping "
        "the central claim accurate?",
        "Most viewers leave in the first few seconds. How would you test a new opening "
        "without changing the rest of the video?",
    ),
    sample(
        "Editorial review",
        r"edit content|content creation|ai.assisted content|brand voice|copywriting|"
        r"write (?:copy|posts?|articles?)|content marketing",
        "What would you check before publishing a draft that sounds persuasive but "
        "makes an unsupported claim?",
        "How would you revise the same announcement for two audiences while preserving "
        "the brand voice?",
    ),
    sample(
        "Physical packaging",
        r"battery packs?|batter(?:y|ies)|energy storage systems?|enclosure design",
        "A revised enclosure reduces the available space. How would you compare packaging "
        "options and communicate their impact on assembly?",
        "A supplier updates a component drawing. How would you check clearances at the "
        "limits of the specified tolerances?",
    ),
    sample(
        "Funnel diagnosis",
        r"funnels?|product metrics?|activation rate|user retention|drop.off",
        "Signups are steady but fewer users complete their first task. Which events would "
        "you compare to locate the drop and rule out a tracking change?",
        "Activation rose after a redesign, but fewer users returned a week later. "
        "How would you decide whether to keep the change?",
    ),
    sample(
        "Product strategy",
        r"product strategy|product roadmap|product vision|roadmap planning",
        "Two roadmap proposals address the same user problem. What evidence of user impact "
        "and delivery cost would you bring to the prioritization discussion?",
        "An item on the roadmap has a committed date but no clear measure of success. "
        "How would you agree on a measurable outcome with the team?",
    ),
    sample(
        "Support resolution",
        r"support tickets?|customer (?:issues?|complaints?|support|queries)"
        r"|client issues?|resolv\w* (?:queries|complaints)|ticket resolution|escalations?",
        "A customer reports the same problem after a ticket was closed. How would you use "
        "the case history to investigate it and decide when to escalate?",
        "The customer needs an update before the investigation is complete. "
        "What would you tell them, and what would you record in the case notes?",
    ),
    sample(
        "Learning assessment",
        r"learning (?:outcomes?|effectiveness|objectives?|experiences?)"
        r"|courseware|curriculum|instructional design|training modules?",
        "Learners complete the course but struggle with one step on the job. How would "
        "you isolate the gap and test a revised exercise?",
        "How would you turn a stated learning objective into a practical assessment "
        "with consistent scoring across instructors?",
    ),
    sample(
        "Instructional media",
        r"training videos?|multimedia|video lessons?|e.?learning|storyboards?",
        "A recording demonstrates an outdated workflow. Which parts would you reshoot, "
        "and how would you verify the revised sequence before publishing?",
    ),
    sample(
        "Sales outreach",
        r"outbound|cold call\w*|cold emails?|prospecting|lead generation|"
        r"target accounts?|inbound leads?",
        "You have a list of accounts and one afternoon for outreach. What buying signals "
        "would you use to choose the first ten and personalize your opening message?",
        "Two outreach sequences book the same number of calls. How would you compare the "
        "quality of the opportunities they create?",
    ),
    sample(
        "Customer requirements",
        r"gather\w* (?:\w+ ){0,3}requirements|business requirements?"
        r"|requirements (?:analysis|gathering)|user stories|functional specifications?",
        "Two users describe different exceptions to the same business rule. How would "
        "you turn both accounts into examples the delivery team can test?",
        "A stakeholder approves a requirement but rejects the result. Which examples and "
        "acceptance checks would you revisit to find what was missed?",
    ),
    sample(
        "Delivery risk",
        r"project (?:schedules?|timelines?|budgets?|plans?)|project management|"
        r"milestones?|project risks?|critical path|budget\w* and (?:resources?|timelines?)",
        "A milestone is at risk and the budget is fixed. How would you compare "
        "reassigning staff, changing scope and revising the deadline?",
        "Two workstreams report different completion dates for a shared dependency. "
        "What evidence would you use to update the schedule and brief the sponsor?",
    ),
    sample(
        "Inspection",
        r"factory (?:acceptance|witness) test\w*|inspections?|non.?conform\w*|"
        r"manufacturing quality|dimensional checks?|quality of (?:our )?parts",
        "Two inspectors disagree about a measurement near the acceptance limit. "
        "Which specification, instrument and sampling checks would you verify before signoff?",
        "A defect is discovered after part of a batch passed inspection. How would you "
        "identify affected units and document the decision to accept or hold them?",
    ),
    sample(
        "Engineering changes",
        r"bill of materials|m?bom|cad|mcad|schematics?|drawing\w*|"
        r"assemblies|mechanical design|component selection|design revisions?",
        "A component is revised after its drawing is approved. Which connected parts, "
        "specifications and tests must you check before releasing the revision?",
        "The design model and the released drawing disagree on one dimension. "
        "How would you trace the discrepancy and prevent an outdated version being used?",
    ),
    sample(
        "Monitoring",
        r"security monitoring|siem|detection rules?|threat detection|"
        r"security incidents?|security alerts?|incident response",
        "A new alert rule generates hundreds of similar events. Which records would "
        "you check before deciding whether to escalate or adjust the rule?",
        "One source stops sending security events during a shift. How would you identify "
        "the gap, restore coverage and document the impact?",
    ),
    sample(
        "Bottleneck diagnosis",
        r"performance (?:issues?|bottlenecks?|engineering|tuning|tests?|testing)"
        r"|load test\w*|response time|latency|throughput",
        "Response time rises under load. How would you use timings from the client, "
        "application and database to isolate the bottleneck?",
        "The slowest requests improve after tuning, but throughput falls. Which workload "
        "and measurements would you rerun before accepting the result?",
    ),
    sample(
        "Deployment checks",
        r"ci.?cd|release pipelines?|deployment pipelines?|continuous delivery",
        "A change passes the build but fails after deployment. How would you identify "
        "which pipeline stage should have caught the problem?",
        "Two builds from the same revision produce different results. What would you "
        "inspect in the pipeline to make the build reproducible?",
    ),
    sample(
        "Regression coverage",
        r"test automation|automated tests?|test cases?|test strateg\w*|"
        r"regression (?:tests?|testing|suite)|test plans?|defect management",
        "A defect escaped a passing regression suite. How would you determine whether "
        "the gap was in the test data, the assertions or the scenarios covered?",
        "A change touches several workflows shortly before release. Which checks would "
        "you automate first and which would you keep exploratory?",
    ),
    sample(
        "Data validation",
        r"data (?:quality|validation|ingestion|pipelines?|transformations?)|"
        r"etl|elt|warehouse tables?|data integration|reconcil\w* data",
        "The source and destination have the same row count, but the totals differ. "
        "How would you trace the mismatch through each transformation?",
        "An upstream field changes type without notice. How would you protect downstream "
        "consumers while identifying records that need reprocessing?",
    ),
    sample(
        "Model deployment",
        r"model serving|deploy\w* (?:\w+ ){0,4}models?|mlops|"
        r"machine learning pipelines?|model inference",
        "A deployed model receives inputs that differ from the training data. How would "
        "you detect the mismatch and decide whether to revert the release?",
        "Two model versions have similar test scores but different inference costs. "
        "What would you measure under live traffic before choosing one?",
    ),
    sample(
        "Source verification",
        r"retrieval.augmented|rag|semantic search|vector search|"
        r"source.cited|embeddings?|document retrieval",
        "A retrieved passage supports only half of an answer. How would you verify each "
        "claim and handle the parts with no supporting source?",
        "A revised document and an obsolete copy both appear in search results. "
        "How would you make retrieval prefer the correct version and test that behavior?",
    ),
    sample(
        "Incident diagnosis",
        r"production (?:issues?|bugs?|incidents?|support)|debugging|"
        r"troubleshoot\w* (?:\w+ ){0,2}(?:applications?|services?)|root cause analysis",
        "A user reports an intermittent failure after a release. Which logs and recent "
        "changes would you compare to narrow down the cause?",
        "A fix resolves the reported failure. How would you reproduce the original "
        "conditions and verify the fix has no unintended side effects?",
    ),
)
SOFTWARE = {
    "Bottleneck diagnosis",
    "Deployment checks",
    "Regression coverage",
    "Model deployment",
    "Source verification",
    "Incident diagnosis",
    "Data validation",
}


def samples(duty: str, evidence: Evidence):
    text = owned_text(duty)
    for label, pattern, prompts in SAMPLES:
        if not pattern.search(text):
            continue
        if label == "Physical packaging" and not re.search(
            r"\b(?:mechanical|design|manufacturing|packaging|assembl\w*|engineering)\b",
            evidence.role,
            re.I,
        ):
            continue
        if label == "Sales outreach" and not evidence.sells:
            continue
        if label in SOFTWARE and not evidence.builds_software(text):
            continue
        if label in {"Model deployment", "Source verification"} and not evidence.builds_ai(text):
            continue
        if label in {
            "Bottleneck diagnosis",
            "Regression coverage",
            "Incident diagnosis",
        } and not re.search(
            r"\b(?:software|system\w*|web|qa|test automation|load test\w*|"
            r"developer|application\w*|database\w*|server\w*|devops|sre|backend|"
            r"performance test\w*|api\w*|platform|sdet|cloud|automated tests?)\b",
            evidence.role + " " + text,
            re.I,
        ):
            continue
        for prompt in prompts:
            yield label, prompt, 2
