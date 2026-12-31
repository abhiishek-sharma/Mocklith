import { SaxesParser } from "saxes";
import { z } from "zod";
import { annualSalary, dateValue, normalizePosting, secureListingLink } from "./job-posting";
import { employerSource, type JobPosting } from "./job-search";

const hnApi = "https://hacker-news.firebaseio.com/v0/";
const hnJob = z.object({
  id: z.number().int().positive(), type: z.literal("job"), title: z.string(),
  time: z.number(), text: z.string().optional(), url: z.string().optional(),
  dead: z.boolean().optional(), deleted: z.boolean().optional(),
});

async function hnRequest(path: string, signal: AbortSignal) {
  const response = await fetch(hnApi + path + ".json", { signal, redirect: "error", cache: "no-store" });
  if (!response.ok) throw new Error("Hacker News jobs feed unavailable");
  return response.json();
}

export async function loadHackerNewsJobs() {
  const signal = AbortSignal.timeout(8_000);
  const ids = z.array(z.number().int().positive()).parse(await hnRequest("jobstories", signal)).slice(0, 32);
  const jobs: JobPosting[] = [];
  let partial = false;
  for (let offset = 0; offset < ids.length; offset += 8) {
    const batch = await Promise.allSettled(ids.slice(offset, offset + 8).map(async (id) => {
      const item = hnJob.safeParse(await hnRequest("item/" + id, signal));
      if (!item.success || item.data.id !== id || item.data.dead || item.data.deleted) return [];
      const { title, time, text, url } = item.data;
      const link = "https://news.ycombinator.com/item?id=" + id;
      const company = title.match(/^(.{1,70}?)\s+(?:\(YC[^)]*\)\s+)?is hiring\b/i)?.[1];
      return normalizePosting("Hacker News", null, link, {
        title, board: company ?? "Employer on Hacker News", locations: [], workplaceType: "", annualSalaries: [],
        publishedAt: dateValue(time),
      }, text, undefined, secureListingLink(url));
    }));
    for (const result of batch) {
      if (result.status === "fulfilled") jobs.push(...result.value);
      else partial = true;
    }
    if (signal.aborted) break;
  }
  if (partial && !jobs.length) throw new Error("No Hacker News listings could be read");
  return { jobs, partial };
}

export type RecruiteeOffer = Record<string, string>;

export function readRecruiteeXml(xml: string) {
  const offers: RecruiteeOffer[] = [];
  const fields = new Set(["title", "company", "company_name", "description_requirements", "description", "requirements", "city", "state", "country", "remote", "hybrid", "on_site", "url", "careers_url", "seo_url", "apply_url", "date", "published_at", "close_at"]);
  const stack: string[] = [];
  let entry: RecruiteeOffer | undefined;
  let root = "";
  const parser = new SaxesParser();
  parser.on("doctype", () => { throw new Error("Unexpected document type in Recruitee feed"); });
  parser.on("opentag", ({ name: tag }) => {
    if (!stack.length) root = tag;
    stack.push(tag);
    if (stack.length === 2 && (tag === "job" || tag === "offer")) entry = {};
  });
  const append = (value: string) => {
    const field = stack[2];
    const salaryField = stack[3];
    if (entry && field && fields.has(field)) entry[field] = (entry[field] ?? "") + value;
    if (entry && field === "salary" && ["min", "max", "currency", "period"].includes(salaryField)) {
      const key = "salary_" + salaryField;
      entry[key] = (entry[key] ?? "") + value;
    }
  };
  parser.on("text", append);
  parser.on("cdata", append);
  parser.on("closetag", () => {
    if (stack.length === 2 && entry) {
      offers.push(entry);
      entry = undefined;
    }
    stack.pop();
  });
  parser.write(xml).close();
  if (!["jobs", "offers"].includes(root)) throw new Error("Unexpected Recruitee feed");
  return offers;
}

export function normalizeRecruiteeOffer(raw: RecruiteeOffer, employer: string, origin: string): JobPosting[] {
  const title = raw.title?.trim();
  const url = raw.careers_url?.trim() || raw.url?.trim() || raw.seo_url?.trim() || raw.apply_url?.trim();
  if (!title || !url) return [];
  const period = raw.salary_period?.trim().toLowerCase();
  const scale = period === "month" || period === "monthly" ? 12 : 1;
  const pay = (value?: string) => value?.trim() && Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) * scale : null;
  const description = raw.description_requirements ?? [raw.description, raw.requirements].filter(Boolean).join("\n");
  return normalizePosting(employerSource, [origin], url, {
    title, board: raw.company_name?.trim() || raw.company?.trim() || employer,
    locations: [...new Set([raw.city, raw.state, raw.country].flatMap((value) => value?.trim() ? [value.trim()] : []))],
    workplaceType: raw.hybrid?.trim() === "true" ? "Hybrid" : raw.remote?.trim() === "true" ? "Remote" : raw.on_site?.trim() === "true" ? "On-site" : "",
    annualSalaries: annualSalary(scale === 12 || period === "year" ? "annual" : period, raw.salary_currency?.trim(), pay(raw.salary_min), pay(raw.salary_max)),
    publishedAt: dateValue(raw.published_at?.trim() || raw.date?.trim()), expiresAt: dateValue(raw.close_at?.trim()),
  }, description, undefined, raw.apply_url?.trim()).map((job) => ({ ...job, platform: "Recruitee" }));
}
