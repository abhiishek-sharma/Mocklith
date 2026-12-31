import { buildJobFitProfile } from "./job-fit";
import { jobRequirements } from "./interview-jd";
import { extractSkills } from "./skill-extractor";

export interface JobGaps { required: string[]; other: string[] }

const plain = (text: string) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, " ").trim()} `;
const canonical = (text: string) => [...buildJobFitProfile(text).skills, ...extractSkills(text)].map(plain);
/** "negotiation" and "negotiated" are the same word here. */
const stem = (word: string) => word.replace(/(?:ies|y)$/, "i").replace(/(?:at(?:ions?|ed|ing|es?)|ing|ed|es|s)$/, "");

/** Skills the job post names that the resume never mentions. Wording is copied from the post. */
export function jobGaps(resume: string, job: string): JobGaps {
  const written = plain(resume);
  const words = new Set(written.trim().split(" ").map(stem));
  const known = new Set(canonical(resume));
  const missing = (skill: string) => {
    if (written.includes(plain(skill))) return false;
    const names = canonical(skill);
    if (names.length && names.some(name => known.has(name))) return false;
    // "Contract negotiation" is covered by "negotiated contracts".
    return !plain(skill).trim().split(" ").filter(word => word.length > 2).every(word => words.has(stem(word)));
  };
  const post = jobRequirements(job);
  return {
    required: post.required.filter(missing).slice(0, 16),
    other: [...post.preferred, ...post.mentioned].filter(missing).slice(0, 16),
  };
}
