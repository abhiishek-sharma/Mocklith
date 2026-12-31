import { buildJobFitProfile } from "./job-fit";
import type { JobPosting } from "./job-search";

interface Part {
  mimeType?: string;
  body?: { data?: string };
  parts?: Part[];
  headers?: { name: string; value: string }[];
}
interface Message { internalDate: string; payload: Part }
const providers = ["linkedin.com", "wellfound.com", "instahyre.com"];
const belongs = (host: string, domain: string) => host === domain || host.endsWith("." + domain);
function content(part: Part): string {
  if (part.parts) return part.parts.map(content).join("\n");
  if (!part.mimeType?.startsWith("text/")) return "";
  return Buffer.from(part.body?.data ?? "", "base64url").toString().slice(0, 300000);
}

export function parseMail(message: Message, employers: Record<string, string>) {
  const jobs: JobPosting[] = [];
  const decisions: { company: string; received: number }[] = [];
  const received = Number(message.internalDate);
  const header = (key: string) => message.payload.headers?.find(h => h.name.toLowerCase() === key)?.value ?? "";
  const sender = header("from").toLowerCase().match(/@([\w.-]+)>?\s*$/)?.[1];
  const auth = header("authentication-results").toLowerCase();
  if (!sender || !/^mx\.google\.com;/.test(auth) ||
    auth.match(/\bdmarc=pass\b[^;]*?header\.from=([\w.-]+)/)?.[1] !== sender || !Number.isFinite(received)) return { jobs, decisions };
  const body = content(message.payload);
  const provider = providers.find(p => belongs(sender, p));
  if (provider) {
    for (const a of body.matchAll(/<a\b[^>]*?\bhref=["'](https:\/\/[^"'\s]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
      if (!URL.canParse(a[1])) continue;
      const url = new URL(a[1]);
      if (!belongs(url.hostname, provider) || url.username || url.password || url.port ||
        !/^\/(?:comm\/)?(?:jobs?\/(?:view\/)?|[\w-]+-job-at-)[\w-]*\d/i.test(url.pathname)) continue;
      const title = a[2].replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim().slice(0, 160);
      if (!title || /^(?:view|apply|see all)\b/i.test(title)) continue;
      const id = url.origin + url.pathname.replace(/^\/comm\//, "/");
      jobs.push({ id, title, board: provider, source: "Job alert", jobUrl: id, applyUrl: id, locations: [],
        minimumYears: null, workplaceType: "", annualSalaries: [], firstSeenAt: received, skills: buildJobFitProfile(title).skills });
    }
  } else {
    const company = Object.hasOwn(employers, sender) && employers[sender];
    const subject = header("subject").trim().toLowerCase();
    const text = body.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").split(/-----Original Message-----|On .{1,90} wrote:/i)[0];
    if (company && ["application update from ", "your application at ", "your application to "].some(prefix => subject === prefix + company.toLowerCase())
      && /\b(?:we (?:have decided|decided) not to (?:move forward|proceed) with your application|your application (?:was|has been) unsuccessful)\b/i.test(text))
      decisions.push({ company, received });
  }
  return { jobs, decisions };
}

export async function readJobMail() {
  const { MOCKLITH_GMAIL_CLIENT_ID: client_id, MOCKLITH_GMAIL_CLIENT_SECRET: client_secret,
    MOCKLITH_GMAIL_REFRESH_TOKEN: refresh_token } = process.env;
  if (!client_id || !client_secret || !refresh_token) throw Error();
  const signal = AbortSignal.timeout(20000);
  const response = await fetch("https://oauth2.googleapis.com/token", { method: "POST", signal,
    body: new URLSearchParams({ client_id, client_secret, refresh_token, grant_type: "refresh_token" }), cache: "no-store" });
  if (!response.ok) throw Error();
  const token = await response.json();
  if (!token.access_token || token.scope !== "https://www.googleapis.com/auth/gmail.readonly") throw Error();
  async function read(path: string) {
    const result = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages" + path,
      { headers: { Authorization: "Bearer " + token.access_token }, signal, cache: "no-store", redirect: "error" });
    if (!result.ok) throw Error();
    return result.json();
  }
  const list = await read("?q=label%3AMocklith%20newer_than%3A7d&maxResults=40");
  const employers = JSON.parse(process.env.MOCKLITH_MAIL_EMPLOYERS || "{}");
  const jobs: JobPosting[] = [];
  const decisions: { company: string; received: number }[] = [];
  for (const { id } of list.messages ?? []) {
    const result = parseMail(await read("/" + encodeURIComponent(id) + "?format=full"), employers);
    jobs.push(...result.jobs);
    decisions.push(...result.decisions);
  }
  return { jobs, decisions };
}
