import type { Page } from "playwright-core";
import { normalizePosting } from "../job-posting";
import { jobRoleQueries } from "../job-search";
import { destination, matchesPreferences, type Preferences, type Match, type Outcome, type Portal } from "./matching";

export const portalHome = {
  Naukri: "https://www.naukri.com/mnjuser/recommendedjobs",
  Instahyre: "https://www.instahyre.com/candidate/opportunities/",
  Hirist: "https://www.hirist.com/",
  iimjobs: "https://www.iimjobs.com/",
};
export interface Contact {
  first: string; last: string; email: string; phone: string; resume: Buffer;
}

export async function readPortal(page: Page, portal: Portal) {
  if (new URL(page.url()).origin !== new URL(portalHome[portal]).origin) return [];
  // Read only rendered listings. Credentials and other account data stay inside Chrome.
  const rows = await page.evaluate(() => {
    const results = [];
    for (const link of document.querySelectorAll<HTMLAnchorElement>("a[href]")) {
      if (!link.getClientRects().length || !/^\/(?:job-(?:listings-|\d+-)|j\/)/.test(link.pathname) || link.origin !== location.origin) continue;
      if (link.pathname.startsWith("/j/")) {
        const [heading, ...details] = link.innerText.split(/\n+/).map(item => item.trim()).filter(Boolean);
        const parts = heading?.split(/\s+[-–]\s+/) ?? [];
        const years = details.findIndex(line => /\b(?:years?|yrs?)\b/i.test(line));
        if (parts.length < 2 || years < 0) continue;
        results.push({ employer: parts[0].slice(0, 160), title: parts.slice(1).join(" - ").slice(0, 160),
          years: details[years], place: details[years + 1] ?? "", tags: details.slice(years + 2).join(", ").slice(0, 400),
          url: link.origin + link.pathname });
        if (results.length >= 100) break;
        continue;
      }
      const card = link.closest("article,.srp-jobtuple-wrapper,.cust-job-tuple,.recommended-jobs-list > div,.jobTuple,.job-card,.job-listing,.opportunity,.job-container,.employer-row,.job-search-card,li") ?? link;
      const read = (query: string) => card.querySelector<HTMLElement>(query)?.innerText.trim().slice(0, 400) ?? "";
      const heading = read(".title,.job-title,.designation,h2,h3,h4") || link.innerText.split("\n")[0].trim();
      const parts = heading.split(/\s+[-–]\s+/);
      const employer = read(".comp-name,.company-name,.employer-name,.company") ||
        (link.hostname.endsWith(".instahyre.com") && parts.length > 1 ? parts[0] : "");
      const title = parts.length > 1 && parts[0] === employer ? parts.slice(1).join(" - ") : heading;
      const place = read(".locWdth,.location,.job-location,.employer-locations,.locations");
      const years = read(".expwdth,.experience,.job-experience");
      const tags = read(".tags-gt,.skills,.keywords");
      if (title && title.length < 160 && employer) results.push({ title, employer, place, years, tags, url: link.origin + link.pathname });
      if (results.length >= 100) break;
    }
    return results;
  });
  return rows.flatMap(({ title, employer, place, years, tags, url }) => {
    if (destination(url) !== portal) return [];
    return normalizePosting(portal, null, url, {
      title, board: employer, locations: place ? [place] : [], workplaceType: place, annualSalaries: [],
    }, [years && "Experience: " + years, tags].filter(Boolean).join("\n"));
  });
}

const verification = 'input[type=password]:visible, iframe[src*="captcha"]:visible, input[autocomplete="one-time-code"]:visible';
const profileSelectors = {
  Naukri: 'a[href*="/mnjuser/profile"]:visible,.nI-gNb-drawer__icon:visible,.nI-gNb-drawer__bars:visible',
  Instahyre: 'a[href*="/candidate/profile"]:visible,a[href*="/logout"]:visible',
  Hirist: 'a[href^="/myprofile"]:visible,a[href^="/logout"]:visible',
  iimjobs: 'a[href^="/myprofile"]:visible,a[href^="/logout"]:visible',
};
const signedIn = async (page: Page, portal: Portal) =>
  await page.locator(profileSelectors[portal]).first().isVisible() ||
  await page.getByText(/^log ?out$/i).first().isVisible();

// Some recommendation feeds open dialogs instead of linking to the job.
// Try one normal search in the same signed-in context without replacing the user's tab.
export async function portalMatches(page: Page, portal: Portal, prefs: Preferences) {
  const origin = new URL(portalHome[portal]).origin;
  if (new URL(page.url()).origin !== origin || await page.locator(verification).count() || !await signedIn(page, portal)) return [];
  const jobs = await readPortal(page, portal);
  if (jobs.some(job => matchesPreferences(job, prefs))) return jobs;
  const term = prefs.keywords[0] || jobRoleQueries({ roles: prefs.roles })[0];
  const slug = term?.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!slug) return [];
  const searchPath = portal === "Hirist" || portal === "iimjobs"
    ? "/search/" + slug : "/" + slug + "-jobs" + (portal === "Instahyre" ? "/" : "");
  const url = new URL(searchPath, origin);
  if (portal === "Naukri") {
    url.searchParams.set("k", term);
    url.searchParams.set("experience", String(prefs.years));
  }
  const tab = await page.context().newPage();
  try {
    const response = await tab.goto(url.href, { waitUntil: "domcontentloaded", timeout: 15000 });
    if (!response?.ok() || new URL(tab.url()).origin !== origin) return [];
    await tab.locator('a[href*="/job-"]:visible,a[href^="/j/"]:visible').first().waitFor({ timeout: 5000 });
    if (await tab.locator(verification).count()) return [];
    return await readPortal(tab, portal);
  } finally {
    await tab.close().catch(() => {});
  }
}

const review = (message: string): Outcome => ({ state: "review", message });
const unknown: Outcome = { state: "unknown", message: "Check the application status on the site before trying again." };
const confirmed = /^(?:interest sent|application (?:submitted|received|sent)(?: successfully)?|applied(?: successfully)?|thank you for (?:applying|your application)|you have successfully applied)[!.]?(?:\s+to .+)?$/i;
const sameJob = (page: Page, expected: URL) => {
  const actual = new URL(page.url());
  return actual.origin === expected.origin && actual.pathname.replace(/\/$/, "") === expected.pathname.replace(/\/$/, "");
};

async function fillApplication(page: Page, contact: Contact) {
  const form = page.locator("form:visible").filter({ has: page.locator('input[type="file"]') });
  if (await form.count() !== 1) return false;
  const validTarget = await form.evaluate((node: HTMLFormElement) =>
    new URL(node.action || location.href, location.href).origin === location.origin && node.method !== "dialog");
  if (!validTarget) return false;
  const name = [contact.first, contact.last].join(" ");
  const values: Record<string, string> = {
    "first name": contact.first, "last name": contact.last, "full name": name, name,
    "email address": contact.email, email: contact.email, phone: contact.phone, "phone number": contact.phone,
  };
  const fields = form.locator("input:visible,textarea:visible,select:visible");
  const fill: { index: number; value: string }[] = [];
  for (let index = 0; index < await fields.count(); index++) {
    const field = fields.nth(index);
    const info = await field.evaluate((node: HTMLInputElement) => {
      const label = node.labels?.[0]?.innerText || node.getAttribute("aria-label") || node.placeholder || node.name || "";
      return { label: label.toLowerCase().replace(/[_*]+/g, " ").trim(), type: node.type,
        value: node.value };
    });
    if (["file", "submit", "button"].includes(info.type)) continue;
    if (["checkbox", "radio", "password"].includes(info.type)) return false;
    const value = Object.hasOwn(values, info.label) ? values[info.label] : undefined;
    // Extra questions may carry a preselected answer even when optional.
    if (!value || !["text", "email", "tel"].includes(info.type)) return false;
    if (value && info.value && info.value !== value) return false;
    if (value && !info.value) fill.push({ index, value });
  }
  if (!fill.some(item => item.value === contact.email) || !fill.some(item => item.value === name || item.value === contact.first)) return false;
  const upload = form.locator('input[type="file"]');
  if (await upload.count() !== 1 || !await upload.evaluate((node: HTMLInputElement) =>
    /resume|résumé|\bcv\b/i.test([node.name, node.id, node.labels?.[0]?.textContent, node.getAttribute("aria-label")].join(" ")))) return false;
  const formControls = form.locator("input,textarea,select,[role=checkbox],[role=radio],[contenteditable=true]");
  if (await form.locator('input[type=checkbox],input[type=radio],[role=checkbox],[role=radio],[contenteditable=true]').count()) return false;
  const controls = await formControls.count();
  for (const item of fill) await fields.nth(item.index).fill(item.value);
  await upload.setInputFiles({ name: "resume.pdf", mimeType: "application/pdf", buffer: contact.resume });
  // A résumé upload can add questions or change an autofilled field.
  if (await formControls.count() !== controls ||
      await form.locator('select,textarea,input[type=checkbox],input[type=radio],[role=checkbox],[role=radio],[contenteditable=true]').count()) return false;
  for (const item of fill) if (await fields.nth(item.index).inputValue() !== item.value) return false;
  return await form.evaluate((node: HTMLFormElement) => node.checkValidity());
}

export async function applyOne(page: Page, match: Match, contact?: Contact): Promise<Outcome> {
  const { job, source } = match;
  if (destination(job.applyUrl) !== source) return review("Unsupported form. Open the original job instead.");
  const expected = new URL(job.applyUrl);
  let attempted = false;
  try {
    page.setDefaultTimeout(5000);
    const response = await page.goto(expected.href, { waitUntil: "domcontentloaded", timeout: 20000 });
    if (!response?.ok() || !sameJob(page, expected)) return review("The listing moved or needs sign-in.");
    const challenge = page.locator(verification);
    const title = page.getByRole("heading").first();
    await title.waitFor({ state: "visible" });
    const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ").replace(/[–—]/g, "-");
    const expectedTitles = new Set([job.title, job.board + " - " + job.title, job.title + " - " + job.board].map(normalize));
    if (!expectedTitles.has(normalize(await title.innerText()))) return review("Check the current role title before applying.");
    if (await challenge.count() || await page.getByText(confirmed).first().isVisible()) return review("Check sign-in, verification or a previous application.");
    const career = source === "Career pages";
    if (career) {
      if (!contact || !await fillApplication(page, contact)) return review("Open the form to check required fields or consent.");
    } else {
      if (!await signedIn(page, source)) return review("Could not verify the signed-in profile. Check the portal tab.");
    }
    const control = career
      ? page.locator("form:visible").filter({ has: page.locator('input[type="file"]') }).getByRole("button", { name: /^(?:submit (?:my )?application|send application)$/i })
      : page.getByRole("button", { name: /^(apply|apply now|quick apply|(?:i['’]?m )?interested)$/i });
    if (!expectedTitles.has(normalize(await title.innerText())) || await page.getByText(confirmed).first().isVisible() ||
        await control.count() !== 1 || !await control.isEnabled() || await challenge.count() || !sameJob(page, expected)) {
      return review("Finish this application in the open tab.");
    }
    if (!await control.evaluate((node: HTMLButtonElement) => {
      const action = node.getAttribute("formaction") || node.form?.action || location.href;
      return new URL(action, location.href).origin === location.origin;
    })) return review("Review the external application link.");
    attempted = true;
    await control.click({ timeout: 5000 });
    await page.getByText(confirmed).first().waitFor({ state: "visible", timeout: 10000 });
    if (new URL(page.url()).origin !== expected.origin) return unknown;
    return { state: "submitted", message: "Submission confirmed by " + (job.platform ?? source) + "." };
  } catch {
    return attempted ? unknown : review("The job or its application form could not be verified.");
  }
}
