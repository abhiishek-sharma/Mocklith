import { relatedCompetencies } from "./job-competencies";
import { extractSkills } from "./skill-extractor";

const appliedAITitles = /\b(?:(?:generative ai|ai|llm|ml|gen ?ai|inference|rag) (?:solutions? |deployment |platform |inference )?(?:engineer|developer|architect)|machine learning (?:engineer|scientist)|(?:model|llm|ai) (?:evaluation|evals|training|post[ -]?training)|applied scientist)\b/i;
const deploymentTitles = /\b(?:forward[ -]deployed(?: software| ai)? engineer|fde)\b/i;
const solutionTitles = /\b(?:solutions? (?:engineer|architect)|customer engineer|applied engineer|deployment (?:engineer|strategist))\b/i;
const aiSpecialties = /\b(?:ai (?:agents?|engineering|infrastructure|coe)|llms?|gen ?ai|model (?:evals?|evaluation|apis?)|evaluations?|post[ -]?training|inference|mlops|machine learning operations)\b/i;

const roles = {
  qa: /\b(?:sdet|automation qa|qa automation|qa (?:test )?(?:engineer|analyst|tester|lead)|quality assurance (?:engineer|analyst|tester)|software (?:quality engineer|test engineer|development engineer in test|engineer in test)|test automation engineer|software engineer [-–—] test automation)\b/i,
  software: /\b(?:software (?:engineer|developer)|full[ -]?stack|back[ -]?end|front[ -]?end|(?:python|java|ruby|golang|typescript|javascript|ios|android|mobile|web|application) (?:developer|engineer)|sde)\b/i,
  science: /\b(?:data scien(?:ce|tists?)|applied scientists?|statisticians?)\b/i,
  data: /\b(?:data (?:scientist|engineer|analyst)|analytics engineer|business intelligence)\b/i,
  ai: /\b(?:ai|ml|genai) (?:engineer|developer|architect|solutions? (?:engineer|architect))\b|\b(?:machine learning|llms?|model evaluation|rlhf|ai training|applied scientist|post[ -]?training)\b/i,
  deployment: deploymentTitles,
  solutions: solutionTitles,
  infrastructure: /\b(?:devops|site reliability|platform engineer|cloud engineer|infrastructure engineer)\b/i,
  security: /\b(?:security engineer|security analyst|cybersecurity|application security)\b/i,
  design: /\b(?:product designer|ux designer|ui designer|user research|graphic designer)\b/i,
  product: /\b(?:product manager|product management|product owner)\b/i,
  marketing: /\b(?:marketing|seo specialist|content strategist|brand manager)\b/i,
  sales: /\b(?:sales representative|account executive|business development|sales manager)\b/i,
  finance: /\b(?:financial analyst|accountant|bookkeeper|financial controller|audit associate)\b/i,
  support: /\b(?:technical support|customer support|help desk|customer success)\b/i,
  operations: /\b(?:operations manager|operations associate|project manager|program manager|logistics)\b/i,
  teaching: /\b(?:teacher|tutor|lecturer|instructional designer|teaching assistant)\b/i,
  healthcare: /\b(?:registered nurse|physician|medical assistant|clinical researcher|pharmacist)\b/i,
  legal: /\b(?:legal counsel|paralegal|attorney|lawyer|legal assistant)\b/i,
  recruiting: /\b(?:recruiter|talent acquisition|human resources|hr generalist)\b/i,
};

const skills = {
  Python: /\bpython\b/i, TypeScript: /\btypescript\b/i, JavaScript: /\bjavascript\b/i,
  Go: /\b(?:golang|go (?:language|developer|engineer|programming)|go(?=\s*[,/|]))\b/i,
  Rust: /\brust\b/i, Java: /\bjava\b/i, "C++": /(?:^|\W)c\+\+(?=\W|$)/i,
  "C#": /(?:^|\W)c#(?=\W|$)/i, Ruby: /\bruby\b/i, PHP: /\bphp\b/i,
  SQL: /\bsql\b/i, PostgreSQL: /\b(?:postgres|postgresql)\b/i, MongoDB: /\bmongodb\b/i,
  React: /\breact(?:\.js)?\b/i, "Next.js": /\bnext\.?js\b/i, "Node.js": /\bnode\.?js\b/i,
  FastAPI: /\bfastapi\b/i, Django: /\bdjango\b/i,
  AWS: /\b(?:aws|amazon web services)\b/i, Azure: /\bazure\b/i, GCP: /\b(?:gcp|google cloud)\b/i,
  Docker: /\bdocker\b/i, Kubernetes: /\b(?:kubernetes|k8s)\b/i, Terraform: /\bterraform\b/i,
  LLMs: /\b(?:llms?|large language models?)\b/i, RAG: /\b(?:rag|retrieval augmented generation)\b/i,
  "Model evaluation": /\b(?:model|llm|ai) (?:evaluation|evals)\b/i,
  "Post-training": /\bpost[ -]?training\b/i,
  "AI agents": /\b(?:agentic ai|ai agents?|llm agents?|agent orchestration)\b/i,
  "Model inference": /\b(?:model inference|llm inference|inference engine|inference serving)\b/i,
  PyTorch: /\bpytorch\b/i, TensorFlow: /\btensorflow\b/i, RLHF: /\brlhf\b/i,
  Excel: /\bexcel\b/i, Tableau: /\btableau\b/i, "Power BI": /\bpower bi\b/i,
  Figma: /\bfigma\b/i, Salesforce: /\bsalesforce\b/i, HubSpot: /\bhubspot\b/i,
  Selenium: /\bselenium\b/i, Playwright: /\bplaywright\b/i, Cypress: /\bcypress\b/i,
  SIEM: /\bsiem\b/i, CRM: /\bcrm\b/i,
  SEO: /\bseo\b/i, QuickBooks: /\bquickbooks\b/i, "Financial modelling": /\bfinancial modell?ing\b/i,
};

function matchingPatterns(patterns: Record<string, RegExp>, text: string): string[] {
  return Object.entries(patterns).flatMap(([name, pattern]) => pattern.test(text) ? [name] : []);
}

/** Kinds of work that a job title can belong to, in the order they are offered. */
export const jobRoles = {
  software: "Engineering", ai: "AI & ML", science: "Data Science", data: "Data", infrastructure: "DevOps and cloud", security: "Security",
  design: "Design", product: "Product", marketing: "Marketing", sales: "Sales", support: "Customer support", finance: "Finance",
  operations: "Operations", recruiting: "HR and recruiting", teaching: "Teaching", healthcare: "Healthcare", legal: "Legal",
} as const;

export function jobInRole(title: string, role: string): boolean {
  if (role === "software" && roles.qa.test(title)) return true;
  return Object.hasOwn(roles, role) && roles[role as keyof typeof roles].test(title);
}

const aiPosition = /\b(?:intern(?:ship)?|trainee|engineer|developer|scientist|researcher|research associate|analyst|architect)\b/i;
const aiTitle = /\b(?:ai|artificial intelligence|ml|gen[ -]?ai|generative ai|computer vision|nlp|natural language processing|mlops|deep learning)\b/i;
const aiNonTechnical = /\b(?:account executive|sales(?: executive| manager| representative)|recruiter|marketing manager|customer success manager)\b/i;
const aiAdjacentTitle = /\b(?:software engineer|software developer|data scientist|research intern|research associate|research engineer|applied scientist|machine learning)\b/i;
const aiTechnicalSkills = new Set(["LLMs", "RAG", "Model evaluation", "Post-training", "AI agents", "Model inference", "PyTorch", "TensorFlow", "RLHF"]);

/** Read role-specific responsibilities without counting company boilerplate or benefit text. */
export function hasAIDuties(description: string): boolean {
  const responsibilities = description.match(/(?:^|\n)\s*(?:key responsibilities|responsibilities|what you(?:'|’)ll do|what you will do|the role)\s*:?\s*\n([\s\S]{1,2600})/i)?.[1]
    ?.split(/\n\s*(?:requirements|qualifications|about us|benefits|what you bring)\b/i)[0] ?? "";
  return /\b(?:build|design|develop|train|deploy|fine[ -]tune|evaluate|implement|optimi[sz]e|operate)\b[^.\n]{0,85}\b(?:machine learning|deep learning|llms?|large language models?|ai (?:agents?|models?|features|systems)|retrieval[ -]augmented generation|computer vision)\b/i
    .test(responsibilities);
}

/** Classify an opening from its title or explicit duties on an adjacent technical role. */
export function isAIJob(title: string, listingSkills: string[] = [], aiDuties = false): boolean {
  if (aiNonTechnical.test(title)) return false;
  if (/\bai expert\b/i.test(title)) return aiDuties;
  if (jobInRole(title, "ai") || (aiPosition.test(title) && aiTitle.test(title))) return true;
  const signalCount = listingSkills.filter((skill) => aiTechnicalSkills.has(skill)).length;
  return (deploymentTitles.test(title) || solutionTitles.test(title)) ? signalCount >= 1 :
    aiDuties && aiAdjacentTitle.test(title);
}

export interface JobFitProfile {
  roles: string[];
  skills: string[];
}

export function coreSkills(text: string) {
  return matchingPatterns(skills, text);
}

export function buildJobFitProfile(text: string): JobFitProfile {
  return { roles: matchingPatterns(roles, text), skills: extractSkills(text, coreSkills(text)) };
}

const roleQueries: Record<string, string> = {
  qa: "QA engineer", software: "software engineer", ai: "AI engineer", science: "data scientist", data: "data engineer",
  deployment: "forward deployed engineer", solutions: "solutions engineer",
  infrastructure: "DevOps engineer", security: "security engineer", design: "UX designer",
  product: "product manager", marketing: "marketing", sales: "business development",
  finance: "financial analyst", support: "technical support", operations: "operations manager",
  teaching: "teacher", healthcare: "healthcare", legal: "legal", recruiting: "recruiter",
};

export function resumeRoleQueries(profile: JobFitProfile, limit = 3): string[] {
  const terms = profile.roles.flatMap((role) => Object.hasOwn(roleQueries, role) ? [roleQueries[role]] : []);
  return (terms.length ? terms : profile.skills).slice(0, limit);
}

export function appliedAIRelevance(title: string, listingSkills: string[] = []): number {
  if (deploymentTitles.test(title)) return 3;
  if (appliedAITitles.test(title) || (/\b(?:engineer|architect|scientist|developer)\b/i.test(title) && aiSpecialties.test(title))) return 2;
  if (solutionTitles.test(title) && listingSkills.some((skill) =>
    ["LLMs", "RAG", "Model evaluation", "Post-training", "AI agents", "Model inference"].includes(skill))) return 1;
  return 0;
}

export function jobFit(
  profile: JobFitProfile, title: string, listingSkills: string[] = [],
): { score: number; skills: string[]; related?: string[] } {
  const titleProfile = buildJobFitProfile(title);
  const aiRelevance = appliedAIRelevance(title, listingSkills);
  const relatedAI = aiRelevance > 0 && profile.roles.some((role) => role === "ai" || role === "deployment") &&
    !titleProfile.roles.some((role) => ["sales", "marketing", "recruiting"].includes(role));
  const sharedRoles = titleProfile.roles.filter((role) => profile.roles.includes(role) ||
    (relatedAI && ["ai", "deployment", "solutions"].includes(role)));
  const sharedSkills = listingSkills.filter((skill) => profile.skills.includes(skill));
  const titleSkills = titleProfile.skills.filter((skill) => profile.skills.includes(skill));
  const conflictingSpecialty = titleProfile.roles.length > 0 && !sharedRoles.length;
  if (!relatedAI && (conflictingSpecialty || (!sharedRoles.length && !titleSkills.length))) return { score: 0, skills: [] };
  const related = relatedCompetencies(profile.skills, listingSkills);
  if (!relatedAI && !sharedSkills.length && !related.length && listingSkills.filter(skill => Object.hasOwn(skills, skill)).length >= 3 && !titleSkills.length) return { score: 0, skills: [] };
  return { ...(related.length ? { related } : {}), score: Math.min(related.length, 3) * .25 + sharedRoles.length * 5 + titleSkills.length * 4 + sharedSkills.length + (relatedAI ? aiRelevance : 0), skills: sharedSkills };
}
