import { buildJobFitProfile } from "./job-fit";
import { mapProfileFromApi } from "./mappers";
import { readResume } from "./resume-reader";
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
  const read = readResume(resume);
  const skills = [...new Map([...manualSkills, ...read.skills].map(s => [s.toLowerCase(), s])).values()].slice(0, 50);
  const excerpt = parts.map(part => part.replace(/\s+/g, " ").slice(0, 350)).join("\n");
  return mapProfileFromApi({
    headline: "Resume Interview",
    linkedin_url: linkedin.trim(),
    summary: excerpt || skills.join(", "),
    skills, discovery_notes: discoveryNotes, education: read.education,
    experiences: read.roles.map(item => ({ ...item, source: "confirmed" })),
    projects: read.projects.map(item => ({ ...item, technologies: [], source: "confirmed" })),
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
