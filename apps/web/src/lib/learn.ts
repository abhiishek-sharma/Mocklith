import { useEffect, useState } from "react";
import { API_BASE_URL, apiFetch, readApiResult } from "@/lib/api-client";
import type { CodingLanguage, CoachWorkspace, LearningMark, LessonLevel } from "@/types/mocklith";

export const LEVELS: LessonLevel[] = ["basic", "intermediate", "advanced"];
export const levelNames: Record<LessonLevel, string> = {
  basic: "Basic", intermediate: "Intermediate", advanced: "Advanced",
};
export const groupNames = {
  languages: "Languages",
  tools: "Coding tools",
  frameworks: "Frameworks",
  data: "Data and AI",
  devops: "DevOps and cloud",
  foundations: "Computer science",
  interview: "Interview skills",
} as const;
export type SubjectGroup = keyof typeof groupNames;

export interface LessonSummary { id: string; title: string; level: LessonLevel }
export interface LessonLine extends LessonSummary { minutes: number }
/** One piece of a lesson. Text holds `code` and **bold**, and nothing else. */
export interface Block {
  kind: "text" | "heading" | "list" | "steps" | "table" | "note" | "code";
  text: string;
  items: string[];
  rows: string[][];
  language: string;
  output: string;
}
export interface Exercise { task: Block[]; solution: Block[] }
export interface Question { question: string; answer: string }
export interface Lesson extends LessonLine {
  chapter: string;
  blocks: Block[];
  exercises: Exercise[];
  points: string[];
  questions: Question[];
  track_title: string;
  position: number;
  total: number;
  previous: LessonSummary | null;
  next: LessonSummary | null;
}
export interface Chapter { title: string; level: LessonLevel; lessons: LessonLine[] }
/** A course's table of contents. */
export interface Outline {
  id: string;
  title: string;
  group: SubjectGroup;
  summary: string;
  minutes: number;
  chapters: Chapter[];
}
export interface RevisionSheet {
  id: string;
  title: string;
  chapters: Array<{ title: string; lessons: Array<LessonSummary & { points: string[]; questions: Question[] }> }>;
}
export interface SearchHit {
  track: string;
  track_title: string;
  lesson: string;
  title: string;
  level: LessonLevel;
  snippet: string;
}
export interface Subject {
  id: string;
  title: string;
  group: SubjectGroup;
  summary: string;
  aliases: string[];
  minutes: number;
  lessons: LessonSummary[];
}
export interface Topic { id: string; title: string; summary: string; problems: LessonSummary[] }
export interface Catalog { tracks: Subject[]; topics: Topic[] }
export interface Problem extends LessonSummary {
  topic: string;
  statement: string;
  examples: Array<{ input: string; output: string }>;
  test_cases: Array<{ id: string; name: string; stdin: string; expected_stdout: string; hidden: boolean }>;
  hints: string[];
  approach: string;
  solution: string;
  starters: Record<CodingLanguage, string>;
}

/** Subjects in a good order for one kind of job. */
export const GOALS: Record<string, { title: string; subjects: string[] }> = {
  fresher: { title: "First software job", subjects: [
    "python", "data-structures", "algorithms", "sql", "object-oriented-design", "operating-systems",
    "networking", "git", "coding-interviews", "explaining-your-work", "behavioral-interviews",
  ] },
  frontend: { title: "Frontend developer", subjects: [
    "html-css", "javascript", "typescript", "react", "nextjs", "tailwind-css", "jest", "rest-apis",
    "git", "web-security", "data-structures", "coding-interviews", "behavioral-interviews",
  ] },
  backend: { title: "Backend developer", subjects: [
    "python", "sql", "postgresql", "rest-apis", "fastapi", "docker", "redis", "kafka", "concurrency",
    "system-design", "data-structures", "algorithms", "coding-interviews", "behavioral-interviews",
  ] },
  java: { title: "Java developer", subjects: [
    "java", "object-oriented-design", "spring-boot", "sql", "mysql", "junit", "maven-gradle", "docker",
    "kafka", "system-design", "data-structures", "algorithms", "behavioral-interviews",
  ] },
  fullstack: { title: "Full stack developer", subjects: [
    "javascript", "typescript", "react", "nodejs", "sql", "postgresql", "mongodb", "rest-apis", "git",
    "docker", "web-security", "system-design", "data-structures", "coding-interviews", "behavioral-interviews",
  ] },
  devops: { title: "DevOps and cloud", subjects: [
    "linux", "bash", "networking", "git", "docker", "kubernetes", "aws", "terraform", "ansible",
    "github-actions", "jenkins", "helm", "prometheus-grafana", "sre", "vault", "behavioral-interviews",
  ] },
  data: { title: "Data and machine learning", subjects: [
    "python", "sql", "numpy", "pandas", "machine-learning", "scikit-learn", "pytorch", "llm-apps",
    "vector-databases", "spark", "airflow", "mlops", "explaining-your-work", "behavioral-interviews",
  ] },
  mobile: { title: "Mobile developer", subjects: [
    "kotlin", "android", "swift", "ios-swiftui", "dart", "flutter", "react-native", "rest-apis", "sqlite",
    "git", "data-structures", "behavioral-interviews",
  ] },
  testing: { title: "Test engineer", subjects: [
    "java", "python", "unit-testing", "selenium", "playwright", "postman", "rest-apis", "sql", "git",
    "jenkins", "debugging", "jira", "behavioral-interviews",
  ] },
};

export const lessonKey = (subject: string, lesson: string) => `${subject}/${lesson}`;
export const problemKey = (problem: string) => `problem/${problem}`;
export const isDone = (marks: CoachWorkspace["marks"], key: string) => marks?.[key]?.status === "done";

export function countDone(marks: CoachWorkspace["marks"], keys: string[]): number {
  return keys.filter((key) => isDone(marks, key)).length;
}

/** Study time in words: "45 minutes", "about 8 hours". */
export function studyTime(minutes: number): string {
  return minutes < 90 ? `${minutes} minutes` : `about ${Math.round(minutes / 60)} hours`;
}

export function subjectProgress(subject: Pick<Subject, "id" | "lessons">, marks: CoachWorkspace["marks"]) {
  const levels = LEVELS.map((level) => {
    const keys = subject.lessons.filter((lesson) => lesson.level === level)
      .map((lesson) => lessonKey(subject.id, lesson.id));
    return { level, total: keys.length, done: countDone(marks, keys) };
  });
  const done = levels.reduce((sum, level) => sum + level.done, 0);
  const current = levels.findIndex((level) => level.done < level.total);
  return { levels, done, total: subject.lessons.length, current: current < 0 ? LEVELS.length - 1 : current };
}

/** The student's subjects: the chosen job first, then anything they added. */
export function chosenSubjects(catalog: Catalog, coach: CoachWorkspace | undefined): Subject[] {
  const ids = [...(GOALS[coach?.goal ?? ""]?.subjects ?? []), ...(coach?.subjects ?? [])];
  return [...new Set(ids)].flatMap((id) => catalog.tracks.find((subject) => subject.id === id) ?? []);
}

/** Finish the basics of every subject before going deeper into one. */
export function nextLesson(subjects: Subject[], marks: CoachWorkspace["marks"]) {
  for (const level of LEVELS) {
    for (const subject of subjects) {
      const lesson = subject.lessons.find((item) =>
        item.level === level && !isDone(marks, lessonKey(subject.id, item.id)));
      if (lesson) return { subject, lesson };
    }
  }
  return undefined;
}

export function nextProblem(topics: Topic[], marks: CoachWorkspace["marks"]) {
  for (const level of LEVELS) {
    for (const topic of topics) {
      const problem = topic.problems.find((item) =>
        item.level === level && !isDone(marks, problemKey(item.id)));
      if (problem) return { topic, problem };
    }
  }
  return undefined;
}

/** What the student marked to see again, oldest first. */
export function toReview(catalog: Catalog, marks: Record<string, LearningMark> = {}) {
  return Object.entries(marks).filter(([, mark]) => mark.status === "again")
    .sort(([, first], [, second]) => first.at.localeCompare(second.at))
    .flatMap(([key]) => {
      const [group, id] = key.split("/");
      const found = group === "problem"
        ? catalog.topics.flatMap((topic) => topic.problems).find((problem) => problem.id === id)
        : catalog.tracks.find((subject) => subject.id === group)?.lessons.find((lesson) => lesson.id === id);
      return found ? [{ key, title: found.title, href: group === "problem" ? `/learn/problems/${id}` : `/learn/${key}` }] : [];
    });
}

/**
 * Subjects that a resume names. Short names such as C, R and Go are also everyday words and letters,
 * so they only count, with their own capitals, as an item of a list.
 */
export function subjectsInResume(text: string, subjects: Subject[]): string[] {
  const escape = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return subjects.filter((subject) => subject.aliases.some((name) => name.length <= 5
    ? new RegExp(`(?:^|[,;:|/•(\\n]|\\band)\\s*${escape(name)}\\s*(?=$|[,;|/•)\\n]|\\band\\b)`, "m").test(text)
    : new RegExp(`(?<![\\w.+#-])${escape(name)}(?![\\w+#-])`, "i").test(text),
  )).map((subject) => subject.id);
}

const loaded = new Map<string, Promise<unknown>>();

// Only fixed course material is eligible. Never cache answers, searches or profile data.
async function readCourse<T>(path: string): Promise<T> {
  const route = `/api/v1/coach/${path}`;
  const key = API_BASE_URL + route;
  const cacheable = /^(?:curriculum(?:\/[a-z0-9_-]+){0,2}|(?:revision|problems)\/[a-z0-9_-]+)$/i.test(path);
  const cache = cacheable && typeof caches !== "undefined"
    ? await caches.open("mocklith-lessons-v1").catch(() => undefined)
    : undefined;
  let response: Response | undefined;
  try {
    response = await apiFetch(route, { signal: AbortSignal.timeout(8000) });
    const data = await readApiResult<T>(response, "Could not load the lessons");
    // Store only validated JSON bodies, without Vary, cookies or API headers.
    if (cache) await cache.put(key, Response.json(data)).catch(() => undefined);
    return data;
  } catch (error) {
    if (response && response.status < 500) throw error;
    const saved = await cache?.match(key).catch(() => undefined);
    if (saved) return saved.json() as Promise<T>;
    throw error;
  }
}

/** The curriculum does not change while the app is open, so each part is asked for once. */
export function loadCurriculum<T>(path: string): Promise<T> {
  let request = loaded.get(path);
  if (!request) {
    request = readCourse<T>(path);
    loaded.set(path, request);
    request.catch(() => loaded.delete(path));
  }
  return request as Promise<T>;
}

export function useCurriculum<T>(path: string) {
  const [state, setState] = useState<{ data?: T; error?: string }>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setState({});
    loadCurriculum<T>(path).then(
      (data) => active && setState({ data }),
      (cause) => active && setState({ error: cause instanceof Error ? cause.message : "Could not load the lessons." }),
    );
    return () => { active = false; };
  }, [path, attempt]);
  return { ...state, retry: () => setAttempt((count) => count + 1) };
}
