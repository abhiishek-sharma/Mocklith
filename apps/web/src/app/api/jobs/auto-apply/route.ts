import { randomUUID } from "node:crypto";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { z } from "zod";
import { screenBatch } from "@/lib/auto-apply/screening";
import { getEmployerJobs, openDescription } from "@/lib/employer-jobs";
import { countryCode } from "@/lib/job-eligibility";
import { loadJSearch, refreshJobPortal } from "@/lib/job-portal-feeds";
import { searchPublicBoards } from "@/lib/job-feeds";
import { compareJobListings, jobRoleQueries, type JobPosting } from "@/lib/job-search";
import { applyOne, portalHome, portalMatches, type Contact } from "@/lib/auto-apply/browser";
import {
  applicationKey, careerForm, destination, matchesPreferences, portals, preferencesSchema, workplaceEvidence,
  type Match, type Portal, type Preferences, type Preview,
} from "@/lib/auto-apply/matching";

export const runtime = "nodejs";

type Session = {
  browser?: Browser;
  pages: Partial<Record<Portal, Page>>;
  matches: Map<string, Match>;
  attempted: Set<string>;
  expires?: ReturnType<typeof setTimeout>;
  busy?: boolean;
};
const local = globalThis as typeof globalThis & { mocklithApplications?: Map<string, Session> };
const sessions = local.mocklithApplications ??= new Map<string, Session>();
const requestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("connect"), portal: z.enum(portals) }),
  z.object({ action: z.literal("preview"), prefs: preferencesSchema, authorized: z.literal(true) }),
  z.object({ action: z.literal("apply"), token: z.string().uuid(), confirmed: z.literal(true) }),
  z.object({ action: z.literal("disconnect") }),
  z.object({ action: z.literal("capabilities") }),
]);
const contactSchema = z.object({
  first: z.string().trim().min(1).max(80), last: z.string().trim().min(1).max(80),
  email: z.string().email().max(254), phone: z.string().trim().regex(/^[+()0-9 .-]{7,30}$/),
});

function result(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}
const fail = (detail: string, status = 400) => result({ detail }, status);

async function close(id: string, session: Session) {
  clearTimeout(session.expires);
  sessions.delete(id);
  await session.browser?.close().catch(() => {});
}

async function newContext(session: Session): Promise<BrowserContext> {
  if (!session.browser?.isConnected()) {
    session.browser = await chromium.launch({ channel: "chrome", headless: false, chromiumSandbox: true });
  }
  return session.browser.newContext({ acceptDownloads: false });
}

async function preview(session: Session, prefs: Preferences, localKey: string, owner: string): Promise<Preview> {
  const notes: string[] = [];
  session.matches.clear();
  const pending: Match[] = [];
  const found = new Set<string>();
  const manual = new Map<string, JobPosting>();
  const query = prefs.keywords[0] || jobRoleQueries({ roles: prefs.roles })[0] || "";
  const key = process.env.JSEARCH_API_KEY?.trim() || localKey;
  const publishers = [...new Set(prefs.publishers)];
  const country = countryCode(prefs.country)?.toLowerCase();
  const market = prefs.locations[0] || prefs.country;
  const feeds = new Map<string, JobPosting[]>();
  if (publishers.length && (!key || !country)) notes.push("Add your JSearch key and choose a supported country.");
  if (key && country) {
    // Bound simultaneous provider requests, reuse cached searches for one hour.
    for (let index = 0; index < publishers.length; index += 3) {
      await Promise.all(publishers.slice(index, index + 3).map(async publisher => {
        try {
          const cacheKey = JSON.stringify(["direct", localKey ? owner : "server", publisher, query, market, country]);
          const data = await refreshJobPortal("JSearch", cacheKey, () => loadJSearch(key, query, market, country, publisher, true));
          if (data.partial) notes.push(publisher + " returned partial results.");
          feeds.set(publisher, data.jobs);
        } catch {
          notes.push("Could not search " + publisher + ". Check your JSearch key and available requests.");
        }
      }));
    }
  }
  for (const source of new Set([...prefs.sources, ...publishers])) {
    let jobs: JobPosting[];
    if (source === "Career pages") {
      const available = await getEmployerJobs(2500);
      jobs = available.jobs;
      if (available.loading) notes.push("Career pages are still refreshing. Check again later for more matches.");
    } else if (source === "Job boards") {
      const boards = await searchPublicBoards(query, prefs.country);
      jobs = boards.jobs;
      if (boards.sources.length) notes.push("Searched " + boards.sources.join(", ") + ".");
      if (boards.unavailable.length) notes.push("Limited or unavailable results from " + boards.unavailable.join(", ") + ".");
    } else if (source === "Hirist" || source === "iimjobs" || source === "Naukri" || source === "Instahyre") {
      const page = session.pages[source];
      if (!page || page.isClosed()) {
        notes.push("Connect " + source + " and keep the results tab open.");
        continue;
      }
      jobs = await portalMatches(page, source, prefs).catch(() => []);
      if (!jobs.length) notes.push(source + " found no accessible matches. Check sign-in and open search results in the connected tab.");
    } else {
      if (!feeds.has(source)) continue;
      jobs = feeds.get(source)!;
      notes.push(source + " · " + jobs.length + (jobs.length === 1 ? " listing" : " listings") + " from JSearch before filtering.");
    }
    const target = portals.find(portal => portal === source) ?? "Career pages";
    const matches = jobs.filter(job => matchesPreferences(job, prefs)).sort(compareJobListings);
    let count = 0;
    let links = 0;
    for (const listing of matches) {
      const job = target === "Career pages" ? careerForm(listing) : listing;
      if (destination(job.applyUrl) !== target) {
        if (links < 40 && !manual.has(listing.id)) {
          manual.set(listing.id, { ...listing, description: undefined, employerBoardKey: undefined });
          links++;
        }
        continue;
      }
      const key = applicationKey(job);
      if (count >= 40 || session.attempted.has(key) || found.has(key)) continue;
      found.add(key);
      const token = randomUUID();
      pending.push({ token, source: target, job });
      count++;
    }
  }
  const screened: NonNullable<Preview["screened"]> = [];
  const inputs = prefs.screen ? pending.map(({ job }) =>
    workplaceEvidence(job.employerBoardKey ? openDescription(job) : job)) : [];
  const decisions = prefs.screen ? await screenBatch(inputs, prefs) : [];
  pending.forEach(({ token, source, job }, i) => {
    const clean = { ...job, workplaceType: inputs[i]?.workplaceType ?? job.workplaceType, description: undefined, employerBoardKey: undefined };
    const verdict = decisions[i];
    if (prefs.screen && verdict?.status !== "candidate") {
      screened.push({ job: clean, reason: verdict?.reason ?? "Check eligibility.", status: verdict?.status ?? "review" });
      return;
    }
    session.matches.set(token, { token, source, job: clean });
  });
  screened.sort((a,b) => Number(b.reason.startsWith("Priority review")) - Number(a.reason.startsWith("Priority review")));
  if (prefs.screen) notes.push("Screening suggests roles for your review. Confirm each listing and résumé before submitting.");
  const matches = [...session.matches.values()];
  const selected = new Set(matches.map(match => match.job.id));
  return { matches, screened, manual: [...manual.values()].filter(job => !selected.has(job.id)), notes };
}

export async function POST(request: Request) {
  const host = request.headers.get("host");
  const owner = request.headers.get("x-mocklith-apply") ?? "";
  if (process.env.NODE_ENV !== "development" && process.env.MOCKLITH_LOCAL_BROWSER !== "1") {
    return fail("Open the local desktop version of Mocklith to use Auto Apply.", 403);
  }
  if (!host || !/^(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(host) || request.headers.get("origin") !== "http://" + host ||
    request.headers.get("sec-fetch-site") !== "same-origin" || !z.string().uuid().safeParse(owner).success) {
    return fail("Auto Apply is only available on this computer.", 403);
  }
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data") ||
    Number(request.headers.get("content-length") ?? Infinity) > 6_000_000) return fail("Check the request and résumé size.", 413);
  const form = await request.formData().catch(() => null);
  if (!form) return fail("Missing application details.");
  let payload: unknown;
  try { payload = JSON.parse(String(form.get("request"))); } catch { return fail("Invalid request."); }
  const parsed = requestSchema.safeParse(payload);
  if (!parsed.success) return fail("Check your role, experience, country and permissions.");
  const command = parsed.data;
  if (command.action === "capabilities") return result({ jsearch: !!process.env.JSEARCH_API_KEY?.trim() });
  const session: Session = sessions.get(owner) ?? { pages: {}, matches: new Map(), attempted: new Set() };
  if (session.busy) return fail("A request is already in progress.", 409);
  if (command.action === "disconnect") {
    await close(owner, session);
    return result({ closed: true });
  }
  if (!sessions.has(owner) && sessions.size >= 8) return fail("Close an unused Auto Apply session first.", 429);
  sessions.set(owner, session);
  session.busy = true;
  clearTimeout(session.expires);
  try {
    if (command.action === "connect") {
      const portal = command.portal;
      const current = session.pages[portal];
      if (current && !current.isClosed()) await current.bringToFront();
      else {
        const context = await newContext(session);
        const page = await context.newPage();
        await page.goto(portalHome[portal], { waitUntil: "domcontentloaded", timeout: 25000 }).catch(() => {});
        session.pages[portal] = page;
      }
      return result({ opened: portal });
    }
    if (command.action === "preview") {
      const key = form.get("portalKey") ?? "";
      if (typeof key !== "string" || (key && !/^[!-~]{1,512}$/.test(key))) return fail("Check your JSearch API key.");
      return result(await preview(session, command.prefs, key, owner));
    }
    const match = session.matches.get(command.token);
    if (!match || session.attempted.has(applicationKey(match.job))) return fail("Preview expired or already attempted. Refresh matches.", 409);
    if (match.job.expiresAt && match.job.expiresAt <= Date.now()) return fail("This listing has expired.");
    let contact: Contact | undefined;
    let context: BrowserContext;
    if (match.source === "Career pages") {
      const fields = contactSchema.safeParse(Object.fromEntries(form));
      const file = form.get("resume");
      if (!fields.success || !file || typeof file === "string" || file.size > 5_000_000 ||
        !((await file.slice(0, 5).text()) === "%PDF-")) return fail("Provide your name, email, phone and a PDF up to 5 MB.");
      contact = { ...fields.data, resume: Buffer.from(await file.arrayBuffer()) };
      context = await newContext(session);
    } else {
      const tab = session.pages[match.source];
      if (!tab || tab.isClosed()) return fail("Reconnect your portal and refresh the matches.");
      context = tab.context();
    }
    const page = await context.newPage();
    session.matches.delete(match.token);
    const key = applicationKey(match.job);
    session.attempted.add(key);
    const outcome = await applyOne(page, match, contact);
    if (outcome.state === "submitted") {
      if (contact) await context.close().catch(() => {});
      else await page.close().catch(() => {});
    }
    if (outcome.state === "review") session.attempted.delete(key);
    return result(outcome);
  } catch {
    return fail("Could not open the local browser or job source. Check Chrome and refresh your matches.", 503);
  } finally {
    session.busy = false;
    session.expires = setTimeout(() => void close(owner, session), 30 * 60_000);
    session.expires.unref();
  }
}
