import { afterEach, expect, it, vi } from "vitest";
import { loadHackerNewsJobs, normalizeRecruiteeOffer, readRecruiteeXml } from "./startup-job-feeds";

afterEach(() => vi.unstubAllGlobals());

it("normalizes a Recruitee offer from the public careers XML feed", () => {
  const [offer] = readRecruiteeXml(`<offers><offer>
    <title>Software Engineer</title><company_name>Example</company_name><remote>true</remote>
    <careers_url>https://example.recruitee.com/o/software</careers_url>
    <description><![CDATA[<p>Build Python services.</p>]]></description>
    <salary><min>3000</min><max>4000</max><currency>EUR</currency><period>month</period></salary>
  </offer></offers>`);
  expect(normalizeRecruiteeOffer(offer, "example", "https://example.recruitee.com")).toEqual([
    expect.objectContaining({
      board: "Example", platform: "Recruitee", workplaceType: "Remote", skills: ["Python"],
      annualSalaries: [{ currency: "EUR", minimum: 36000, maximum: 48000 }],
    }),
  ]);
  expect(() => readRecruiteeXml("<html />")).toThrow();
});

it("keeps the HN listing as the source and drops deleted posts and unsafe apply links", async () => {
  const live = { id: 1, type: "job", time: 1_770_000_000, title: "Example (YC S25) is hiring engineers", url: "http://invalid.example" };
  vi.stubGlobal("fetch", vi.fn(async (url: string) => Response.json(url.endsWith("jobstories.json") ? [1, 2] : (
    url.endsWith("/1.json") ? live : { ...live, id: 2, deleted: true }
  ))));
  const { jobs, partial } = await loadHackerNewsJobs();
  expect(partial).toBe(false);
  expect(jobs).toEqual([expect.objectContaining({
    board: "Example", source: "Hacker News", applyUrl: "https://news.ycombinator.com/item?id=1",
  })]);
});
