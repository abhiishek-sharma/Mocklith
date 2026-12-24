import { describe, expect, it } from "vitest";
import { chosenSubjects, nextLesson, nextProblem, studyTime, type Catalog, type Subject, subjectProgress, subjectsInResume, toReview } from "./learn";

const subject = (id: string, title: string, ...aliases: string[]): Subject => ({
  id, title, group: "languages", summary: "", minutes: 40, aliases: [title, ...aliases],
  lessons: (["basic", "basic", "intermediate", "advanced"] as const).map((level, index) => ({ id: `l${index}`, title: `${title} ${index}`, level })),
});
const catalog: Catalog = {
  tracks: [
    subject("python", "Python"), subject("sql", "SQL"), subject("go", "Go", "Golang"), subject("r", "R"), subject("c", "C"),
    subject("cpp", "C++"), subject("java", "Java"), subject("javascript", "JavaScript", "ECMAScript"), subject("nodejs", "Node.js and Express", "Node.js"),
  ],
  topics: [{ id: "arrays", title: "Arrays", summary: "", problems: [
    { id: "hard", title: "Hard", level: "advanced" }, { id: "easy", title: "Easy", level: "basic" },
  ] }],
};
const done = { status: "done" as const, at: "2026-01-02" };

describe("the learning plan", () => {
  it("puts the job's subjects first and adds the student's own once", () => {
    expect(chosenSubjects(catalog, { goal: "java", subjects: ["go", "sql"] }).map(({ id }) => id)).toEqual(["java", "sql", "go"]);
    expect(chosenSubjects(catalog, undefined)).toEqual([]);
  });

  it("finishes the basics of every subject before it goes deeper", () => {
    const plan = catalog.tracks.slice(0, 2);
    expect(nextLesson(plan, {})).toMatchObject({ subject: { id: "python" }, lesson: { id: "l0" } });
    expect(nextLesson(plan, { "python/l0": done, "python/l1": done })).toMatchObject({ subject: { id: "sql" }, lesson: { id: "l0" } });
    const all = Object.fromEntries(plan.flatMap(({ id, lessons }) => lessons.map((lesson) => [`${id}/${lesson.id}`, done])));
    expect(nextLesson(plan, all)).toBeUndefined();
    expect(nextProblem(catalog.topics, {})?.problem.id).toBe("easy");
  });

  it("counts progress and moves to the first level that is not finished", () => {
    const progress = subjectProgress(catalog.tracks[0], { "python/l0": done, "python/l1": done, "python/l2": { status: "again", at: "2026-01-03" } });
    expect(progress).toMatchObject({ done: 2, total: 4, current: 1 });
  });

  it("brings back what was marked to see again, oldest first", () => {
    const again = (at: string) => ({ status: "again" as const, at });
    expect(toReview(catalog, { "sql/l1": again("2026-01-05"), "problem/easy": again("2026-01-01"), "python/l0": done, "gone/l0": again("2026-01-01") }))
      .toEqual([
        { key: "problem/easy", title: "Easy", href: "/learn/problems/easy" },
        { key: "sql/l1", title: "SQL 1", href: "/learn/sql/l1" },
      ]);
  });
});

describe("subjects in a resume", () => {
  it("finds the names a resume lists", () => {
    expect(subjectsInResume("Languages: Python, Go, C, C++\nTools: Node.js | SQL", catalog.tracks)).toEqual(["python", "sql", "go", "c", "cpp", "nodejs"]);
    expect(subjectsInResume("Built services in JavaScript.", catalog.tracks)).toEqual(["javascript"]);
  });

  it("does not take everyday words and initials for languages", () => {
    expect(subjectsInResume("R. Sharma\nReady to go further. Led a go to market plan, grade C in physics.", catalog.tracks)).toEqual([]);
  });
});

it("says how long a course takes", () => {
  expect([studyTime(45), studyTime(503)]).toEqual(["45 minutes", "about 8 hours"]);
});
