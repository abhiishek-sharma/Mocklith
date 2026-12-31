import { afterEach, expect, it, vi } from "vitest";
import { loadHiringThread } from "./hn-hiring";

afterEach(() => vi.unstubAllGlobals());

it("reads only top-level job posts, skips job seekers and preserves the HN source", async () => {
  const title = "Ask HN: Who is hiring? (November 2026)";
  const link = "https://job-boards.greenhouse.io/example/jobs/123";
  const item = { type: "comment", id: 112, created_at_i: 1793610000 };
  const request = vi.fn(async (url: string) => Response.json(url.endsWith("items/123") ? {
    title, children: [
      { ...item, text: 'Example | ML Engineer | Noida, India | Full time<p>Python. <a href="' + link + '">Apply</a>' },
      { ...item, id: 113, text: 'Example | Remote | Backend Developer<p><a href="https://example.org">Learn</a>' },
      { ...item, text: null }, { ...item, text: "Please contact me" },
    ],
  } : { hits: [{ objectID: "999", title: "Ask HN: Who wants to be hired?" }, { objectID: "123", title }] }));
  vi.stubGlobal("fetch", request);
  const { jobs } = await loadHiringThread();
  expect(request).toHaveBeenCalledTimes(2);
  expect(jobs).toHaveLength(2);
  expect(jobs[0]).toMatchObject({ jobUrl: "https://news.ycombinator.com/item?id=112", applyUrl: link, locations: ["Noida, India"], title: "ML Engineer" });
  expect(jobs[1].applyUrl).toBe(jobs[1].jobUrl);
});
