import { shortlistOrder } from "./job-shortlist";
import { responsibilities } from "./skill-extractor";
import { getMinimumYears, jobRoleQueries, type JobPosting, type JobSearchFilters } from "./job-search";

const usesSkillHead = (adapter?: string) => adapter === "roles-v4" || adapter === "roles-v6" || adapter === "roles-v8";

export function verdict(job: JobPosting, similarity?: number, adapter?: string): NonNullable<JobPosting["assessment"]> {
  const description = [job.title, job.description].join(" ");
  const years = Math.max(job.minimumYears ?? 0, getMinimumYears(description) ?? 0,
    ...Array.from(description.matchAll(/\b(\d{1,2})\s*\+\s*(?:yrs?|years?)\b/gi), m => Number(m[1])));
  const skills = job.matchedSkills ?? [];
  const method = similarity === undefined ? "Rules" : "Semantic";
  if (similarity !== undefined && similarity < .15 && !skills.length)
    return { label: "Skip", method, reason: "Low role similarity and no shared skills detected." };
  if (years >= 5) return { label: "Stretch", method, reason: `The listing mentions ${years}+ years.` };
  const missing = job.requiredSkills?.filter(skill => !job.matchedSkills?.includes(skill)) ?? [];
  if (missing.length) return { label: "Stretch", method, reason: "Required skills missing from your profile — " + missing.join(", ") + "." };
  if (!skills.length && job.relatedSkills?.length)
    return { label: "Stretch", method, reason: "Related experience in " + job.relatedSkills.join(", ") + ". Verify the specific tools." };
  if (!skills.length) return { label: "Stretch", method, reason: "Check the requirements. No shared skills detected." };
  // Calibrated on 553 unrelated listings. Older scorers keep their original cutoff.
  const strongCutoff = adapter === "roles-v3" || usesSkillHead(adapter) ? .48 : .45;
  if (similarity !== undefined && similarity < strongCutoff)
    return { label: "Stretch", method, reason: "Some skills overlap, but the work may differ." };
  if (skills.length < 2 && (similarity === undefined || similarity < .6))
    return { label: "Stretch", method, reason: "Only one shared skill detected." };
  return { label: "Strong fit", method, reason: "Role and skills align with your profile." };
}

export async function assessJobs(jobs: JobPosting[], filters: JobSearchFilters) {
  const profile = [...jobRoleQueries(filters), ...(filters.resumeFit?.skills ?? [])].join(", ").slice(0, 2400);
  const url = process.env.MOCKLITH_FIT_URL;
  const token = process.env.MOCKLITH_FIT_TOKEN;
  const scores: { similarity: number; adapter?: string; affinity?: number; reranker?: string; text: string; rank?: number }[] = [];
  if (filters.shortlist?.semantic && profile && url && token) {
    const signal = AbortSignal.timeout(45000);
    try {
      const endpoint = new URL("/score", url);
      if (endpoint.protocol !== "https:" && !["127.0.0.1", "localhost"].includes(endpoint.hostname)) throw Error();
      for (let i = 0; i < jobs.length; i += 16) {
        const selected = jobs.slice(i, i + 16);
        const skillTags = selected.map(job => (job.skills ?? []).filter(tag => tag.trim() && tag.length <= 40).slice(0, 50));
        const batch = selected.map((job, index) => {
          const description = job.description ?? "";
          const duties = responsibilities(description);
          const rest = duties.reduce((text, line) => text.replace(line, ""), description);
          return [job.title, skillTags[index].join(", ").slice(0, 480), ...duties, rest].join("\n").slice(0, 2400);
        });
        const res = await fetch(endpoint, {
          method: "POST", redirect: "error", signal, cache: "no-store",
          headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify({ profile, jobs: batch, skill_tags: skillTags }),
        });
        if (!res.ok) break;
        const { scores: data, adapter, skill_affinity: affinity, reranker } = await res.json();
        if (!Array.isArray(data) || data.length !== batch.length ||
          !data.every(s => Number.isFinite(s) && Math.abs(s) <= 1)) break;
        const validAffinity = usesSkillHead(adapter) && Array.isArray(affinity) && affinity.length === batch.length &&
          affinity.every(s => Number.isFinite(s) && Math.abs(s) <= 1);
        scores.push(...data.map((similarity, j) => ({ similarity, adapter, reranker, text: batch[j], affinity: validAffinity ? affinity[j] : undefined })));
      }
      const model = scores[0]?.reranker;
      if ((model === "tiny" || model === "mini") && scores.length === jobs.length &&
        scores.every(s => s.reranker === model)) {
        const candidates = [...scores].sort((a, b) => b.similarity - a.similarity).slice(0, 100);
        const result = await fetch(new URL("/rerank", endpoint), {
          method: "POST", redirect: "error", signal, cache: "no-store",
          headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify({ profile, jobs: candidates.map(s => s.text) }),
        });
        if (result.ok) {
          const { adjustments, reranker } = await result.json();
          if (model === reranker && Array.isArray(adjustments) && adjustments.length === candidates.length &&
            adjustments.every(n => Number.isFinite(n) && Math.abs(n) < 5)) {
            candidates.forEach((s, i) => { s.rank = s.similarity + adjustments[i]; });
          }
        }
      }
    } catch { /* Keep deterministic matches when the optional service is down. */ }
  }
  const rerank = scores.length === jobs.length && scores.every(score => score.affinity !== undefined);
  jobs.forEach((job, i) => {
    job.assessment = verdict(job, scores[i]?.similarity, scores[i]?.adapter);
    if (scores[i]?.rank !== undefined) job.rankingScore = scores[i].rank;
    else delete job.rankingScore;
    if (rerank) job.skillAffinity = scores[i].affinity;
    else delete job.skillAffinity;
  });
  if (rerank || scores.some(s => s.rank !== undefined)) jobs.sort(shortlistOrder(filters));
}
