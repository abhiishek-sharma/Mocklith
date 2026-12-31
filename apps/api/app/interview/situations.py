"""Concrete trade-offs tied to actions in a role, independent of employer names."""

import re
from dataclasses import dataclass
from textwrap import shorten

from app.core.config import get_settings
from app.interview.context_cases import CASES
from app.interview.role_evidence import Evidence, owned_text
from app.interview.topic_search import Match, retrieve


@dataclass(frozen=True)
class Situation:
    skill: str
    pattern: re.Pattern
    questions: tuple[str, ...]


def scenario(skill: str, signal: str, *questions: str):
    return Situation(skill, re.compile(r"\b(?:" + signal + r")\b", re.I), questions)


# Narrow signals take precedence over verbs like 'manage' or 'deliver'. A match
# belongs to one duty, never to every question in the interview.
SCENARIOS = (
    scenario(
        "Customer research",
        r"user interviews?|customer interviews?|usability (?:studies|tests?|testing)|"
        r"talk to (?:users|customers)|user research|customer discovery",
        "A customer asks for a feature. What would you ask to uncover the problem behind "
        "that request without suggesting an answer?",
        "Two interviews point in opposite directions. How would you choose whom to "
        "interview next and what evidence would change your conclusion?",
    ),
    scenario(
        "Data integrity",
        r"data entry|record keeping|data accuracy|registration|data validation|"
        r"verify (?:data|records)|validate (?:data|records)",
        "Two records share an identifier but disagree on a required field. How would you "
        "find the authoritative value and preserve a record of the correction?",
        "A batch has already been accepted when you find a repeated entry error. How would "
        "you determine which records need review?",
    ),
    scenario(
        "Performance testing",
        r"performance testing|load testing|load tests?|stress testing|workload models?|"
        r"performance benchmarks?",
        "The average response time meets the target but a small group of users still "
        "experiences delays. Which measurements would reveal the cause?",
        "A test passes with a steady load but fails under a burst of the same total "
        "volume. How would you adapt the workload model?",
    ),
    scenario(
        "Discovery",
        r"discovery|consultative|product demo\w*|demonstrat\w*|prospect\w*|buyers?|customer needs",
        "How would you uncover a pain point the buyer can quantify before you demonstrate "
        "a feature?",
        "Your champion wants a demo for senior decision makers. What would you agree on "
        "beforehand to make the meeting lead to a decision?",
    ),
    scenario(
        "Pipeline review",
        r"pipeline|territor\w*|sales targets?|forecasts?|conversion rates?|crm|hubspot|salesforce",
        "Which opportunity would you remove from this month's forecast even if its value "
        "would put you over target?",
        "Your team creates more opportunities but wins fewer deals. How would you use "
        "stage history to locate the drop?",
    ),
    scenario(
        "Retention",
        r"(?:customer|client|user|partner) (?:adoption|onboarding|relationships?|"
        r"activation)|relationship management|churn|renewal\w*",
        "Which early sign would show that a newly onboarded customer is getting value "
        "rather than simply logging in?",
        "A longstanding customer is considering another provider. What would you "
        "investigate before offering a concession?",
    ),
    scenario(
        "Commercial handoff",
        r"handoff|hand.off|commitments?|purchasing|sales cycle|compelling|closing|"
        r"objection\w*|selling|implementation|contract\w*",
        "A prospect expects a capability the delivery team cannot commit to. How would you "
        "keep the opportunity alive while setting accurate expectations?",
        "Which commitments must be clear to both the buyer and the delivery team before "
        "you close a deal?",
    ),
    scenario(
        "Solution fit",
        r"sales|technical evaluation\w*|objections?|technical stacks?|security reviews?|"
        r"solution selling|product knowledge|product demo\w*",
        "A buyer raises a technical objection outside your expertise. How would you "
        "qualify the concern and involve a specialist without losing momentum?",
        "A prospect needs a proof of concept before agreeing to buy. Which decision "
        "criteria would you negotiate before committing resources?",
    ),
    scenario(
        "Technical analysis",
        r"finite element|design verification|electrical|analog|electronics|control boards?|"
        r"thermal|digital circuits?|load calculations?",
        "Which operating condition would you treat as the worst case, and how would you "
        "verify the design margin?",
        "How would you isolate a failure that appears only after the device has been "
        "operating for several hours?",
    ),
    scenario(
        "Application delivery",
        r"web applications?|full.stack|software development|front.end|backend|"
        r"user interfaces?|react|javascript|typescript|java|python|\.net",
        "A small change works locally but fails with production data. How would you narrow "
        "the problem to data, configuration or code?",
        "Which part of this change would you test in isolation, and which needs a test "
        "across the full request path?",
    ),
    scenario(
        "Project scope",
        r"deliverables?|scope|project (?:management|plan|controls?)|milestones?|programme|"
        r"scheduling|project information",
        "A project sponsor believes a deliverable is in scope, but the delivery team "
        "disagrees. What would you use to settle it?",
        "One supplier changes a milestone. How would you work out which dependent "
        "deliverables need a new commitment?",
    ),
    scenario(
        "Software design",
        r"software (?:design|components?|systems?|architecture)|design patterns?|"
        r"programming|application development|code (?:quality|reviews?)",
        "Which responsibility would you put behind a stable interface to make the next "
        "change safer? Give an example of how you would test that boundary.",
        "How would you decide whether to extend an existing module or introduce a new one?",
    ),
    scenario(
        "Decision support",
        r"pricing|revenue|customers?|recommendations?|market trends|market data|"
        r"product performance|business needs",
        "A customer questions the assumptions behind your recommendation. Which comparison "
        "would you show first to support or revise it?",
        "How would you separate the impact of your recommendation from a seasonal shift in demand?",
    ),
    scenario(
        "Product validation",
        r"prototype\w*|wireframes?|user interviews?|usability|user research|"
        r"product strategy|prioriti[sz]\w*|user feedback|product discovery|user needs",
        "Users request a new feature, but usage data points to a different problem. How "
        "would you resolve the discrepancy?",
        "What would you test with a prototype before asking engineering to build a full version?",
    ),
    scenario(
        "Acceptance",
        r"specs|acceptance criteria|requirements?|test design|test strategy|quality checks?",
        "Which ambiguous requirement would you turn into a measurable pass or fail "
        "condition first? Give a concrete example.",
        "A stakeholder changes the expected outcome just before acceptance testing. How "
        "would you decide which cases need to be rerun?",
    ),
    scenario(
        "Change control",
        r"erp|sap|oracle|configuration|implementation|migrat\w*|process improvement|"
        r"change management",
        "The same change works for one business unit but fails for another. How would you "
        "isolate the difference in configuration or process?",
        "Which records would you reconcile before approving the change, and how would you "
        "recover from a mismatch?",
    ),
    scenario(
        "Negotiation",
        r"pricing discussions?|discounts?|negotiat\w*|contracts?|procurement|purchas\w*",
        "The other side wants a lower price without changing scope. Which terms would you "
        "trade, and which limit would you hold?",
        "A verbal agreement conflicts with the latest written terms. How would you resolve "
        "the discrepancy before signing?",
    ),
    scenario(
        "Account strategy",
        r"account plans?|sales targets?|sales territor\w*|territor\w*|account executives?|"
        r"demos?|discovery calls?|consultative selling|sales funnel",
        "A territory is growing but most revenue comes from one buyer. How would you "
        "prioritize new accounts without neglecting that relationship?",
        "After a successful demo the buyer goes silent. What would you look for in your "
        "discovery notes before following up?",
    ),
    scenario(
        "Customer outcomes",
        r"customer (?:feedback|meetings?|issues?|requests?|complaints?|support|experience|"
        r"service)|client feedback|client meetings?|support tickets?|customer[- ]facing",
        "A customer escalates a problem you cannot reproduce. What evidence would you "
        "collect and what would you promise by the next update?",
        "A customer asks for a solution that seems unlikely to address the underlying "
        "problem. What would you ask to clarify their goal?",
    ),
    scenario(
        "Data access",
        r"data access|data governance|data catalog\w*|data lineage|data privacy|metadata|"
        r"access to data",
        "A team wants to reuse sensitive data for a new purpose. How would you determine "
        "which fields it can access and track that decision?",
        "A report includes a value that looks wrong. How would you trace the field back to "
        "its source and identify other affected consumers?",
    ),
    scenario(
        "Data modelling",
        r"databases?|data models?|sql|postgres\w*|data structures?|schemas?",
        "How would you represent a record that changes over time while keeping historical "
        "reports reproducible?",
        "Two queries return different counts for the same date range. How would you "
        "isolate a join or boundary error?",
    ),
    scenario(
        "AI integration",
        r"generative ai|language models?|llms?|agentic|ai agents?|prompting|rag|tool calling",
        "A response sounds plausible but contradicts its source. How would you isolate the "
        "cause and add a regression case?",
        "How would you decide which model outputs can be accepted automatically and which "
        "require a person to check them?",
    ),
    scenario(
        "Caching",
        r"caching|caches?|redis",
        "A write succeeds but a later read still returns the old value. What ordering of "
        "cache operations could explain that?",
        "How would you keep a burst of cache misses from overwhelming the underlying service?",
    ),
    scenario(
        "Design review",
        r"design reviews?|prototyp\w*|design specifications?|simulat\w*|finite element|"
        r"calculations?",
        "A prototype disagrees with your calculations. Which assumption would you vary "
        "first, and what result would change the design?",
        "What would you bring to a design review to show that a proposed change still "
        "meets its most restrictive requirement?",
    ),
    scenario(
        "Requirements",
        r"requirements?|specifications?|acceptance criteria|constraints?|user stories",
        "A requirement can be interpreted two ways. What concrete acceptance case would "
        "distinguish them before work begins?",
        "Two requirements conflict at the boundary of normal use. How would you "
        "demonstrate the conflict and agree on a priority?",
    ),
    scenario(
        "Operational ownership",
        r"operations?|workflows?|procedures?|process improvement|processes|efficiency",
        "A new step cuts average processing time but increases rework. How would you "
        "locate the cause and decide whether to keep it?",
        "Work is backing up at one handoff. How would you distinguish a capacity issue "
        "from missing information upstream?",
    ),
    scenario(
        "Support triage",
        r"support requests?|service requests?|tickets?|help desk|troubleshoot\w*|"
        r"escalations?|issue resolution",
        "Several reports look related but differ in severity. What evidence would you use "
        "to group them and prioritize the first response?",
        "A workaround restores service but does not explain the failure. How would you "
        "decide when to close the issue?",
    ),
    scenario(
        "Evidence",
        r"research|investigat\w*|analy[sz]\w*|analysis|measur\w*|interpret\w*",
        "Two sources point to opposite conclusions. How would you check whether the "
        "difference comes from sampling or definitions?",
        "What result would contradict your initial explanation, and how would you test for it?",
    ),
    scenario(
        "Decision-making",
        r"present\w*|recommendations?|communicat\w*|advis\w*|document\w*|explain\w*",
        "What evidence would you put first when explaining a disputed recommendation to "
        "the person who must approve it?",
        "A reader acts on an outdated version of your guidance. How would you correct the "
        "decision and prevent a repeat?",
    ),
    scenario(
        "Load testing",
        r"performance test\w*|load test\w*|stress test\w*|throughput|response times?|"
        r"latency|p9[59]",
        "How would you model a realistic peak workload and define a passing latency threshold?",
        "Throughput has flattened but CPU usage is low. How would you distinguish a "
        "bottleneck in the load generator from one in the application?",
        "Median response time is steady while the slowest 1% of requests take twice as "
        "long. Which traces would you compare first?",
    ),
    scenario(
        "Test automation",
        r"test automation|automat\w* tests?|regression|test suites?|test cases?|"
        r"acceptance tests?|playwright|selenium|unit tests?",
        "A test passes in isolation but fails after another test in CI. How would you "
        "identify the shared state?",
        "A bug escaped a green suite. Which regression test would you add and at which layer?",
        "The suite takes too long to run before each merge. How would you split it without "
        "losing coverage of high-risk changes?",
    ),
    scenario(
        "Test design",
        r"tests?|testing|testability|quality assurance|validation|verification|verify|"
        r"quality control",
        "Which boundary condition would your first negative test cover, and what would you "
        "expect to observe?",
        "How would you establish the expected result for a case where the requirements disagree?",
        "An intermittent defect appears just before sign-off. What evidence would make you "
        "block the release?",
    ),
    scenario(
        "Access control",
        r"authentication|authori[sz]ation|iam|permissions?|access controls?|zero trust|"
        r"network segmentation|least privilege",
        "A contractor changes teams. How would you verify that old access was revoked "
        "without breaking the new assignment?",
        "How would you demonstrate that a user cannot access another team's records even "
        "with a valid login?",
        "An exception to the access policy is needed for a week. How would you limit, "
        "record and automatically expire it?",
    ),
    scenario(
        "Security assessment",
        r"security|cyber\w*|threats?|vulnerabilit\w*",
        "Which asset and trust boundary would you examine first, and what evidence would "
        "show the control is effective?",
        "A critical finding cannot be fixed until the next maintenance window. Which "
        "temporary control would you verify and how?",
        "Which residual risk would you escalate, and what evidence would justify accepting "
        "it temporarily?",
    ),
    scenario(
        "Availability",
        r"high availability|uptime|resilien\w*|incidents?|outages?|production support|"
        r"reliability|monitoring|alerts?",
        "An alert fires but the headline health check is green. Which signals would tell "
        "you whether users are affected?",
        "A recovery procedure works in staging. How would you measure recovery time and "
        "potential data loss under realistic conditions?",
    ),
    scenario(
        "Cloud delivery",
        r"containeri[sz]\w*|kubernetes|docker|terraform|cloud (?:infrastructure|"
        r"deployments?|platforms?)|aws|azure|gcp|devops|ci/cd",
        "A new deployment passes its checks, but errors rise under live traffic. What "
        "would trigger rollback and how would you verify recovery?",
        "The production configuration has drifted from the tested environment. How would "
        "you find the difference and prevent it from recurring?",
    ),
    scenario(
        "API contracts",
        r"apis?|restful|webhooks?|microservices?|endpoints?|connectors?",
        "A client times out after the server accepts a request. How would you make a retry safe?",
        "An existing consumer depends on a field you need to change. How would you roll "
        "out the new contract and know when the old one can be removed?",
        "What response should a client receive when one downstream dependency is "
        "unavailable, and why?",
    ),
    scenario(
        "Data pipelines",
        r"pipelines? (?:for data|ingestion)|data pipeline\w*|data platform\w*|etl|"
        r"data warehous\w*|ingestion|streaming data|data quality|data transformation\w*",
        "A source delivers yesterday's data twice. How would you detect the replay and "
        "correct downstream results without losing valid rows?",
        "A source changes a field type midway through a run. How would you contain the "
        "failure and safely backfill affected records?",
        "Consumers report stale data even though every job succeeded. Where would you "
        "measure freshness?",
    ),
    scenario(
        "Reporting",
        r"dashboards?|reports?|reporting|analytics|kpis?|metrics?|power bi|visuali[sz]\w*|"
        r"business intelligence",
        "Two teams use different denominators for the same metric. How would you reconcile "
        "their figures before publishing them?",
        "A stakeholder sees a different total after applying a filter. Which records and "
        "calculation steps would you compare?",
        "A definition changes midway through the quarter. How would you preserve a "
        "meaningful historical comparison?",
    ),
    scenario(
        "Model evaluation",
        r"machine learning|training data|model performance|ml models?|predictive|"
        r"classification|prediction|training models?",
        "A model scores well offline but fails on recent examples. How would you check the "
        "split for leakage or distribution shift?",
        "How would you choose an evaluation metric if a false positive costs ten times as "
        "much as a false negative?",
        "Labels arrive several weeks late. What would you monitor before ground truth is "
        "available?",
    ),
    scenario(
        "Data capture",
        r"data capture|record\w* (?:data|footage|images)|camera\w*|surveying|footage|"
        r"collect\w* data|data collection|annotations?",
        "Part of a batch is incomplete. How would you locate the gap and decide what must "
        "be collected again?",
        "What quality checks would you run before leaving the collection site or closing a batch?",
    ),
    scenario(
        "Commercial discovery",
        r"prospect(?:s|ing)?|(?:qualify|sales|inbound|outbound) leads?|sales cycle|"
        r"sales outreach|new business|customer acquisition|sales territor\w*|buyers?",
        "A prospect agrees to a demo but has no approved budget. What would you ask before "
        "committing more time?",
        "You have a full pipeline and few qualified opportunities. Which signals would you "
        "use to prioritize this week's outreach?",
        "What would you ask a new prospect to quantify the cost of their current process "
        "before pitching a solution?",
    ),
    scenario(
        "Deal strategy",
        r"deals?|objections?|(?:close|closing) sales|sales contracts?|buying|"
        r"decision maker\w*|quota",
        "The main contact supports the proposal but the budget owner is absent. How would "
        "you map the decision process and agree on the next step?",
        "A buyer requests a discount just before signing. How would you decide what to "
        "trade for a price concession?",
        "A verbal agreement stalls in procurement. Which commitments would you verify "
        "before including it in this month's forecast?",
    ),
    scenario(
        "Forecasting",
        r"forecasts?|forecasting|revenue|sales pipeline|conversion\w*|pricing|quotas?|"
        r"profitability",
        "Revenue is below forecast. How would you separate changes in price, volume and "
        "customer mix?",
        "What assumptions would you test before trusting a forecast based on a single "
        "unusually strong month?",
        "A proposed price cut may lift demand. How would you estimate its impact on "
        "revenue and margin?",
    ),
    scenario(
        "Customer adoption",
        r"customer satisfaction|customer relationships?|client relationships?|"
        r"customer onboarding|churn|renewals?|user adoption|customer success",
        "A customer says the result falls short of what was promised. How would you "
        "establish the original expectation and agree on a measurable recovery plan?",
        "A client asks for an urgent exception. How would you establish the impact and "
        "decide what you can commit to?",
        "A customer is satisfied in meetings but usage is falling. What would you "
        "investigate before recommending a change?",
    ),
    scenario(
        "Marketing experiments",
        r"campaign\w*|content marketing|media buying|marketing|seo|advertising|ads|brand awareness",
        "Clicks increase after a campaign change but qualified conversions fall. How would "
        "you identify which audience or message caused the shift?",
        "How would you distinguish customers acquired by the campaign from those who would "
        "have converted anyway?",
    ),
    scenario(
        "Product priorities",
        r"roadmap|product (?:strategy|discovery|vision|requirements)|user research|"
        r"prioriti[sz]\w*|product backlog",
        "A large customer wants a feature that conflicts with repeated feedback from "
        "smaller customers. What evidence would change your priority decision?",
        "What is the cheapest way to test the riskiest assumption before committing a "
        "delivery team?",
    ),
    scenario(
        "Project delivery",
        r"projects?|milestones?|schedules?|scheduling|dependencies|timelines?|budgets?|"
        r"deadlines?|deliverables?",
        "A dependency slips by two weeks. How would you identify the critical path and "
        "propose a revised milestone?",
        "A late scope change leaves the budget unchanged. What would you re-estimate "
        "before agreeing to a new commitment?",
        "Two workstreams need the same specialist at the same time. How would you sequence "
        "the work and communicate the impact?",
    ),
    scenario(
        "Financial controls",
        r"financial\w*|accounting|invoices?|payments?|ledger|billing|reconcil\w*|payroll|"
        r"cash flow|taxation",
        "A total matches the ledger but includes a duplicate entry and an offsetting "
        "omission. How would you detect both?",
        "A correction arrives after period close. How would you trace and document the "
        "adjustment so it can be independently reviewed?",
    ),
    scenario(
        "Compliance",
        r"compliance|standards?|regulat\w*|policies|internal controls?|audits?|gmp|safety",
        "An audit sample lacks documentation for a required check. How would you establish "
        "whether the check was missed or just recorded incorrectly?",
        "A procedure changes while work is underway. How would you identify affected items "
        "and verify that the new requirement was met?",
    ),
    scenario(
        "Physical design",
        r"hardware|electrical|circuits?|mechanical|assembly|material properties|manufactur\w*|"
        r"tolerances?|engineering design",
        "A prototype passes nominal tests but fails at the edge of its operating range. "
        "Which tolerances would you investigate first?",
        "A specified component becomes unavailable. How would you qualify a replacement "
        "before approving the design change?",
        "Your calculations disagree with measurements from a prototype. How would you "
        "separate model assumptions from measurement error?",
    ),
    scenario(
        "Drawings and construction",
        r"bim|cad|revit|technical drawings?|civil|structural|site inspections?|construction|"
        r"site layouts?",
        "The site conditions differ from the approved drawing. How would you document the "
        "discrepancy and obtain agreement before work proceeds?",
        "Two disciplines have issued conflicting revisions. How would you establish which "
        "version is approved and who needs the correction?",
    ),
    scenario(
        "Embedded systems",
        r"firmware|embedded|real.time operating|microcontroller\w*|rtos|device drivers?",
        "A fault appears only on the target hardware under sustained load. How would you "
        "capture evidence without disturbing the timing?",
        "How would you test whether a missed deadline comes from scheduling delays, I/O or "
        "the implementation itself?",
    ),
    scenario(
        "Technical design",
        r"software (?:architecture|design|development)|web applications?|"
        r"scalable (?:services|apis|applications)|back.end|backend|coding|code reviews?|"
        r"refactor\w*",
        "How would you isolate a regression that only affects a small subset of requests "
        "after a change?",
        "A release must support both old and new versions at once. What would you test "
        "before switching the remaining users?",
    ),
    scenario(
        "Interfaces",
        r"integrat\w*|interfaces?|compatibility|interoperab\w*",
        "One part of the system changes independently. How would you detect a broken "
        "interface before the combined system goes live?",
        "Both components pass their individual checks but fail together. Which assumptions "
        "at the boundary would you test?",
    ),
    scenario(
        "Hiring",
        r"recruit\w*|hiring|talent acquisition|applicants?|candidates?|interviewing",
        "Qualified candidates consistently drop out at the same step. How would you "
        "identify the cause and test a change?",
        "Two interviewers disagree about a candidate. What evidence would you use to "
        "resolve the difference against the role requirements?",
    ),
    scenario(
        "Leadership",
        r"coach\w*|mentor\w*|team leadership|direct reports?|supervis\w*|"
        r"train(?:ing)? (?:staff|employees|teams?)",
        "A capable teammate repeatedly misses a quality standard. How would you diagnose "
        "the gap and measure progress after coaching?",
        "How would you delegate a high-risk part of this work while keeping clear "
        "accountability for the outcome?",
    ),
    scenario(
        "Coordination",
        r"collaborat\w*|partner\w*|team members?|stakeholders?|liais\w*|cross.functional|"
        r"coordinat\w*",
        "Two teams disagree on acceptance criteria. How would you turn that disagreement "
        "into a concrete decision before the handoff?",
        "A stakeholder raises a new constraint after work has begun. How would you "
        "establish what must change and who can approve it?",
    ),
)


_SALES = {
    "Discovery",
    "Pipeline review",
    "Commercial discovery",
    "Deal strategy",
    "Account strategy",
    "Commercial handoff",
    "Solution fit",
}
_BUILD = {
    "Application delivery",
    "Software design",
    "API contracts",
    "AI integration",
    "Technical design",
    "Test automation",
    "Cloud delivery",
    "Embedded systems",
    "Data pipelines",
    "Load testing",
    "Security assessment",
    "Access control",
}


# Match on the candidate's own task, then prefer specific decisions over broad
# verbs. Do not infer an extra discipline solely from a reference to its users.
_BROAD = {
    "Coordination",
    "Evidence",
    "Decision-making",
    "Operational ownership",
    "Customer outcomes",
    "Requirements",
    "Project delivery",
    "Test design",
    "Interfaces",
}
_SERVICE = re.compile(
    r"\b(?:support|customer success|client service|customer service|account manager)\b", re.I
)
_TECH_SECURITY = re.compile(
    r"\b(?:cyber\w*|infosec|information security|cloud security|network security|"
    r"software|application security|data security|systems security|security engineer|"
    r"identity|iam|vulnerabilit\w*|security controls?)\b",
    re.I,
)


def contextual_cases(duty: str, evidence: Evidence, matches: dict[str, Match] | None = None):
    scope = owned_text(duty)
    for case in CASES:
        match = matches.get(case.skill) if matches else None
        if not match and not case.pattern.search(scope):
            continue
        if not (
            case.context.search(evidence.role)
            or case.context.search(scope)
            or (match and match.family and (match.hits >= 2 or match.semantic >= 0.5))
        ):
            continue
        if (
            case.skill == "Evidence and reconciliation"
            and re.search(
                r"\b(?:qa|test|software|developers?|sales|account manager)\b", evidence.role, re.I
            )
            and not re.search(r"\b(?:reconcil\w*|ledger|accounting)\b", scope, re.I)
        ):
            continue
        if (
            case.skill in {"Prospect engagement", "Account growth", "Partnership development"}
            and not evidence.sells
            and not _SERVICE.search(evidence.role)
        ):
            continue
        if case.skill == "Lead qualification" and not evidence.sells:
            continue
        if case.skill == "Analysis validation" and evidence.sells:
            continue
        if case.skill in {
            "Feature delivery",
            "Code review",
            "Interface evolution",
            "Service performance",
            "Defect investigation",
            "Team handoff",
            "Service reliability",
            "System integration",
        } and not evidence.builds_software(scope):
            continue
        if case.skill == "Process discovery" and re.search(
            r"\b(?:tests?|test|testing|qa|sdet)\b", evidence.role, re.I
        ):
            continue
        yield case


def situations(duty: str, evidence: Evidence, matches: dict[str, Match] | None = None):
    scope = owned_text(duty)
    sales = evidence.sells
    for item in SCENARIOS:
        if not (matches and item.skill in matches) and not item.pattern.search(scope):
            continue
        if (
            item.skill == "Design review"
            and re.search(
                r"\b(?:ux|ui|product manager|product designer|curriculum|instructional|content)\b",
                evidence.role,
                re.I,
            )
            and not re.search(r"\b(?:physical|mechanical|industrial|electrical)\b", scope, re.I)
        ):
            continue
        if (
            item.skill == "Marketing experiments"
            and re.search(r"\b(?:collaborat\w*|partner|work with|coordinate with)\b", duty, re.I)
            and not re.search(
                r"\b(?:campaigns?|advertising|acquisition|conversion|seo)\b", scope, re.I
            )
        ):
            continue
        if (
            item.skill == "Reporting"
            and re.search(
                r"\b(?:cyber\w*|security|load test\w*|performance test\w*|performance engineer)\b",
                evidence.role,
                re.I,
            )
            and not re.search(r"\b(?:kpis?|dashboards?|business intelligence)\b", scope, re.I)
        ):
            continue
        if item.skill == "Data modelling" and not re.search(
            r"\b(?:design|model|modeling|modelling|develop|implement|build|maintain|"
            r"architect|schema|database|data structure)\w*\b",
            scope,
            re.I,
        ):
            continue
        if (
            item.skill == "Customer outcomes"
            and not _SERVICE.search(evidence.role + " " + scope)
            and not (
                matches
                and item.skill in matches
                and re.search(
                    r"\b(?:customer|client|user)\b.{0,32}\b(?:resolution|complaints?|escalat\w*|issues?)\b",
                    scope,
                    re.I,
                )
            )
        ):
            continue
        if item.skill == "Reporting" and re.search(
            r"\b(?:direct reports?|bug reports?|test (?:summary )?reports?|reporting to|"
            r"incident reports?)\b",
            scope,
            re.I,
        ):
            continue
        if (
            item.skill == "Security assessment"
            and not _TECH_SECURITY.search(evidence.role + " " + scope)
            and not (
                matches
                and item.skill in matches
                and re.search(
                    r"\b(?:threat model\w*|trust boundar\w*|attack surface)\b", scope, re.I
                )
            )
        ):
            continue
        if (
            item.skill == "Financial controls"
            and re.search(
                r"\b(?:engineer|software|developer|tester|qa|programmer)\b", evidence.role, re.I
            )
            and not re.search(r"\b(?:reconcil\w*|ledger|accounting|billing)\b", scope, re.I)
        ):
            continue
        if item.skill == "Physical design" and re.search(
            r"\b(?:procure|purchase|inventory|asset management)\b", scope, re.I
        ):
            continue
        if item.skill == "Change control" and not re.search(
            r"\b(?:erp|sap|oracle|change management|configuration|migrat\w*|"
            r"implementation consultant|rollout)\b",
            scope + " " + evidence.role,
            re.I,
        ):
            continue
        if item.skill in _SALES and not sales:
            continue
        if item.skill in _BUILD and not evidence.builds_software(scope):
            continue
        # A named cloud data product is not evidence of deployment ownership.
        if (
            item.skill == "Cloud delivery"
            and re.search(
                r"\b(?:data pipelines?|data warehouse|etl|elt|databricks|data factory|redshift|"
                r"bigquery|data ingestion)\b",
                scope,
                re.I,
            )
            and not re.search(
                r"\b(?:deploy\w*|infrastructure|provision\w*|terraform|ci/cd)\b", scope, re.I
            )
        ):
            continue
        if item.skill == "AI integration" and not evidence.builds_ai(scope):
            continue
        if item.skill == "Retention" and re.search(r"employee|recruit|talent", scope, re.I):
            continue
        if item.skill == "Marketing experiments" and sales:
            continue
        if (
            item.skill == "Decision support"
            and not (matches and item.skill in matches and matches[item.skill].family)
            and not re.search(
                r"\b(?:analyst|analysis|product manager|consultant|pricing|revenue)\b",
                evidence.role + " " + scope,
                re.I,
            )
        ):
            continue
        if (
            item.skill == "Product validation"
            and "prototype" in scope.lower()
            and not re.search(
                r"\b(?:ux|user|product design|product manager|software|frontend)\b",
                evidence.role + " " + scope,
                re.I,
            )
        ):
            continue
        yield item


# These scenarios assume ownership of an additional decision. Require affirmative
# evidence for that decision even when the topic name matches the assignment.
_NEEDS = {
    "Data modelling": (
        r"tables?|schemas?|model\w* (?:data|records?)|data model\w*|"
        r"dimension\w* (?:tables?|schema\w*)|historical records?|warehouse|keys?|"
        r"entity relationships?|database\w*"
    ),
    "Embedded systems": (
        r"firmware|embedded|controllers?|rtos|microcontroller\w*|hardware|device drivers?|"
        r"operating systems?"
    ),
    "Model evaluation": (
        r"ml|ai|predict\w*|train\w*|inference|learning|model (?:output|quality|performance|"
        r"accuracy|drift|evaluation)|llms?|classif\w*|hallucination\w*|model validation"
    ),
    "Model validation": (
        r"learning|predict\w*|drift|leakage|train\w*|label\w*|inference|ml|ai|statistic\w*|"
        r"validation split\w*|predictive models?"
    ),
    "Technical direction": (
        r"architect\w*|technical (?:roadmap|direction|strategy|design|standards?)|"
        r"technology choices?|design decisions?|engineering (?:standards?|teams?)"
    ),
    "Customer research": (
        r"research|interviews?|usab\w*|survey\w*|discovery|pain points?|user (?:studies|"
        r"observ\w*)|customer (?:needs?|feedback)"
    ),
    "Product priorities": (
        r"roadmap\w*|prioriti[sz]\w*|backlog|feature requests?|product (?:strategy|"
        r"discovery|vision|requirements)"
    ),
    "Customer adoption": (
        r"clients?|customers?|accounts?|adoption|onboard\w*|success criteria|usage|"
        r"retention|churn"
    ),
    "Retention": (
        r"churn|renew\w*|retain\w*|retention|customer (?:onboard\w*|relationships?|"
        r"adoption)"
    ),
    "Technical analysis": (
        r"mechanical|stress\w*|physical|thermal|pressures?|electrical|"
        r"operating conditions?|forces?|energy|loads?|simulation\w*|calculations?|"
        r"engineering analysis"
    ),
    "Performance testing": (
        r"test\w*|latency|response times?|benchmarks?|load generation|concurren\w*|"
        r"percentiles?|workload\w*|throughput"
    ),
    "Product validation": (
        r"experiment\w*|features?|usage|prototype\w*|hypothes\w*|user (?:research|feedback|"
        r"behavior|testing)|usability|validat\w*"
    ),
    "AI integration": (
        r"retrieval|vector\w*|embeddings?|grounding|llms?|language models?|rag|ai|prompts?|"
        r"chatbots?|generat\w* (?:models?|answers?|responses?)"
    ),
    "Software design": (
        r"software|modules?|abstraction\w*|code|libraries|programming|services?|"
        r"microservices?|api\w*|refactor\w*|business logic|object.oriented"
    ),
    "Application delivery": (
        r"deploy\w*|releases?|environment\w*|rollbacks?|roll.?outs?|builds|production|"
        r"ci.?cd"
    ),
    "Cloud delivery": (
        r"deploy\w*|provision\w*|releases?|ci.?cd|rollout\w*|infrastructure|terraform|iac|"
        r"orchestrat\w*"
    ),
    "Access control": (
        r"access|iam|roles?|permissions?|privilege\w*|entitlement\w*|authori[sz]\w*|rbac|"
        r"identity"
    ),
    "Data access": (
        r"permissions?|privacy|sensitive|restricted|personal data|confidential\w*|pii|"
        r"data (?:access|governance|protection|sharing)"
    ),
    "Decision analysis": (
        r"metrics?|segments?|cohorts?|trends?|data analysis|mix|aggregate\w*|kpis?|"
        r"populations?|analytics"
    ),
    "Process handoff": (
        r"documentation|training|guides?|procedures?|instructions?|knowledge transfer|"
        r"hand.?offs?|operators?|sops?"
    ),
    "Service reliability": (
        r"reliability|resilien\w*|timeouts?|retr(?:y|ies)|downstream|dependencies|"
        r"failure\w*|outages?|stability|incidents?|uptime|fault\w*"
    ),
    "System integration": (
        r"(?:external|two|multiple|distributed|different|downstream|upstream|"
        r"across) systems?|sync\w*|messag\w*|transactions?|integrat\w*|events?|"
        r"interoperability"
    ),
    "Security review": (
        r"vendor\w*|supplier\w*|third.party|external access|contractor\w*|temporary access|"
        r"privileged access"
    ),
    "Site coordination": (
        r"site\w*|discipline\w*|clash\w*|construction|bim|layouts?|install\w*|"
        r"contractor\w*"
    ),
    "Partnership development": (
        r"alliances?|partnerships?|referrals?|resellers?|channel\w*|partner (?:program|"
        r"networks?|sales|revenue|leads?)"
    ),
    "Project scope": r"scope|deliverables?|charter|baseline|statement of work|sow",
    "Marketing experiments": (
        r"campaigns?|advertis\w*|acquisition|conversions?|seo|a/b|growth experiments?"
    ),
    "Team handoff": r"hand.?offs?|dependenc\w*|unblock\w*|blockers?|downstream|dependent|hand over",
    "Reporting": r"reports?|dashboards?|reporting|kpis?|denominator\w*|visuali[zs]\w*",
    "Acceptance": (
        r"acceptance|sign.?off|requirements?|criteria|specifications?|stories|"
        r"pass conditions?|testable"
    ),
    "Design coordination": (
        r"suppliers?|vendors?|substitut\w*|replacements?|discipline\w*|revisions?|"
        r"contractors?|interfaces?|component\w*"
    ),
    "Legal review": (
        r"legal|contracts?|agreements?|clauses?|contractual|liabilit\w*|litigation|law\w*"
    ),
    "Code review": (
        r"review\w*|merge\w*|refactor\w*|maintainab\w*|quality of code|code quality|"
        r"approv\w* (?:a |the )?(?:pull|merge) requests?"
    ),
}
_DECISION = {k: re.compile(r"\b(?:" + v + r")\b", re.I) for k, v in _NEEDS.items()}


_IMPLEMENTATION_TOPICS = {
    "Model evaluation",
    "Model validation",
    "Software design",
    "Technical design",
    "Technical direction",
    "Feature delivery",
    "Interface evolution",
    "Interfaces",
    "API contracts",
    "Service performance",
    "Caching",
    "AI integration",
    "Data modelling",
    "Data pipelines",
    "Service reliability",
    "System integration",
    "Code review",
    "Cloud delivery",
    "Application delivery",
    "Embedded systems",
    "Test automation",
}


def applicable(skill, scope, evidence):
    if (
        skill == "Hiring"
        and not re.search(
            r"\b(?:recruiters?|talent acquisition|human resources|staffing|hiring manager)\b",
            evidence.role,
            re.I,
        )
        and not re.search(
            r"\b(?:screen|assess|interview|sourc|hir|shortlist|evaluat|select|recruit)"
            r"(?:e|s|ed|es|d|ing)?"
            r"\b.{0,28}\b(?:applicants?|candidates?|new hires?|team members?|employees?)\b|"
            r"\b(?:conduct|manage|lead|improve|own)\w* .{0,26}"
            r"(?:interviews?|hiring process|recruitment)\b",
            scope,
            re.I,
        )
    ):
        return False
    if skill == "Capacity and continuity" and not re.search(
        r"\b(?:data cent(?:er|re)s?|building services|facilit\w*|hvac|"
        r"loads?|outages?|redundancy|capacity|power distribution|water systems?)\b",
        evidence.role + " " + scope,
        re.I,
    ):
        return False
    if (
        skill in {"Reporting", "Process discovery", "Analysis validation"}
        and re.search(
            r"\b(?:social media|editorial|copywriter|content creator|video editor)\b",
            evidence.role,
            re.I,
        )
        and not re.search(
            r"\b(?:dashboards?|analytics|metrics?|kpis?|reporting|measure|analyse|analyze)\b",
            scope,
            re.I,
        )
    ):
        return False
    if skill == "Design review" and not re.search(
        r"\b(?:physical|design|prototype\w*|computations?|mechanical|electrical|materials?|"
        r"manufactur\w*|circuit\w*|thermal|structural|mechanics?|assembl\w*)\b",
        scope + " " + evidence.role,
        re.I,
    ):
        return False
    if skill in {"Team development", "Leadership"} and not re.search(
        r"\b(?:mentor\w*|coaching|coach|direct reports?|develop(?:ing)? (?:staff|people|talent)|"
        r"staff development|team development|people management|performance reviews?|supervis\w*|"
        r"manage (?:a |the )?team|train(?:ing)? (?:employees?|staff|members?|engineers?))\b",
        scope,
        re.I,
    ):
        return False
    if skill == "Commercial handoff" and not re.search(
        r"\b(?:hand.?off\w*|onboarding|account transfer|customer success|delivery|"
        r"commitments?|implementation|promises?|contracts?|expectations?)\b",
        scope,
        re.I,
    ):
        return False
    if (
        skill in {"Data capture", "Access control", "Security controls"}
        and re.search(
            r"\b(?:building|architectural|bim|cctv|elv|physical security|construction|avit)\b",
            evidence.role + " " + scope,
            re.I,
        )
        and not re.search(
            r"\b(?:cyber\w*|iam|roles?|rbac|privileges?|data ingest\w*)\b", scope, re.I
        )
    ):
        return False
    if (
        skill in {"Feature delivery", "Service performance", "Software design"}
        and re.search(
            r"\b(?:firmware|microcontrollers?|embedded|rtos|autosar)\b", evidence.role, re.I
        )
        and not re.search(r"\b(?:web|requests?|backend|api\w*|microservices?)\b", scope, re.I)
    ):
        return False
    if (
        skill in {"Analysis validation", "Process discovery", "Code review"}
        and re.search(
            r"\b(?:status report\w*|reporting on (?:the )?status|event.driven|"
            r"production deployment|"
            r"highly available)\b",
            scope,
            re.I,
        )
        and not re.search(r"\b(?:pull requests?|query results?|process mapping)\b", scope, re.I)
    ):
        return False
    if skill in _DECISION and not _DECISION[skill].search(scope):
        return False
    if skill in {"Performance testing", "Load testing", "Test automation"} and not re.search(
        r"\b(?:tests?|test\w*|benchmark\w*|qa|sdet|load simulation|concurrent users?)\b",
        scope + " " + evidence.role,
        re.I,
    ):
        return False
    if skill in _IMPLEMENTATION_TOPICS and not evidence.builds_software(scope):
        return False
    if skill in {"Embedded systems", "Device reliability"} and not re.search(
        r"\b(?:firmware|embedded|microcontroller\w*|rtos|hardware engineer|hardware developer|"
        r"electronics|hardware test\w*|embedded software|device drivers?|power cycles?)\b",
        scope + " " + evidence.role,
        re.I,
    ):
        return False
    if (
        skill == "Project delivery"
        and re.search(
            r"\b(?:service|downstream|software|runtime|module|upstream|package) dependenc\w*\b"
            r"|\b(?:retries|retry|latency|timeouts?)\b",
            scope,
            re.I,
        )
        and not re.search(r"\b(?:project|schedule|milestone\w*|timelines?)\b", scope, re.I)
    ):
        return False
    if skill == "Technical design" and not re.search(
        r"\b(?:regression\w*|compatibility|configurations?|versions?|platforms?|debug\w*|troubleshoot\w*)\b",
        scope,
        re.I,
    ):
        return False
    if (
        skill
        in {
            "Customer adoption",
            "Customer outcomes",
            "Customer research",
            "Retention",
            "Account growth",
            "Product priorities",
            "Forecasting",
        }
        and re.search(
            r"\b(?:collaborat\w*|partner\w*|(?:work|coordinate)(?:ing)? (?:closely )?with)\b",
            scope,
            re.I,
        )
        and not re.search(
            r"\b(?:churn|complaints?|renewals?|escalat\w*|onboard\w*|interview\w*|research|"
            r"adoption|issues?|roadmap|backlog|forecasts?|revenue|target\w*)\b",
            scope,
            re.I,
        )
    ):
        return False
    if evidence.sells and skill in {
        "Decision analysis",
        "Evidence review",
        "Model validation",
        "Record handling",
        "Data capture",
        "Data integrity",
        "Delivery planning",
    }:
        return False
    if skill == "Account growth" and not re.search(
        r"\b(?:accounts?|client\w*|customers?|expansion|upsell\w*|renewals?|adoption)\b",
        scope,
        re.I,
    ):
        return False
    return not (
        skill in {"Project scope", "Project dependencies", "Delivery planning"}
        and re.search(r"\b(?:software|developer|programmer)\b", evidence.role, re.I)
        and not re.search(
            r"\b(?:milestones?|schedule|budget|timeline|deliverables?|staffing)\b", scope, re.I
        )
    )


def choices(duty: str, evidence: Evidence):
    """Yield the decisions this duty can support, strongest first on equal priority."""
    active = get_settings().mocklith_topic_search
    scope = owned_text(duty)
    matches = retrieve(evidence.role, scope) if active else {}
    best = max((m.value for m in matches.values()), default=0)
    supported = {
        k: m
        for k, m in matches.items()
        if m.value >= max(7.5, best * 0.78) and (m.family or (m.hits >= 3 and m.value >= 11))
    }
    eligible = []
    for case in contextual_cases(duty, evidence, supported):
        eligible.append((case, 3))
    for item in situations(duty, evidence, supported):
        eligible.append((item, 1 if item.skill in _BROAD else 2))
    if active:
        eligible.sort(
            key=lambda pair: -supported[pair[0].skill].value if pair[0].skill in supported else 0
        )
    for item, strength in eligible:
        if active and not applicable(item.skill, scope, evidence):
            continue
        if item.skill in supported:
            strength = 3
        for question in item.questions:
            yield (item.skill, question, strength)


def frame(duty: str, prompt: str, kind: str, cycle: int) -> str:
    """Anchor once in the exact assignment, then vary the question around it."""
    task = shorten(duty, width=150, placeholder="…")
    if kind in ("managerial", "hr", "behavioral"):
        return f"Think of a time you handled a similar responsibility to “{task}” {prompt}"
    if kind == "system_design":
        return f"Consider a system supporting this workflow: “{task}” {prompt}"
    if (
        cycle
        and not re.search(r"^(?:\w+ (?:and|of|for) |lead (?:engineer|technician))", task, re.I)
        and re.match(
            r"^(?:build|create|identify|coordinate|maintain|conduct|work|train|define|write|manage|"
            r"deliver|design|inspect|implement|evaluate|analy[sz]e|support|review|test|operate|"
            r"prepare|provide|translate|develop|advise|improve|negotiate|drive|lead|validate|run)\b",
            task,
            re.I,
        )
    ):
        goal = re.split(r";|, (?:and |including )| such as | including ", task)[0].rstrip(".,: ")
        if not goal.endswith("…") and len(goal.split()) >= 3:
            verb = goal[0].lower() + goal[1:]
            if cycle % 2:
                return f"You need to {verb}. {prompt}"
            return f"Your assignment is to {verb}. {prompt}"
    return f"“{task}”\n{prompt}"
