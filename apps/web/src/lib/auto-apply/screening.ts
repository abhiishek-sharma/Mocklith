import { canWorkRemotelyFrom, isInMarket } from "../job-eligibility";
import { getMinimumYears, jobRoleQueries, type JobPosting } from "../job-search";
import { sponsorshipStatus } from "../job-shortlist";
import { responsibilities } from "../skill-extractor";
import { relatedCompetencies, requiredSkills } from "../job-competencies";
import { buildJobFitProfile } from "../job-fit";
import { matchesPreferences, workplaceEvidence, type Preferences } from "./matching";

export type Decision = { status: "review" | "skip" | "candidate"; reason: string };
export type Pair = { profile: string; document: string; shared: number; checks: string[] };
const skip = (reason: string): Decision => ({ status: "skip", reason });
const review = (reason: string): Decision => ({ status: "review", reason });

export function screenListing(job: JobPosting, prefs: Preferences): Decision | Pair {
  const rules = prefs.screen;
  if (!rules) return review("Screening preferences missing.");
  job = workplaceEvidence(job);
  if (!matchesPreferences(job, prefs)) return skip("Outside your search preferences.");
  const text = job.description ?? "";
  const years = Math.max(job.minimumYears ?? -1, getMinimumYears(text) ?? -1, getMinimumYears(job.title) ?? -1);
  if (years > prefs.years) return skip("Requires more experience.");
  if (rules.fullTime && /\b(?:part[ -]?time|internship|contractor|freelance|fixed[ -]term)\b/i.test(job.title))
    return skip("Outside your employment preference.");
  const sponsorship = sponsorshipStatus(text);
  if (rules.workRights === "sponsorship" && sponsorship === "unavailable") return skip("No sponsorship.");
  const salaries = job.annualSalaries.filter(s => s.currency === rules.currency);
  if (rules.minimum && salaries.length && salaries.every(s => s.maximum !== null && s.maximum < rules.minimum))
    return skip("Below your minimum salary.");
  // Explicit conflicts stop here. Missing facts limit the action, not semantic scoring.
  const checks: string[] = [];
  const senior = /\b(senior|sr|staff|principal|lead|director|architect|head)\b/i.test(job.title);
  const early = /\b(junior|jr|graduate|entry[ -]level|trainee|fresher|apprentice)\b/i.test(job.title);
  // A bare "5+ yrs in Python" can be a requirement or a preference.
  // Hold ambiguous numbers for review even if another field says 2 years.
  const mentions = (job.title + "\n" + text).matchAll(/\b(\d{1,2})\s*\+\s*(?:years?|yrs?)\b/gi);
  if (Array.from(mentions).some(m => Number(m[1]) > prefs.years)) checks.push("experience range");
  const statedSenior = /\b(?:level|seniority|position|job title)\s*[:–-]\s*(?:senior|sr|staff|principal|lead|director)\b/i.test(text);
  if ((senior || statedSenior) && prefs.years < 5) checks.push("seniority");
  else if (years < 0 && !early) checks.push("experience");
  if (job.workplaceType === "Remote") {
    if (!canWorkRemotelyFrom(job.remoteEligibility, prefs.country)) checks.push("remote eligibility");
  } else if (!isInMarket(job.locations,prefs.country)) checks.push("country eligibility");
  // Both local and remote work were requested. A missing mode is then immaterial
  // at an accepted location unless the text signals a possible remote restriction.
  else if (!job.workplaceType && (!prefs.remote || !prefs.locations.length ||
    /\b(?:remote|work from home|telecommut\w*)\b/i.test(text))) checks.push("work mode");
  if (rules.workRights === "unknown" || (rules.workRights === "sponsorship" && sponsorship !== "available") ||
    /\b(?:clearance|citizenship|citizens only|must be (?:a )?(?:citizen|resident))\b/i.test(text))
    checks.push("work authorization");
  if (rules.fullTime && (!/\bfull[ -]?time\b/i.test(job.title+" "+text) ||
    /\b(?:contract|freelance|internship|part[ -]?time)\b/i.test(job.title+" "+text)))
    checks.push("employment type");
  if (rules.minimum && (!salaries.length || salaries.some(s => s.minimum === null || s.minimum < rules.minimum)))
    checks.push("pay");
  // A skill list cannot establish degrees, licenses or specialist credentials.
  const clauses = text.split(/[;\n]|[.!?]\s+(?=[A-Z])/);
  if (clauses.some(line => /\b(?:educational qualifications?|ph\.?\s?d|doctorate|bachelor(?:'s|’s)?|master(?:'s|’s)? degree|degree in|licensed professional|valid licen[cs]e)\b/i.test(line) &&
    !/\b(?:optional|preferred|nice to have|not required|no degree)\b/i.test(line))) checks.push("qualifications");
  if (/^\s*(?:mandatory(?:\/requires)?|must[- ]have|required) (?:technical )?(?:skills(?:\s*(?:&|and)\s*experience)?|qualifications|requirements)\s*:?\s*$/im.test(text))
    checks.push("mandatory requirements");
  const profileSkills = [...new Set([...rules.skills, ...buildJobFitProfile(rules.skills.join(", ")).skills])];
  const known = new Set(profileSkills.map(t => t.toLowerCase()));
  const required = new Set([...(job.requiredSkills ?? []), ...(requiredSkills(text, s => buildJobFitProfile(s).skills) ?? [])]);
  // Overall similarity cannot demonstrate proficiency in named tools.
  // An alternative (A or B) needs review only if the profile lacks both.
  for (const clause of clauses) {
    if (!/\b(?:strong proficiency (?:in|with)|must be proficient (?:in|with)|hands-on experience (?:using|with)|experience with .{1,200} is essential)\b/i.test(clause)
      || /\b(?:optional|preferred|nice to have|advantage|bonus|not required)\b/i.test(clause)) continue;
    const skills = buildJobFitProfile(clause).skills;
    if (!skills.length && /\bis essential\b/i.test(clause)) checks.push("essential experience");
    if (/\b(?:Adobe Creative Suite|Adobe Creative Cloud)\b/i.test(clause) &&
      !/\badobe creative (?:suite|cloud)\b/i.test(rules.skills.join(", "))) checks.push("Adobe suite proficiency");
    if (/\bor\b/i.test(clause)) {
      // Matching one alternative cannot clear additional conjunctive requirements.
      if (/\band\b/i.test(clause)) checks.push("combined requirements");
      if (skills.length && !skills.some(s => known.has(s.toLowerCase()))) checks.push("tool alternatives");
    } else for (const skill of skills) required.add(skill);
  }
  const missing = [...required].filter(s => !known.has(s.toLowerCase()));
  if (missing.length) checks.push("required skills (" + missing.join(", ") + ")");
  const duties = responsibilities(text);
  // Preserve explicit multi-word skills outside the built-in vocabulary.
  // Only count whole phrases found in duties, never boilerplate or benefits.
  const dutyWords = duties.map(line => " " + line.toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, " ").trim() + " ");
  const phrases = rules.skills.filter(skill => {
    const phrase = skill.toLowerCase().trim().replace(/\s+/g, " ");
    return phrase.length >= 8 && phrase.includes(" ") && dutyWords.some(line => line.includes(" " + phrase + " "));
  });
  const skills = [...new Set([...(job.skills ?? []), ...buildJobFitProfile(text).skills, ...phrases])];
  const shared = new Set(skills.map(s => s.toLowerCase()).filter(s => known.has(s))).size;
  const related = relatedCompetencies(profileSkills,skills);
  if (shared < 2) checks.push(related.length ? "transferable skills ("+related.join(", ")+")" : "skill overlap");
  if (!duties.length && text.trim().length < 80 && !skills.length) return review("Only a title is available.");
  if (!duties.length) checks.push("duties");
  const role = [...prefs.keywords, ...jobRoleQueries({roles:prefs.roles})].join(", ").slice(0, 100);
  const evidence = duties.length ? duties.join(" ") : text.trim().slice(0, 800);
  const document = [job.title,skills.slice(0,12).join(", "),evidence].filter(Boolean).join("\n");
  return { profile: (role + " with " + rules.skills.join(", ")).slice(0, 480),
    document: document.slice(0,2000), shared: Math.min(shared, 5) / 5, checks: [...new Set(checks)] };
}

export function finalDecision(input: Decision | Pair, score?: number): Decision {
  if ("status" in input) return input;
  if (score === undefined || !Number.isFinite(score) || score < 0 || score > 1) return review(input.checks.length ? "Verify — " + input.checks.join(", ") + ". Model unavailable." : "Model unavailable.");
  if (input.checks.length) return review((score >= .9 ? "Priority review" : "Verify") + " — " + input.checks.join(", ") + ".");
  return score >= 0.9 ? { status: "candidate", reason: "Strong relevance signal. Confirm before applying." }
    : review("Check role relevance.");
}

// Never follow a location supplied by the scorer or expose the handle to the browser.
// Legacy private servers can still return 200 immediately.
async function scorePairs(endpoint: URL, token: string, batch: Pair[], deadline: AbortSignal) {
  const status = new URL("/application-fit/status", endpoint);
  const headers = { Authorization: "Bearer " + token, "Content-Type": "application/json", Prefer: "respond-async" };
  const pairs = batch.map(({profile, document, shared}) => ({profile, document, shared}));
  let ticket: string | undefined;
  try {
    for (;;) {
      if (deadline.aborted) return;
      const request = {
        method: "POST", redirect: "error", cache: "no-store", headers,
        signal: AbortSignal.any([deadline, AbortSignal.timeout(ticket ? 15000 : 45000)]),
        body: JSON.stringify(ticket ? {ticket} : {pairs}),
      } satisfies RequestInit;
      const response = await fetch(ticket ? status : endpoint, request).catch(() => undefined);
      if (!response || [410, 429, 503, 504].includes(response.status)) return;
      if (!response.ok) throw Error("Screening request rejected");
      const payload = await response.json();
      if (response.status === 202) {
        if (typeof payload.ticket !== "string" || !/^[a-zA-Z0-9_-]{32}$/.test(payload.ticket)
          || (ticket && ticket !== payload.ticket)) throw Error("Invalid preview handle");
        ticket = payload.ticket;
        continue;
      }
      if (response.status !== 200 || !Array.isArray(payload.scores) ||
        payload.scores.length !== batch.length || !payload.scores.every(
          (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1
        )) throw Error("Invalid screening scores");
      ticket = undefined;
      return payload.scores as number[];
    }
  } finally {
    if (ticket) {
      await fetch(status, {method:"POST", redirect:"error", cache:"no-store", headers,
        body: JSON.stringify({ticket, cancel:true}), signal: AbortSignal.timeout(1000)})
        .catch(() => undefined);
    }
  }
}

// A private scorer can recommend a job for human review, never authorize submission.
export async function screenBatch(jobs: JobPosting[], prefs: Preferences): Promise<Decision[]> {
  const inputs = jobs.map(job => screenListing(job, prefs));
  // Reposts across boards often have the same model input but different
  // eligibility. Deduplicate inference only within this user's preview.
  const positions = new Map<string, number>();
  const pairs: Pair[] = [];
  const indices = inputs.map(input => {
    if ("status" in input) return -1;
    const key = JSON.stringify([input.profile, input.document, input.shared]);
    const existing = positions.get(key);
    if (existing !== undefined) return existing;
    positions.set(key, pairs.length);
    return pairs.push(input) - 1;
  });
  const selectable = new Set(indices.filter((_, i) => {
    const input = inputs[i];
    return !("status" in input) && !input.checks.length;
  }));
  // Score any potentially selectable repost first. Retain the original index
  // for each input, including duplicates with different eligibility checks.
  const order = pairs.map((_, i) => i).sort((a,b) => Number(selectable.has(b)) - Number(selectable.has(a)));
  let scores: number[] = [];
  const url = process.env.MOCKLITH_FIT_URL;
  const token = process.env.MOCKLITH_FIT_TOKEN;
  if (pairs.length && url && token) {
    try {
      const endpoint = new URL("/application-fit", url);
      if (endpoint.protocol !== "https:" && !(endpoint.protocol === "http:" && ["localhost","127.0.0.1"].includes(endpoint.hostname))) throw Error();
      const deadline = AbortSignal.timeout(150000);
      // Keep the work per round trip bounded on the shared model.
      const batchSize = 2;
      for (let i=0; i<pairs.length; i+=batchSize) {
        const indices = order.slice(i, i + batchSize);
        const values = await scorePairs(endpoint, token, indices.map(index => pairs[index]), deadline);
        // An outage can't invalidate a previously verified, independent batch.
        // Any malformed payload invalidates the entire response instead.
        if (!values) break;
        indices.forEach((index, offset) => { scores[index] = values[offset]; });
      }
    } catch { scores = []; }
  }
  return inputs.map((input,index) => finalDecision(input, scores[indices[index]]));
}
