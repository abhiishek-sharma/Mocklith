import { expect, it } from "vitest";
import { boardKey, mergeEmployerRegistry, type JobBoard } from "./job-boards";
import { EmployerIndex, employerRetention, employerTick } from "./employer-index";
import type { JobPosting } from "./job-search";

const hour = 3_600_000;
const now = Date.parse("2026-12-28T06:00:00Z");
const board: JobBoard = { system: "greenhouse", slug: "sample", employer: "Sample" };
const id = "https://job-boards.greenhouse.io/sample/jobs/1";
const job: JobPosting = {
  id, title: "AI Engineer", board: board.employer, locations: ["India"], workplaceType: "Remote",
  minimumYears: null, annualSalaries: [], jobUrl: id, applyUrl: id, description: "Build and evaluate models.",
};

it("merges approved boards, validates slugs, and rejects duplicate rows", () => {
  expect(mergeEmployerRegistry([{ ...board, slug: "SAMPLE", priority: true }], [board]))
    .toEqual([{ ...board, slug: "SAMPLE", priority: true }]);
  expect(() => mergeEmployerRegistry([board, { ...board, slug: "SAMPLE" }], [])).toThrow("Duplicate employer board");
  expect(() => mergeEmployerRegistry([{ ...board, slug: "host.invalid/foo" }], [])).toThrow();
  expect(() => mergeEmployerRegistry([{ ...board, system: "recruitee", slug: "bad_name" }], [])).toThrow();
});

it("refreshes daily and preserves distinct first seen and published dates", () => {
  const index = new EmployerIndex(":memory:");
  index.syncBoards([board], now);
  const [first] = index.claim(now);
  index.finish(board, first, { jobs: [job], complete: true, etag: '"version-1"' }, now);
  expect(index.snapshot(now)).toMatchObject({ read: 1, total: 1, loading: false, jobs: [{ firstSeenAt: now }] });
  expect(index.snapshot(now).jobs[0]).not.toHaveProperty("description");
  expect(index.snapshot(now - 1, now - hour).jobs).toHaveLength(0);
  expect(index.claim(now + 24 * hour - employerTick)).toHaveLength(0);
  const [next] = index.claim(now + 24 * hour);
  expect(next.etag).toBe('"version-1"');
  index.finish(board, next, { jobs: [{ ...job, publishedAt: now - hour }], complete: true }, now + 24 * hour);
  expect(index.snapshot(now + 24 * hour, now - 2 * hour).jobs).toMatchObject([{ firstSeenAt: now, publishedAt: now - hour }]);
  expect(index.snapshot(now + 24 * hour, now).jobs).toHaveLength(0);
  index.close();
});

it("retains good listings on incomplete reads and respects upstream cooldowns", () => {
  const index = new EmployerIndex(":memory:");
  const preferred = { ...board, priority: true };
  const other = { ...board, slug: "other" };
  index.syncBoards([preferred, other], now);
  const firstClaims = index.claim(now);
  const first = firstClaims.find(({ id }) => id === boardKey(preferred))!;
  const second = firstClaims.find(({ id }) => id === boardKey(other))!;
  index.finish(preferred, first, { jobs: [job], complete: true }, now);
  index.finish(other, second, { failed: true, retryAt: now + 3 * hour }, now);
  expect(index.claim(now + 2 * hour)).toHaveLength(0);
  const next = index.claim(now + 4 * hour);
  expect(next).toHaveLength(2);
  for (const claim of next) {
    index.finish(claim.id === first.id ? preferred : other, claim, { jobs: [], complete: false }, now + 4 * hour);
  }
  expect(index.snapshot(now + 4 * hour).jobs).toHaveLength(1);
  expect(index.listingsIfConfirmed(boardKey(preferred), now + 4 * hour)).toBeUndefined();
  expect(index.snapshot(now + employerRetention + 1).jobs).toHaveLength(0);
  index.close();
});

it("starts a 9,001-board import immediately and drains the queue within 6.3 hours", () => {
  const index = new EmployerIndex(":memory:");
  const registry = Array.from({ length: 9_001 }, (_, number) => ({ ...board, slug: `example-${number}` }));
  const byId = new Map(registry.map((board) => [boardKey(board), board]));
  index.syncBoards(registry, now);
  expect(index.snapshot(now)).toMatchObject({ total: registry.length, read: 0, loading: true });
  let refreshed = 0;
  for (let time = now; time < now + 6.3 * hour; time += employerTick) {
    const claims = index.claim(time);
    expect(claims.length).toBe(Math.min(4, registry.length - refreshed));
    for (const claim of claims) {
      const place = byId.get(claim.id)!;
      index.finish(place, claim, { jobs: [{ ...job, board: place.employer }], complete: true }, time);
    }
    refreshed += claims.length;
  }
  expect(refreshed).toBe(registry.length);
  expect(index.snapshot(now + 24 * hour)).toMatchObject({ total: registry.length, read: registry.length, loading: false });
  expect(index.snapshot(now + 24 * hour).jobs).toHaveLength(registry.length);
  index.close();
}, 30_000);


it("removes stored descriptions when a board switches to metadata-only indexing", () => {
  const index = new EmployerIndex(":memory:");
  index.syncBoards([board], now);
  const [first] = index.claim(now);
  index.finish(board, first, { jobs: [job], complete: true }, now);
  expect(index.description(boardKey(board), id)?.byteLength).toBeGreaterThan(0);

  const metadataOnly = { ...board, metadataOnly: true };
  const nextTime = now + employerTick;
  index.syncBoards([metadataOnly], nextTime);
  expect(index.description(boardKey(board), id)).toBeNull();
  const [second] = index.claim(nextTime);
  index.finish(metadataOnly, second, { jobs: [job], complete: true }, nextTime);
  expect(index.description(boardKey(board), id)).toBeNull();
  expect(index.snapshot(nextTime).jobs).toMatchObject([{ id, firstSeenAt: now }]);
  index.close();
});
