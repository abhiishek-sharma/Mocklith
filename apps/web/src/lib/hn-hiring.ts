import { z } from "zod";
import { dateValue, decodeCharacters, normalizePosting, secureListingLink } from "./job-posting";

const heading = /^Ask HN: Who is hiring\?/i;
const role = /\b(engineers?|developers?|designers?|product|data|scientists?|researchers?|managers?|analysts?|architects?|founders?|sales|marketing|operations|leads?|devops|sre|interns?|full[- ]stack|frontend|backend|multiple roles)\b/i;
const nonLocation = /^(?:full[ -]?time|part[ -]?time|contract|freelance|equity|visa|salary|compensation|https?:|[$€£])/i;
const comment = z.object({
  type: z.literal("comment"), id: z.number().int().positive(), created_at_i: z.number().positive(), text: z.string(),
});

function readPost(value: unknown) {
  const parsed = comment.safeParse(value);
  if (!parsed.success) return [];
  const { id, created_at_i, text } = parsed.data;
  const first = decodeCharacters(text.split(/<p>|<br\s*\/?>|\n/i, 1)[0].replace(/<[^>]*>/g, ""));
  const [company, ...parts] = first.split("|").map(s => s.trim()).filter(Boolean);
  const title = parts.find(part => role.test(part) && !/^https?:/i.test(part));
  if (!company || !title || company.length > 100 || title.length > 200) return [];
  const places = parts.filter(part => part !== title && !role.test(part) && !nonLocation.test(part) && part.length < 85);
  const link = "https://news.ycombinator.com/item?id=" + id;
  // Only pick a single unambiguous ATS application. Otherwise keep the original post.
  const applications = new Set<string>();
  for (const [, href] of text.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["']/gi)) {
    const url = secureListingLink(decodeCharacters(href));
    if (url && /^https:\/\/(?:(?:boards|job-boards)\.greenhouse\.io\/[^/]+\/jobs\/\d+|jobs\.(?:ashbyhq\.com|(?:eu\.)?lever\.co)\/[^/]+\/[a-f0-9-]{32,36})(?:[?#/]|$)/i.test(url)) {
      applications.add(url);
    }
  }
  return normalizePosting("HN Who is hiring", null, link, {
    board: company, title, locations: places, workplaceType: places.join(" "),
    annualSalaries: [], publishedAt: dateValue(created_at_i),
  }, text, undefined, applications.size === 1 ? [...applications][0] : undefined);
}

export async function loadHiringThread() {
  const signal = AbortSignal.timeout(30_000);
  async function read(path: string) {
    const response = await fetch("https://hn.algolia.com/api/v1/" + path, { signal, redirect: "error", cache: "no-store" });
    if (!response.ok) throw new Error("HN hiring thread unavailable");
    return response.json();
  }
  const result = await read("search_by_date?tags=story,author_whoishiring&hitsPerPage=10");
  const { hits } = z.object({ hits: z.array(z.object({ objectID: z.string(), title: z.string().nullable() })) }).parse(result);
  const latest = hits.find(hit => heading.test(hit.title ?? "") && /^\d+$/.test(hit.objectID));
  if (!latest) throw new Error("No monthly HN hiring thread found");
  const thread = z.object({ title: z.string().regex(heading), children: z.array(z.unknown()) }).parse(await read("items/" + latest.objectID));
  return { jobs: thread.children.flatMap(readPost), partial: false };
}
