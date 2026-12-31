"""Role-sensitive scenario choices. Both the role context and a duty must match."""

import re
from dataclasses import dataclass


@dataclass(frozen=True)
class Case:
    skill: str
    context: re.Pattern
    pattern: re.Pattern
    questions: tuple[str, ...]


def case(skill: str, context: str, duty: str, *questions: str):
    def words(pattern):
        return re.compile(r"\b(?:" + pattern + r")\b", re.I)

    return Case(skill, words(context), words(duty), questions)


# Context may come from the job title or from the same assignment. A term in
# another bullet does not turn a company-wide duty into specialist work.
SOFTWARE = (
    r"software|developer|full.stack|back.end|backend|frontend|platform engineer|"
    r"programmer|sre|devops|apis?|microservices?"
)
DELIVERY = (
    r"project (?:manager|lead|management|controls?|coordinator|director)|"
    r"program(?:me)? manager|delivery manager|"
    r"implementation manager|pmo|workstreams?"
)
COMMERCIAL = (
    r"sales|account executive|business development|sales development|partnerships?|"
    r"account manager|prospect(?:s|ing)?"
)
ENGINEERING = (
    r"electrical|mechanical|structural|physical design|manufactur\w*|hardware|civil|"
    r"electronics?|construction|architectural|bim"
)
SECURITY = (
    r"cyber\w*|security|risk management|it governance|compliance|infosec|information assurance"
)
TESTING = (
    r"quality assurance|qa|sdet|test(?:ing)? (?:engineer|analyst|automation|lead|manager)|"
    r"tester|software testing"
)


CASES = (
    case(
        "Learning design",
        r"curriculum|instructional|learning design|courseware|education|training content",
        r"lessons?|e.?learning|courses?|learning|assessments?|curricul\w*|content|training",
        "What task should a learner perform independently after the lesson, and how "
        "would you assess it without relying on recall of the example?",
        "Learners pass the quiz but struggle to apply the skill at work. What would "
        "you change about practice activities and feedback?",
        "How would you adapt the material for experienced learners without letting "
        "beginners skip a prerequisite they need?",
    ),
    case(
        "Content review",
        r"curriculum|instructional|learning design|courseware|technical writer|education",
        r"experts?|smes?|technical|material|writing|content|review|publish\w*|document\w*",
        "Two subject experts disagree about a step in a worked example. What would "
        "you verify before publishing it and how would you document the decision?",
        "A product change invalidates a step in a lesson. How would you find the "
        "affected exercises, examples and assessments before the next release?",
    ),
    case(
        "Detection coverage",
        r"cyber\w*|security|incident response|threat detection",
        r"detection|coverage|threats?|visibility|telemetry|incidents?|monitoring|alerts?",
        "A detection is enabled but produces no alerts. How would you check that "
        "the necessary events are actually collected and evaluated?",
        "A new rule catches more suspicious activity but doubles false alarms. "
        "How would you test a change without losing coverage?",
    ),
    case(
        "Lead qualification",
        COMMERCIAL,
        r"research|prospect\w*|qualified leads?|lead qualification|ideal customer|target accounts?",
        "A company fits your target profile but shows no buying signal. Which "
        "evidence would justify reaching out now rather than continuing to nurture it?",
        "A contact agrees to a meeting but cannot explain who owns the budget. "
        "What would you verify before handing the conversation to the sales team?",
    ),
    case(
        "Defect investigation",
        SOFTWARE + "|" + TESTING,
        r"bugs?|defect\w*|debug\w*|root.cause|triag\w*|production issues?|patches|troubleshoot\w*",
        "A user can trigger the defect consistently, but it never occurs in your test "
        "environment. Which inputs and environment differences would you capture first?",
        "A patch fixes the reported case but breaks an older workflow. How would you "
        "isolate the change and decide whether to roll it back?",
        "Two releases could have introduced the regression. How would you narrow the "
        "search and turn the failing case into a repeatable test?",
    ),
    case(
        "Release evidence",
        TESTING,
        r"test\w*|coverage|releases?|defects?|quality|automation|sprints?",
        "The suite passes, but a high-risk workflow changed after the last run. Which "
        "tests would you rerun before recommending a release?",
        "The pass rate rose after several failing cases were quarantined. How would you "
        "report the remaining risk to the release owner?",
        "A check is expensive to automate and rarely fails. How would you weigh the impact "
        "of a missed defect against maintenance cost?",
    ),
    case(
        "Traceability",
        TESTING,
        r"scenarios?|test (?:plan\w*|cases?|design|execut\w*|reports?|data)|requirements?|"
        r"coverage|validation",
        "A requirement changes halfway through the sprint. How would you identify which "
        "cases, expected results and test data must change?",
        "Two testers interpret a boundary value differently. How would you agree on the "
        "expected result and document the missing rule?",
    ),
    case(
        "Code review",
        SOFTWARE,
        r"code(?:base)?|pull requests?|reviews?|refactor\w*|maintainab\w*|technical debt|"
        r"software quality",
        "A pull request fixes a bug and rewrites a shared module. What would you ask the "
        "author to separate, and what test would protect the original behavior?",
        "Several services have copied the same logic but now handle one edge case "
        "differently. How would you decide whether to extract a shared library?",
    ),
    case(
        "Service performance",
        SOFTWARE,
        r"bottlenecks?|optim\w*|performance|scal\w*|latency|throughput|profil\w*|efficiency",
        "Latency doubles at peak traffic even though CPU use stays flat. What would you "
        "measure to distinguish queued requests from slow dependencies?",
        "A proposed optimization improves median latency but slows the largest requests. "
        "Which workload and percentile would determine whether to ship it?",
    ),
    case(
        "Feature delivery",
        SOFTWARE,
        r"build|develop\w*|implement\w*|features?|application\w*|web services?|design|"
        r"coding|codebase|systems?",
        "You need to change behavior that existing users depend on. How would you roll it "
        "out gradually and detect regressions before expanding access?",
        "A feature works for one request at a time but fails when two users submit changes "
        "together. How would you reproduce and fix the race?",
    ),
    case(
        "Interface evolution",
        r"integration engineer|apis?|backend|back.end|platform engineer|distributed systems",
        r"integrat\w*|interfaces?|contracts?|connectors?|apis?|backend|services?|"
        r"microservices?|distributed",
        "An upstream service adds an unfamiliar value to a field you validate. How would "
        "you keep older clients working without silently dropping data?",
        "One integration returns partial results instead of an error. What contract would "
        "let callers distinguish incomplete data from an empty result?",
    ),
    case(
        "Device reliability",
        r"embedded|firmware|microcontroller\w*|device driver\w*|hardware|real.time|rtos",
        r"drivers?|devices?|interfaces?|embedded|firmware|hardware|testing|debug\w*|"
        r"diagnos\w*|interrupts?",
        "A device occasionally fails after a power cycle and recovers when restarted. How "
        "would you capture the sequence of events without changing its timing?",
        "A component works on one hardware revision but fails on another. Which interface "
        "assumptions would you check before changing the implementation?",
    ),
    case(
        "Security controls",
        SECURITY,
        r"controls?|risk\w*|frameworks?|audit\w*|polic\w*|procedures?|compliance|standards?|"
        r"assurance|governance|reviews?",
        "An audit finds a documented control with no evidence that it operated last month. "
        "What would you sample to assess the exposure and verify remediation?",
        "Two frameworks require similar controls but ask for different evidence. How would "
        "you map the requirements and expose gaps in coverage?",
        "A team requests a temporary exception to a security policy. What compensating "
        "control, expiry condition and owner would you require?",
    ),
    case(
        "Security review",
        SECURITY,
        r"access|third.party|vendors?|suppliers?|supply chain|data handling",
        "A supplier needs production access for a short support window. What evidence "
        "would you require before granting access and after it ends?",
        "A critical finding cannot be fixed before release. How would you assess exposure "
        "and decide whether a temporary mitigation is sufficient?",
    ),
    case(
        "Capacity and continuity",
        r"facilities|building services|mechanical|electrical|data cent(?:er|"
        r"re)s?|power systems?",
        r"cooling|heat|loads?|capacity|energy|power|redundancy|thermal|distribution|hvac|"
        r"water systems?",
        "Peak demand coincides with a planned outage of one unit. How would you calculate "
        "the remaining capacity and verify the operating margin?",
        "Measured demand is well above the design estimate. How would you check the "
        "instrumentation, load assumptions and equipment performance before resizing?",
    ),
    case(
        "Design assurance",
        ENGINEERING,
        r"design\w*|technical drawings|calculations?|models?|assembl\w*|specifications?|"
        r"plans?|schematics?|components?|validation",
        "A late component change meets its own specification but changes a critical "
        "interface. How would you check the impact on the assembled design?",
        "A measurement disagrees with the design calculation. Which assumptions and "
        "tolerances would you check before approving a revision?",
        "Two revisions of the same design have reached different teams. How would you "
        "establish the approved baseline and identify affected work?",
    ),
    case(
        "Site coordination",
        ENGINEERING,
        r"site\w*|bim|cad|revit|construction|drawings?|contractors?|layouts?|models?",
        "Two disciplines have approved layouts that conflict in the combined model. How "
        "would you resolve the clash and verify that downstream drawings were updated?",
        "A contractor proposes a field change to meet the schedule. What would you verify "
        "before approving it and updating the design record?",
    ),
    case(
        "Project dependencies",
        DELIVERY,
        r"plans?|projects?|integration|deliver\w*|schedules?|dependencies|milestones?|"
        r"timelines?|work ?streams?|manag\w*",
        "Two workstreams need the same specialist during a critical week. How would you "
        "identify the impact on the critical path and negotiate a revised sequence?",
        "A dependency owner reports being on schedule, but a downstream team cannot start. "
        "How would you verify readiness and reset the handoff criteria?",
        "The sponsor wants to bring delivery forward by a month. Which work could run in "
        "parallel, and where would that create unacceptable rework?",
    ),
    case(
        "Scope and change",
        DELIVERY,
        r"align\w*|stakeholders?|charter|risks?|scope|budget\w*|governance|costs?|delivery|"
        r"change|manag\w*",
        "A stakeholder expects a feature outside the agreed scope. How would you quantify "
        "the cost and schedule impact before asking for a decision?",
        "A project is on budget but unlikely to deliver its promised benefit. What "
        "evidence would you take to the sponsor and which options would you present?",
        "A risk has become an issue and the original owner disputes responsibility. How "
        "would you establish accountability and communicate the recovery plan?",
    ),
    case(
        "Legal review",
        r"legal|counsel|attorney|lawyer|contracts? manager",
        r"legal|agreements?|contract\w*|risks?|terms|compliance|advi\w*|negotiat\w*",
        "A customer asks for an obligation the delivery team cannot verify. How would you "
        "clarify the risk and propose language the business can meet?",
        "A new clause conflicts with an existing agreement. What would you compare before "
        "deciding whether to amend, escalate or reject it?",
        "A commercial team needs a contract decision today, but a key fact is unconfirmed. "
        "How would you separate a conditional recommendation from final approval?",
    ),
    case(
        "Evidence and reconciliation",
        r"finance|financial|accountant|accounting|reconcil\w*|ledger|payroll|billing",
        r"balances?|payroll|financial\w*|closing|month.end|account\w*|billing|reconcil\w*|"
        r"ledger|transactions?|invoices?",
        "A payment appears in the bank statement but not the ledger at month end. How "
        "would you distinguish a timing difference from a missing entry?",
        "A report changes after the period has closed. Which entries and approvals would "
        "you trace to explain the variance and prevent a repeat?",
    ),
    case(
        "Prospect engagement",
        COMMERCIAL,
        r"outbound|outreach|prospects?|leads?|accounts?|pipeline|new business|cold call\w*|"
        r"lead generation|campaigns?",
        "Your outreach gets replies but very few qualified meetings. How would you test "
        "whether targeting, messaging or the call to action is responsible?",
        "A promising prospect has stopped responding after the first conversation. What "
        "would you send next, and when would you close the opportunity?",
        "Two contacts at the same account describe different priorities. How would you "
        "identify who influences the buying decision and tailor your next call?",
    ),
    case(
        "Partnership development",
        COMMERCIAL,
        r"partners?|partnerships?|channel sales|referral (?:networks?|programs?|partners?)|"
        r"distributors?|alliances?",
        "A partner sends a high volume of referrals but few become customers. How would "
        "you agree on qualification criteria and track whether the change works?",
        "A direct sales team and a partner both claim the same opportunity. How would you "
        "settle ownership and protect the relationship?",
    ),
    case(
        "Account growth",
        r"customer success|account manager|sales|business development|customer onboarding|"
        r"account executive",
        r"onboard\w*|adoption|migrat\w*|retention|switch|renew\w*|set ?up|relationships?|"
        r"expan\w*|success",
        "A new customer completes setup but never uses the main workflow. What would you "
        "investigate and which first outcome would you agree on?",
        "The sponsor sees value but the people doing the work still use their old process. "
        "How would you diagnose the barrier to adoption?",
    ),
    case(
        "Process discovery",
        r"business analyst|consultant|product manager|business process\w*|workflows?|"
        r"process automation",
        r"map\w*|requirements?|workflow\w*|discovery|process\w*|stakeholders?|walkthroughs?|"
        r"documentation|automation",
        "The written process differs from what users actually do. How would you observe "
        "exceptions and validate a corrected workflow with the process owner?",
        "Users want to automate a step that often needs an undocumented exception. How "
        "would you identify which decisions can be automated safely?",
        "Two departments use the same term for different outcomes. How would you turn that "
        "ambiguity into testable acceptance criteria?",
    ),
    case(
        "Team development",
        r"lead|manager|senior|principal|director|supervis\w*|mentor\w*|coaching|training",
        r"junior\w*|mentor\w*|coaching|coach|guidance|training|skill gaps?|"
        r"development plans?|supervis\w*|direct reports?",
        "A teammate repeats the same mistake after a review. How would you distinguish a "
        "skill gap from unclear instructions and check whether your feedback helped?",
        "You need to delegate a high-risk task to someone learning it. What would you let "
        "them own and where would you put review checkpoints?",
    ),
    case(
        "Analysis validation",
        r"data analyst|financial analyst|analytics|statistical|data science|data scientist|"
        r"clinical research|"
        r"reporting|bi developer",
        r"results?|studies|analysis|outputs?|metrics?|datasets?|data quality|reports?|"
        r"reporting|insights?|dashboards?",
        "Two analysts produce different totals from the same source. How would you compare "
        "the population, filters and aggregation to identify the first discrepancy?",
        "The result changes sharply when you exclude incomplete records. How would you "
        "test for bias and communicate the sensitivity of your conclusion?",
    ),
    case(
        "Record handling",
        r"operations|quality control|identity verification|data entry|laboratory|"
        r"registration|customer onboarding|"
        r"case management",
        r"records?|documents?|requests?|samples?|checks?|cases?|verification|register\w*|"
        r"identit\w*|accuracy|processing",
        "A required identifier on an urgent request disagrees with the source record. "
        "Which checks must be completed before processing can continue?",
        "A handoff leaves a gap in the record of who handled an item. How would you "
        "reconstruct the sequence and decide whether to repeat the check?",
    ),
    case(
        "Process handoff",
        r"business analyst|consultant|operations|process analyst|product manager|project manager",
        r"hand.offs?|procedures?|workflows?|process\w*|documentation|guides?|walkthroughs?|"
        r"adoption|launch\w*",
        "An experienced user finishes the workflow, but a new user following the guide "
        "gets stuck. How would you uncover the missing decision and verify your revision?",
        "A new process works in the pilot team but adoption stalls in a second team. Which "
        "differences would you investigate before changing the process?",
    ),
    case(
        "Design coordination",
        ENGINEERING,
        r"partners?|clients?|discipline\w*|contractors?|vendors?|suppliers?|stakeholders?|"
        r"collaborat\w*|coordinat\w*",
        "A supplier proposes a substitute that meets the specification but affects another "
        "discipline's design. Who needs to review it and what evidence would you request?",
        "A design assumption changes after work has started. How would you identify "
        "affected interfaces and confirm that each team has acted on the revision?",
    ),
    case(
        "Evidence review",
        r"analyst|audit\w*|quality|research\w*|scientist|specialist|expert|evaluator|reviewer",
        r"evaluate|assess|interpret|review|accuracy|verify|inspect|validate|errors?|"
        r"inconsistenc\w*",
        "Two reviewers reach opposite conclusions on a borderline case. Which evidence "
        "would you compare before revising the decision criteria?",
        "A small sample passes review but exceptions cluster in one category. How would "
        "you choose the next sample and decide whether prior work needs another check?",
    ),
    case(
        "Model validation",
        r"machine learning|data scien\w*|ml engineer|predictive|statistical|prediction\w*",
        r"models?|training|features?|predictions?|forecast\w*|classification|"
        r"machine learning|validation",
        "A feature is highly predictive in offline tests but becomes available after the "
        "prediction is needed. How would you detect similar leakage and rebuild the "
        "evaluation?",
        "The model beats the baseline overall while performing worse on one important "
        "segment. What checks would you make before deciding to deploy it?",
        "Performance declines after launch. How would you distinguish a change in the "
        "incoming data from a change in the relationship you learned?",
    ),
    case(
        "Decision analysis",
        r"pricing|analyst|analytics|revenue|business intelligence|finance|product manager",
        r"trends?|recommendations?|performance|data analysis|analy[sz]\w*|insights?|revenue|"
        r"forecast\w*|pricing|strateg\w*",
        "A headline metric improves while the underlying segments are flat or declining. "
        "How would you test whether a change in the mix explains the result?",
        "Your recommendation depends on a forecast with wide uncertainty. Which assumption "
        "would you stress first and at what point would your recommendation change?",
    ),
    case(
        "Campaign attribution",
        r"marketing|growth manager|growth analyst|content strategist|advertising|digital media",
        r"campaigns?|channels?|leads?|audiences?|acquisition|conversions?|content|"
        r"engagement|advertis\w*",
        "Two channels claim the same conversions. How would you estimate incremental "
        "impact before moving budget between them?",
        "A campaign doubles lead volume while qualified opportunities stay flat. How would "
        "you trace the change to the audience, offer or follow-up?",
        "One audience segment converts well at first but quickly stops responding. What "
        "experiment would separate creative fatigue from audience saturation?",
    ),
    case(
        "Delivery planning",
        r"project manager|program manager|delivery manager|pmo|scrum master|technical lead|"
        r"engineering manager",
        r"milestones?|roadmaps?|timelines?|delivery|projects?|plans?|workstreams?|teams?|"
        r"stakeholders?|resources?",
        "The plan assumes two teams can deliver in parallel, but both depend on a decision "
        "that has no owner. How would you resolve the dependency before committing to a date?",
        "A project is reported as nearly complete every week while the finish date keeps "
        "slipping. Which milestones would you validate before issuing a revised forecast?",
    ),
    case(
        "Technical direction",
        r"architect|technical lead|tech lead|lead developer|staff engineer|"
        r"principal engineer|engineering manager",
        r"design\w*|solutions?|architecture|technical|services?|decisions?|roadmap|"
        r"standards?|trade.offs?",
        "Two teams propose incompatible designs for a shared capability. What would you "
        "prototype or measure to resolve the disagreement before committing both teams?",
        "A short-term design meets the deadline but will be difficult to reverse. Which "
        "boundary would you introduce now to contain the migration cost?",
    ),
    case(
        "Team handoff",
        SOFTWARE,
        r"collaborat\w*|team members?|teams?|stakeholders?|blockers?|cross.functional|"
        r"requirements?|communicat\w*",
        "A teammate needs your change before they can finish their feature, but your "
        "implementation is still in review. How would you agree on a testable contract and "
        "unblock them?",
        "A product requirement changes after implementation begins. How would you show the "
        "effect on existing behavior and agree on revised acceptance tests?",
    ),
    case(
        "Service reliability",
        SOFTWARE,
        r"services?|microservices?|servers?|production|deploy\w*|incident\w*|operat\w*|"
        r"reliab\w*|monitor\w*|backend",
        "A downstream service slows down and retries amplify the load. What would you "
        "change about timeouts, retries and concurrency to keep the system responsive?",
        "Customers report intermittent errors after a release, but aggregate metrics look "
        "normal. How would you isolate the affected requests and decide whether to roll back?",
    ),
    case(
        "System integration",
        r"systems? integration|software integration|backend|platform engineer|"
        r"solution architect|enterprise applications?|api developer",
        r"interfaces?|integrat\w*|messag\w*|events?|connectors?|synchroni[sz]\w*|apis?|"
        r"data exchange|third.party",
        "One system accepts an update and a second system times out. How would you "
        "reconcile them and avoid repeating the successful step?",
        "Updates arrive out of order from two sources. How would you decide which version "
        "to keep and make conflicts visible?",
    ),
)
