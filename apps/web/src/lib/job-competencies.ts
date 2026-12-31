import { extractSkills } from "./skill-extractor";

// Direction matters. A broad capability never implies experience with a specific tool.
const capabilities: Record<string, string[]> = {
  FastAPI: ["REST APIs"], "Spring Boot": ["Microservices"], PostgreSQL: ["Relational databases"],
  MySQL: ["Relational databases"], "Oracle Database": ["Relational databases"],
  Celery: ["Asynchronous processing"], Docker: ["Containerization"], Kubernetes: ["Container orchestration"],
  Terraform: ["Infrastructure as code"], AWS: ["Cloud computing"], Azure: ["Cloud computing"], GCP: ["Cloud computing"],
  PyTorch: ["Deep learning"], TensorFlow: ["Deep learning"], LangChain: ["LLM application development"],
  Playwright: ["Test automation", "Browser automation"], Selenium: ["Test automation", "Browser automation"],
  Cypress: ["Test automation", "Browser automation"], "Power BI": ["Data visualization"], Tableau: ["Data visualization"],
};

export function relatedCompetencies(profile: string[], listed: string[]) {
  const unique = new Set<string>();
  for (const skill of profile) {
    if (!Object.hasOwn(capabilities, skill)) continue;
    for (const name of capabilities[skill]) {
      if (listed.includes(name) && !profile.includes(name)) unique.add(name);
    }
  }
  return [...unique];
}

// Store only normalized skill names for unambiguous mandatory statements.
export function requiredSkills(text: string, detect: (s: string) => string[] = extractSkills) {
  if (!/\b(?:required|must|mandatory|essential)\b/i.test(text)) return undefined;
  const result = new Set<string>();
  for (const clause of text.split(/[;\n]|[.!?](?:\s+|$)/)) {
    if (clause.length > 250 || /\b(?:not|no|or|either|preferred|optional|bonus|plus|desirable|nice to have|advantage)\b|\//i.test(clause)) continue;
    if (!/^(?:[•*–-]\s*)?(?:required (?:skills|technologies)|must[- ]have skills|mandatory skills)\s*:/i.test(clause.trim()) &&
        !/\b(?:must (?:know|have experience (?:with|in)|be proficient in)|(?:is|are) (?:required|mandatory|essential)\s*$)/i.test(clause.trim())) continue;
    for (const skill of detect(clause)) result.add(skill);
  }
  return result.size ? [...result].slice(0, 12) : undefined;
}
