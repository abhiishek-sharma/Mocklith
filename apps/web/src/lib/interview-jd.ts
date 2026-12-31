import { buildJobFitProfile, jobInRole } from "./job-fit";
import { readRequirements, type Requirements } from "./job-requirements";
import { responsibilities } from "./skill-extractor";
import type { JDAnalysis } from "@/types/mocklith";

const label = /^(?:job title|position title|position|title|role|designation|vacancy|job opening|opening|post)\s*[:–—-]\s*/i;
const recruiting = /\b(?:hiring(?: for)?|looking for|seeking|recruiting|adding|requirement (?:for|of)|opening for|join (?:us|our team) as|needs?|(?:match|fit) for)\s+(?:(?:an?|the)\s+)?/i;
const heading = /^(?:about (?:the (?:company|role|job)|us)|job description|job overview|overview|about you|qualifications|requirements|responsibilities|location|benefits|company|experience|skills|salary|employment type|apply now|remote|hybrid|full.time|part.time)\b/i;
export const jobNoun = /\b(?:engineer|developer|scientist|specialist|manager|designer|researcher|analyst|consultant|coordinator|director|architect|administrator|teacher|associate|lead|intern|executive|nurse|recruiter|accountant|officer|writer|representative|technician|pharmacist|assistant|supervisor|tester|trainer|generalist|programmer|planner|buyer|driver|chef|machinist|operator|electrician|plumber|welder|editor|copywriter|strategist|producer|therapist|physiotherapist|paralegal|counsel|adviser|advisor|tutor|lecturer|instructor|counsellor|surveyor|auditor|controller|bookkeeper|merchandiser|underwriter|actuary|inspector|technologist|scrum master|product owner|marketer|SDE|SDET|SRE)\b/i;

// "(m/f/d)", "(Remote)" and "(Summer 2027)" describe the opening, not the job.
const titleNote = /\s*\((?:[^()]*\b(?:remote|hybrid|full.time|part.time|on.site|contract|permanent|summer|winter|spring|autumn|fall|20\d\d)\b[^()]*|(?:all genders|[mwfdxhi](?:\s*[/|,]\s*(?:[mwfdxhi]|div|nb))+))\)\s*$/i;
const leadTitle = /^(?:lead|design|test|support|research|process|sales|data|project|field|account|staff|control|manage\w+)\s/i;

function roleTitle(lines: string[]) {
  const first = lines.slice(0, 24);
  const explicit = first.find(line => label.test(line) && !/^(?:you|we|as|in|this|the)\b/i.test(line.replace(label, "")));
  const prose = first.find(line => recruiting.test(line) && jobNoun.test(line));
  // A heading of its own beats a sentence that mentions some other job.
  const headline = first.slice(0, 12).find(line => line.length <= 90 && /^\p{Lu}/u.test(line) && jobNoun.test(line)
    && !heading.test(line) && !/^(?:dear|hi|hello|hey|greetings)\b/i.test(line) && !/\b(?:consultants|services|pvt|ltd|limited|inc|llc|gmbh)\.?$/i.test(line) && !/[.!?]$/.test(line) && !recruiting.test(line) && !(/^\p{Lu}\p{Ll}/u.test(line) && action.test(line) && !leadTitle.test(line))
    && !/\b(?:you|we|you['’]ll|we['’]re|our|your|is|are|will|has|have|partner,)\b/i.test(line) && !/:/.test(line));
  const standalone = first.find(line => !heading.test(line) && (!action.test(line) || /^(?:lead|design|test|support|research|process|sales) (?:[a-z-]+ ){0,2}(?:engineer|analyst|specialist|manager|lead|scientist|developer)\b/i.test(line)) && jobNoun.test(line) && line.length <= 110);
  const declared = explicit?.replace(label, "").split(/\s{3,}|\t/)[0].replace(titleNote, "").replace(/\s*\([^()]{1,24}\)$/, "").trim();
  if (declared && declared.length <= 100 && !/\b[A-Z][a-z]+:\s/.test(declared) && !/\b(?:you will|we are)\b/i.test(declared)) return declared;
  const line = (explicit || headline || prose || standalone || "").replace(/\s*\([^()]*\)/g, "");
  const name = line.replace(label, "").split(recruiting).at(-1)!
    .replace(/^(Sr|Jr)\. /i, "$1 ")
    .split(/\s+(?:at|with|to|for|who|in|based|is|will|responsible|and you|\|+|[-–—]|opening|position)(?:\s+|$)|,(?!\s*(?:[\p{L}&/-]+ ){0,2}(?:care|systems?|platforms?|data|growth|design|infrastructure|payments|operations|marketing|ai|ml|cloud|security|mobile|backend|frontend|engineering|analytics|sales|finance|research|products?|partnerships|tools|tooling|experience|success|surgery|pediatrics|paediatrics|oncology|emergency|testing|automation|reliability|compliance|tax|audit|payroll)\s*$)|[:;]|[.!?](?:\s|$)/iu)[0]
    .replace(/\s+wanted$/i, "").replace(/\s*\([^()]{1,24}\)$/, "").replace(titleNote, "").trim();
  if (name && name.length <= 100 && (explicit || jobNoun.test(name))) return name;
  const firstLine = first[0] ?? "";
  if (/^[A-Z][^.!?:]{2,70}$/.test(firstLine) && !/^(?:dear|hi|hello|hey|greetings)\b/i.test(firstLine) && !heading.test(firstLine) && !action.test(firstLine)
      && !/^about |^(?:we |you |what |our |why )/i.test(firstLine) && !responsibilities(firstLine).length) return firstLine;
  return "Target role";
}

const optional = /\b(?:preferred|desirable|optional|bonus|nice[- ]to[- ]have|a plus)\b/i;
const mandatory = /^(?:(?:(?:minimum|required|essential|mandatory|basic|key) )?(?:skills|qualifications|requirements|must[- ]haves?)|what we(?:['’]re| are) looking for|what you(?:['’]ll| will) need|who you are|what you bring|your (?:background|profile)|what we expect|minimum experience)$/i;
const excluded = /^(?:about us|about the company|benefits|perks|what you(?:['’]ll| will) (?:get|gain|receive)|what['’]s in it for you|(?:what )?we offer|our offer|what success looks like|how to apply|(?:our |the )?(?:interview|selection|hiring|application|recruitment) (?:process|timeline|stages|steps)|interviewing with us|what happens next|how (?:we hire|to join)|why (?:join us|work (?:here|with us))|what we provide|our (?:benefits|culture|story)|why join|equal opportunity|compensation|our benefits)\b/i;
const sections = /^(?:about (?:you|the (?:job|role))|(?:key |your )?(?:responsibilities|duties)|what (?:you will|you['’]ll) do|the role|what you bring|tech stack|(?:job|position|role) (?:overview|summary|description))$/i;
const logistics = /^(?:job title|position title|work location|location|salary|compensation|(?:contract|employment|role|job) type|pay range|working hours|start date|benefits|company)\s*:/i;
const skills = (value: string) => buildJobFitProfile(value).skills;

// Interview topics describe the work. They aren't hard requirements for job matching.
const appliedTopics: [RegExp, string][] = [
  [/\b(?:RAG|retrieval.augmented generation)\b/i, "Retrieval-augmented generation"],
  [/\b(?:embeddings?|semantic search|vector search)\b/i, "Embeddings and semantic search"],
  [/\b(?:LLMs?|language models?|prompt design|prompting)\b/i, "LLMs and prompting"],
  [/\b(?:tool.using agents?|tool calling|function calling|AI agents?)\b/i, "Agents and tool calling"],
  [/\b(?:evaluat\w* (?:of )?(?:output quality|model output|LLMs?)|prompt.testing)\b/i, "Model evaluation"],
  [/\bstructured outputs?\b/i, "Structured output"],
  [/\bdata pipelines?\b/i, "Data pipelines"],
];

// Keep uncommon responsibilities even when they contain no known technology.
const dutiesHeading = /^(?:(?:roles? (?:and|&) |your |main |job |core |key |primary |essential |daily |day.to.day |typical ))?(?:responsibilities(?: and duties)?|duties(?: and responsibilities)?|accountabilities|areas of responsibility|day.to.day|what you(?:['’]ll| will) (?:do|own|be doing|work on)|how you(?:['’]ll| will) contribute|the role|what you(?:['’]ll|['’]d| will| would) be (?:doing|working on)|you(?:['’]ll| will) spend your days|scope of work|(?:the )?work|main duties of the job|(?:job|position|role) profile|you(?:['’]ll| will)|what will you do|(?:on|in) this (?:role|internship|job|position),? you(?:['’]ll| will)|(?:your|the|a typical) (?:shift|day|week|work)|what (?:the|your) .{3,30} looks like|a day in .{3,30}|your (?:tasks|mission|impact)|tasks)$/i;
const action = /^(?:as (?:an? |our )?[^,]{2,65}, you(?: will|[’']ll)|your (?:work|role) (?:will )?(?:include|involve)|in this role,? you|you(?:['’]ll| will| would|['’]d) |your (?:main |primary |core |first )?(?:job|task|focus|work|role) (?:is|will be) (?:to |\w+ing\b)|most of your (?:week|time|day|work) |(?:[\w’' -]{3,40},? )?you(?:['’]ll| will| would|['’]d) (?!(?:be |need|have|get|find|receive|love|also need|fit|report|hear))|(?:the )?(?:candidate|engineer|successful applicant|person|job holder|post holder|incumbent) (?:will|shall) |every \w+ (?:on|in) the \w+ also |responsible for |(?:outline|debug|designate|formulate|configure|troubleshoot|resolve|document|prepare|coordinate|schedule|reconcile|negotiate|forecast|conduct|assist|resolve|inspect|review|audit|produce|provide|evaluate|present|process|supervise|report|run|perform|organize|teach|assess|plan|research|handle|oversee|execute|write|work|translate|partner|facilitate|investigate|ensure|advise|build|implement|design|lead|manage|develop|optimize|maintain|create|analy[sz]e|own|train|define|deliver|identify|establish|test|monitor|collaborate|track|drive|validate|prospect|qualify|sell|grow|close|record|document|support|map|use|operate|troubleshoot|mentor|improve|deploy|diagnose|automate|gather|contribute|participate|architect|set up|set|check|change|keep|clean|watch|shadow|publish|fix|make|help|triage|take part|update|carry out|turn|present|decide|agree|look after|bring|redesign|deliver|titrate|lead|raise|run|share|spot|post|reply|building|tuning|running|writing|preparing|leading|owning|testing|delivering|improving|handling|processing|reviewing|developing|managing|planning|coordinating|designing|supporting|maintaining|creating|monitoring|ensuring)\b)/i;
const dutyEnd = /^(?:about |skills|experience|education|qualification|preferred|bonus|nice to have|what we|what you bring|who you are|your background|why |benefits|what success|what you(?:['’]ll| will) need|how to apply)/i;
const peer = /\b(?:front[- ]?end|back[- ]?end|sales|qa|security|design|devops|analytics|data science|machine learning|ai|product|marketing|engineering|customer success) (?:engineers?|developers?|specialists?|teams?|designers?|staff|colleagues|partners?|managers?)\b/gi;

// Preserve the actual task for the interview. Remove peer names only when
// deciding what subjects the candidate can be expected to implement.
function skillEvidence(line: string) {
  if (!/\b(?:collaborat\w*|liais\w*|partner\w*|work\w* (?:closely )?with|coordinate with|alongside|across teams)\b/i.test(line)) return line;
  return line.replace(peer, "colleagues");
}

// A line break within a sentence is common in PDFs. Keep real list items
// and section boundaries separate, especially if the list has no bullets.
function joinWrappedLines(raw: string[]) {
  const result: string[] = [];
  let gap = false;
  for (const source of raw) {
    const afterGap = gap;
    gap = !source.trim();
    const next = source.trim().replace(/^(?:[#*•▪●◦‣·→➤➔►✓✔✅>+–—-]|\p{Extended_Pictographic}\uFE0F?(?<!\d))+\s*|\*+$/gu, "").trim();
    if (!next) continue;
    const prev = result.at(-1) ?? "";
    const header = next.split(":", 1)[0].trim();
    const isItem = /^[#*•▪●◦‣·→➤➔►✓✔✅>+–—-]|^(?:\d+|[a-z])[.)]\s/.test(source.trim());
    const canContinue = !afterGap && prev.length >= 24 && !/[.!?:;]$/.test(prev) &&
      !label.test(prev) && !logistics.test(prev) && !dutiesHeading.test(prev) &&
      !mandatory.test(prev) && !excluded.test(prev) && !sections.test(prev);
    if (!isItem && canContinue && !mandatory.test(header) && !excluded.test(header) &&
        !dutiesHeading.test(header) && !sections.test(header) && !dutyEnd.test(header) &&
        !logistics.test(next) && !optional.test(header) && !label.test(next) &&
        (/^(?:and|to|or|with|of|for|in|from|through|including)\b/.test(next) || (prev.length >= 55 && /\S[.!?] +[A-Z]/.test(prev)) ||
          (!action.test(next) && (/^[a-z]/.test(next) || /(?:,|\b(?:the|an?|and|or|to|of|with|around|for|on|into|by|across|from))$/i.test(prev))))) {
      result[result.length - 1] += " " + next;
    } else result.push(next);
  }
  return result;
}

function interviewDuties(lines: string[]) {
  const explicit: string[] = [];
  const inferred: string[] = [];
  let inside = false;
  for (const line of lines) {
    const [head, ...rest] = line.split(":");
    const title = head.trim();
    const starts = dutiesHeading.test(title);
    if (starts) inside = true;
    else if (mandatory.test(title) || dutyEnd.test(title) ||
      /^(?:(?:at least |minimum )?\d+(?:[+–-]\d*)? (?:years?|yrs?)\b|experience (?:with|in|using)|knowledge of)/i.test(title)) inside = false;
    const afterLabel = rest.join(":").trim();
    const content = starts || (title.length < 50 && action.test(afterLabel)) ? afterLabel : line;
    for (const part of content.split(/(?<=[.!?])\s+|\s*[•▪●]\s*/)) {
      const duty = part.replace(/^(?:(?:\d+|[a-z])[.)]\s+|[^\p{L}\p{N}]+)/u, "").trim();
      if (logistics.test(duty) || /^(?:job title|position|title|role|company|skills|preferred|bonus|nice to have)\b/i.test(duty)) continue;
      if (duty.length < 75 && !/[.!?]$/.test(duty) && !/^(?:build|test|implement|create|develop|maintain|design|deploy|write|review)\s/i.test(duty) &&
          duty.split(/\s+/).every(word => /^(?:[A-Z]|&|and$|of$|the$|for$|in$)/.test(word))) continue;
      if (duty.length < 12 || /^(?:we |you (?:can|must|have|bring|are|need)|you['’](?:ve|re)|our (?:company|team|product)|\d+.*years?\b)/i.test(duty)) continue;
      if (/^(?:(?:first|second|final|initial|technical|onsite) interviews?\b|(?:you(?:['’]ll| will)|the candidate will) (?:be successful|thrive|receive|enjoy|have access)|(?:a |the )?(?:chance|opportunity) to |(?:excellent|exceptional|strong|effective|good|outstanding) (?:written|verbal|analytical|communication|interpersonal|problem.solving|attention|knowledge))|(?:\binterviews?\b.*\bminutes?\b)/i.test(duty)) continue;
      if (inside) explicit.push(duty);
      else if (action.test(duty)) inferred.push(duty);
    }
  }
  const source = explicit.length ? explicit : inferred.length ? inferred : responsibilities(lines.join("\n"));
  const unique = [...new Map(source.map(s => [s.toLowerCase().replace(/\W+/g," "), s.slice(0, 320)])).values()];
  return unique.slice(0, 16);
}

// Some feeds strip block boundaries when turning HTML into text. Split at
// sentence joins and known headings, keeping dotted names and versions intact.
function restoreBoundaries(text: string) {
  return text
    .replace(/(\S[.!?])(?=[A-Z][a-z]{2,})/g, "$1\n")
    .replace(/(^|\n)((?:(?:Key|Main|Your|Core|Primary|Job) )?(?:Responsibilities|Duties|Qualifications|Requirements|Skills)|Required (?:Skills|Qualifications)|Preferred (?:Skills|Qualifications)|What You(?:['’]ll| Will) Do|Benefits)(?=[A-Z][a-z])/g, "$1$2\n")
    .replace(/(^|\n)(?:Role|Job Description) (?=Responsible for )/g, "$1");
}

/** No inference. Separate stated requirements, preferences and general evidence. */
function postLines(text: string): string[] {
  return joinWrappedLines(restoreBoundaries(text.trim()).replace(/â€[“”‘’]/g, "-").replace(/â€™/g, "’")
    .replace(/[•▪●]/g, "\n• ").split(/\r?\n|\s{4,}(?=\p{Lu}[\p{L} ]{2,24}:\s)/u));
}

function requirementsIn(lines: string[], jobTitle: string): Requirements {
  const quoted = new RegExp(jobTitle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  return readRequirements(lines.filter(line => !logistics.test(line) && !label.test(line)).map(line => line.replace(quoted, "")), skills);
}

/** What a job post demands, would like, rules out and only mentions. */
export function jobRequirements(text: string): Requirements {
  const lines = postLines(text);
  return requirementsIn(lines, roleTitle(lines));
}

export function analyzeLocalJD(text: string): JDAnalysis {
  const lines = postLines(text);
  const jobTitle = roleTitle(lines);
  const work: string[] = [];
  const focus: string[] = [];
  const scope: string[] = [];
  const read = requirementsIn(lines, jobTitle);
  const must = new Set(read.required);
  const nice = new Set(read.preferred);
  const unwanted = new Set(read.unwanted);
  let section: "required" | "preferred" | "work" | "ignore" = "work";
  for (const line of lines) {
    const [head, ...rest] = line.split(":");
    const title = head.trim();
    if (logistics.test(line)) continue;
    if (/^about [^:]{1,50}$/i.test(line) && !sections.test(title) && !/^about (?:the |your |this )?(?:position|opportunity|team|work|job|role)/i.test(title)) {
      section = "ignore";
      continue;
    }
    if (excluded.test(title)) { section = "ignore"; continue; }
    const header = title.length <= 55 && (
      /^(?:preferred(?: skills| qualifications| experience)?|nice[- ]to[- ]haves?|bonus(?: if you have)?|desirable skills)$/i.test(title)
        ? "preferred" : mandatory.test(title) && !/^skills$/i.test(title) ? "required"
        : sections.test(title) || dutiesHeading.test(title) || /^skills$/i.test(title) ? "work" : null
    );
    if (header) section = header;
    if (section === "ignore" && /^(?:you will |you['’]ll |we are hiring |as (?:an? |our ))/i.test(line)) section = "work";
    if (section === "ignore") continue;
    const body = header ? rest.join(":").trim() : line;
    if (!body) {
      if (section === "work") scope.push(line);
      continue;
    }
    if (/\b(?:not required|not needed|no experience (?:with|in)|not necessary)\b/i.test(body)) continue;
    work.push(skillEvidence(line));
    if (section === "preferred") continue;
    // In a post written as one paragraph, a single "nice to have" must not hide the work around it.
    const said = line.length > 200 ? line.split(/(?<=[.!?])\s+/) : [line];
    for (const part of said.filter(part => !optional.test(part))) {
      if (section === "work") scope.push(part);
      focus.push(skillEvidence(part));
    }
  }
  const material = work.join("\n");
  const evidence = focus.filter(line => !/^(?:job title|title|company|position|role)\s*:/i.test(line)).join("\n");
  const duties = interviewDuties(scope.filter(line => line.toLowerCase() !== jobTitle.toLowerCase()));
  const required = [...must].slice(0, 16);
  const preferred = [...nice].filter(skill => !must.has(skill)).slice(0, 12);
  const tools = [...new Set([...required, ...skills(material)])].filter(skill => !unwanted.has(skill));
  const active = duties.map(skillEvidence).join("\n");
  const applied = appliedTopics.filter(([pattern]) => pattern.test(active || evidence)).map(([, name]) => name);
  const topics = [...new Set([...applied, ...required, ...tools.filter(t => !nice.has(t)), ...preferred])].slice(0, 10);
  const technical = ["software", "ai", "data", "science", "infrastructure", "security"].some(role => jobInRole(jobTitle, role));
  return {
    source: "jd", jobTitle, roleType: jobTitle,
    companyContext: lines.find(line => /^company\s*:/i.test(line))?.split(":").slice(1).join(":").trim() ?? "",
    // "Staff Nurse" is a grade of nurse, not a level above senior.
    seniority: /\bstaff (?:nurse|accountant|writer|attorney|pharmacist|officer|selection)\b/i.test(jobTitle) ? "unspecified" : jobTitle.match(/\b(?:junior|senior|lead|principal|staff|intern|entry.level|mid.level|sr|jr)\b/i)?.[0] ?? "unspecified",
    responsibilities: duties,
    requiredSkills: required.map(text => ({ text, source: "explicit", importance: "must_have" })),
    preferredSkills: preferred.map(text => ({ text, source: "explicit", importance: "preferred" })),
    technicalCompetencies: topics,
    toolsAndTechnologies: tools.slice(0, 20),
    domainRequirements: /\binsurance\b/i.test(evidence) ? ["Insurance"] : [], assessmentCriteria: [],
    experienceExpectations: work.filter(s => /\b\d+\+?\s*(?:years?|yrs?)\b/i.test(s)).slice(0, 3).map(s => s.slice(0, 220)),
    likelyInterviewCategories: technical ? ["technical", "scenario", "behavioral"] : ["domain", "scenario", "behavioral"],
    rawSummary: (duties.join(" ") || evidence || jobTitle).replace(/\s+/g, " ").slice(0, 500),
  };
}
