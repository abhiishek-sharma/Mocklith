import { newId } from "@/lib/utils";
import type { CoachClaim, CoachLane, CoachWorkspace } from "@/types/mocklith";

export function buildCurriculum({ claims, attempts }: CoachWorkspace) {
  const key = (claimId: string, criterion?: string) => JSON.stringify([claimId, criterion]);
  const grades = new Map(attempts.slice().reverse().flatMap((attempt) =>
    attempt.claimId ? [[key(attempt.claimId, attempt.criterion), attempt] as const] : [],
  ));
  const topics = claims.map((claim) => {
    const criteria = [...new Set(claim.mastery ?? [])];
    const application = /\b(?:used|applied|your (?:work|project|role|experience)|where you|own example)\b/i;
    if (claim.area === "skills") {
      if (claim.source_only) criteria[0] = "Explain this skill in simple terms and give a small example.";
      if (!criteria.some((criterion) => application.test(criterion))) {
        criteria.push("Explain where you used this skill and give one concrete example.");
      }
    }

    const checks = (criteria.length ? criteria : [undefined]).map((criterion, index) => {
      const grade = grades.get(key(claim.id, criterion));
      const readsCode = criterion && /\b(?:trace|read|walk through)\b.{0,40}\b(?:code|snippet|loop|function)\b|\bpredict (?:the )?output\b/i.test(criterion);
      const lane: CoachLane = readsCode ? "read_code"
        : claim.area === "skills" && index === 0 && criterion && !application.test(criterion) ? "concepts"
          : "resume";
      return { id: key(claim.id, criterion), claim, criterion, lane, grade };
    });
    return { claim, checks, ready: checks.filter((check) => check.grade?.feedback.rating === "ready").length };
  });
  const checks = topics.flatMap((topic) => topic.checks);
  // Start every topic before going deeper, then revisit the oldest gaps.
  const pending = checks.filter((check) => check.grade && check.grade.feedback.rating !== "ready");
  pending.sort((first, second) => (first.grade?.completedAt ?? "").localeCompare(second.grade?.completedAt ?? ""));
  const next = topics.find((topic) => topic.checks.every((check) => !check.grade))?.checks[0]
    ?? checks.find((check) => !check.grade)
    ?? pending[0];
  return {
    topics, checks, next,
    readyTopics: topics.filter((topic) => topic.ready === topic.checks.length).length,
    gradedChecks: checks.filter((check) => check.grade).length,
    readyChecks: checks.filter((check) => check.grade?.feedback.rating === "ready").length,
  };
}

export type CurriculumCheck = ReturnType<typeof buildCurriculum>["checks"][number];

export function matchImportedTopics(incoming: Omit<CoachClaim, "id">[], existing: CoachClaim[]): CoachClaim[] {
  const unused = new Set(existing);
  const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
  return incoming.map((point) => {
    const area = point.area ?? undefined;
    const prior = [...unused].find((claim) => claim.area === area && claim.evidence
      && normalize(claim.evidence) === normalize(point.evidence));
    if (prior) unused.delete(prior);
    if (prior?.mastery?.length && !prior.source_only) return prior;
    return { ...point, area, id: prior?.id ?? newId() };
  });
}
