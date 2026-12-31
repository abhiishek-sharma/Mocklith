import { buildJobFitProfile } from "./job-fit";
import { mapProfileFromApi } from "./mappers";
import type { CandidateProfile, JDAnalysis } from "@/types/mocklith";

type Answer = { question: string; answer: string };
interface Background {
  resume: string;
  manualSkills?: string[];
  notes?: string;
  linkedin?: string;
  answers?: Answer[];
}

/** Preserve excerpts as written. Only a skills list or manual entry confirms a skill. */
export function localProfile({ resume, manualSkills = [], notes = "", linkedin = "", answers = [] }: Background): CandidateProfile {
  const discoveryNotes = answers.map(({ answer }) => answer.trim()).filter(Boolean);
  const parts = [notes, ...discoveryNotes, resume].map(s => s.trim()).filter(Boolean);
  if (!parts.length && !manualSkills.length) {
    return mapProfileFromApi({ skipped: true, headline: "Background skipped", linkedin_url: linkedin.trim() });
  }
  const lines = resume.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const explicit = lines.flatMap(line => {
    const match = /^(?:(?:technical|core|key) )?(?:skills|tools|technologies|tech stack)\s*:\s*(.+)$/i.exec(line);
    if (!match || /\b(?:no|not|without|learning|unfamiliar|limited)\b/i.test(match[1])) return [];
    return buildJobFitProfile(match[1]).skills;
  });
  const skills = [...new Map([...manualSkills, ...explicit].map(s => [s.toLowerCase(), s])).values()].slice(0, 50);
  const projects = lines.flatMap(line => {
    const match = /^project\s*:\s*([^:–—]{1,90})(?:\s*[:–—]\s*(.+))?$/i.exec(line);
    return match ? [{ name: match[1].trim(), description: match[2] ?? "", technologies: [], source: "confirmed" }] : [];
  }).slice(0, 8);
  const excerpt = parts.map(part => part.replace(/\s+/g, " ").slice(0, 350)).join("\n");
  return mapProfileFromApi({
    headline: "Resume Interview",
    linkedin_url: linkedin.trim(),
    summary: excerpt || skills.join(", "),
    skills, projects, discovery_notes: discoveryNotes,
  });
}

export function resumeFocus(profile: CandidateProfile, resume: string): JDAnalysis {
  const topics = [...new Set([...profile.projects.map(p => p.name), ...profile.skills,
    ...buildJobFitProfile(resume).skills])].slice(0, 12);
  return {
    source: "resume", jobTitle: "Resume Interview", seniority: "Self-reported background",
    roleType: "Resume-based practice", responsibilities: [], requiredSkills: [], preferredSkills: [],
    technicalCompetencies: topics.length ? topics : ["Professional experience"],
    toolsAndTechnologies: profile.skills, domainRequirements: [], experienceExpectations: [],
    likelyInterviewCategories: ["mixed"], assessmentCriteria: [], rawSummary: profile.summary,
  };
}

export function discoveryQuestion(jd: JDAnalysis, previous: Answer[]) {
  const topic = jd.technicalCompetencies[0] || jd.jobTitle;
  return [
    `What experience, if any, would you draw on for ${topic}?`,
    "Which decision or part of that work was yours?",
    "How did you check the result, and what did you learn?",
  ][previous.length];
}
