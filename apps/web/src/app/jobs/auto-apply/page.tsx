"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, ExternalLink, Loader2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { RoleChoices } from "@/components/jobs/role-picker";
import { readPlaces } from "@/components/jobs/job-filters";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { readApiResult } from "@/lib/api-client";
import { db } from "@/lib/db/dexie";
import { extraPublishers, type ExtraPublisher } from "@/lib/job-source-catalog";
import { jobRoleQueries } from "@/lib/job-search";
import { countryName } from "@/lib/job-eligibility";
import { applicationKey, sources, type Match, type Outcome, type Portal, type Preferences, type Preview } from "@/lib/auto-apply/matching";
import { cn } from "@/lib/utils";

const panel = "editorial-panel min-w-0 space-y-4 p-5 sm:p-6";
const label = "grid min-w-0 content-start gap-1.5 text-sm font-semibold";
const line = "flex items-start gap-2 py-1 text-sm leading-6";
const hints = {
  Naukri: "Sign in to search your recommended jobs or an open results page.",
  Instahyre: "Sign in to search linked opportunities. Jobs shown only in pop-ups need manual review.",
  Hirist: "Tech jobs. Connect only with portal permission.",
  iimjobs: "Management, finance and product roles. Portal permission required.",
  "Career pages": "Greenhouse, Lever, Ashby, Workable and Recruitee. Other forms open manually.",
  "Job boards": "Hacker News, Who is hiring, Arbeitnow, Jobicy, Himalayas, Remote OK, We Work Remotely, Working Nomads, Remotive and Youth4work in India.",
};

function manualSearch(term: string, location: string) {
  const q = encodeURIComponent(term);
  const place = encodeURIComponent(location);
  const slug = term.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return {
    LinkedIn: "https://www.linkedin.com/jobs/search/?keywords=" + q + "&location=" + place,
    Indeed: "https://www.indeed.com/jobs?q=" + q + "&l=" + place,
    Foundit: "https://www.foundit.in/" + (slug ? "search/" + slug + "-jobs" : ""),
    TimesJobs: "https://www.timesjobs.com/job-search",
    Wellfound: "https://wellfound.com/jobs",
    Cutshort: "https://cutshort.io/jobs",
    Shine: "https://www.shine.com/",
    Internshala: "https://internshala.com/jobs/",
    "Y Combinator": "https://www.ycombinator.com/jobs",
  };
}

async function send<T>(command: object, fields = new FormData()): Promise<T> {
  let owner = sessionStorage.getItem("mocklith-apply");
  if (!owner) {
    owner = crypto.randomUUID();
    sessionStorage.setItem("mocklith-apply", owner);
  }
  fields.set("request", JSON.stringify(command));
  const response = await fetch("/api/jobs/auto-apply", {
    method: "POST", headers: { "X-Mocklith-Apply": owner }, body: fields,
  });
  // These statuses are returned by local validation before any browser action.
  if ("action" in command && command.action === "apply" && [400, 403, 409, 413, 429].includes(response.status)) {
    const { detail } = await response.json();
    return { state: "review", message: detail } as T;
  }
  return readApiResult<T>(response, "Could not reach your local Auto Apply session.");
}

async function record(match: Match, action: "reserve" | Outcome["state"]) {
  const key = applicationKey(match.job);
  return db.transaction("rw", db.jobSearch, db.jobApplications, async () => {
    const saved = await db.jobApplications.get(match.job.id);
    const ledger = await db.jobSearch.get("autoApply");
    const attempts = ledger?.id === "autoApply" ? ledger.attempts : {};
    if (action === "reserve" && (attempts[key] || (saved && saved.status !== "saved"))) return false;
    if (action === "review") delete attempts[key];
    else attempts[key] = action;
    await db.jobSearch.put({ id: "autoApply", attempts });
    if (action === "submitted") {
      await db.jobApplications.put({ ...saved, job: match.job, id: match.job.id, updatedAt: new Date().toISOString(), status: "submitted" });
    }
    return true;
  });
}

export default function AutoApplyPage() {
  const [selected, setSelected] = useState<Preferences["sources"]>([]);
  const [serverKey, setServerKey] = useState(false);
  const [localKey, setLocalKey] = useState("");
  const [keyInput, setKeyInput] = useState("");
  const [remember, setRemember] = useState(false);
  const jsearch = serverKey || !!localKey;
  const [publishers, setPublishers] = useState<ExtraPublisher[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [terms, setTerms] = useState("");
  const [years, setYears] = useState("");
  const [locations, setLocations] = useState("");
  const [remote, setRemote] = useState(true);
  const [country, setCountry] = useState("");
  const [screen, setScreen] = useState(false);
  const [skills, setSkills] = useState("");
  const [rights, setRights] = useState<NonNullable<Preferences["screen"]>["workRights"]>("unknown");
  const [fullTime, setFullTime] = useState(false);
  const [minimum, setMinimum] = useState("");
  const [currency, setCurrency] = useState("");
  const [resume, setResume] = useState<File>();
  const [opened, setOpened] = useState<Portal[]>([]);
  const [preview, setPreview] = useState<Preview>();
  const [chosen, setChosen] = useState<string[]>([]);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [authorized, setAuthorized] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const stop = useRef(false);
  const pending = preview?.matches.filter(m => chosen.includes(m.token) && !outcomes[m.token]) ?? [];
  const links = manualSearch(terms.split(",")[0].trim() || jobRoleQueries({ roles })[0] || "", locations.split(",")[0].trim() || country);
  const needsContact = pending.some(match => match.source === "Career pages");

  useEffect(() => {
    let active = true;
    void send<{ jsearch: boolean }>({ action: "capabilities" }).then(data => {
      if (active) setServerKey(data.jsearch);
    }).catch(() => {});
    void db.jobSearch.get("portalKey").then(entry => {
      if (active && entry?.id === "portalKey") {
        setLocalKey(entry.key);
        setRemember(true);
      }
    }).catch(() => setError("Could not read the saved job search key."));
    void Promise.all([db.jobSearch.get("filters"), db.jobSearch.get("resume")]).then(([saved, cv]) => {
      if (!active) return;
      if (saved?.id === "filters") {
        const filters = saved.filters;
        setRoles(filters.roles ?? []);
        setTerms(filters.keywords);
        setYears(filters.experience);
        setLocations(filters.locations.filter(place => !/^remote$/i.test(place)).join(", "));
        setRemote(filters.locations.includes("Remote") || filters.workplace === "Remote");
        setCountry(filters.workFromCountry || "");
        setCurrency(filters.currency || "");
      }
      if (cv?.id === "resume" && cv.matchProfile) setSkills(cv.matchProfile.skills.join(", "));
      if (cv?.id === "resume" && cv.file.type === "application/pdf") setResume(cv.file);
    }).catch(() => setError("Could not load preferences. Enter them below."));
    return () => { active = false; stop.current = true; };
  }, []);

  async function run(message: string, task: () => Promise<void>) {
    setBusy(message);
    setError("");
    try { await task(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Something went wrong. Try again."); }
    finally { setBusy(""); }
  }

  function configureKey(value: string) {
    const key = value.trim();
    if (value && !/^[!-~]{1,512}$/.test(key)) return setError("Enter a JSearch key without spaces.");
    void run("Updating portal search", async () => {
      if (key && remember) await db.jobSearch.put({ id: "portalKey", key });
      else await db.jobSearch.delete("portalKey");
      setLocalKey(key);
      setKeyInput("");
      if (!key) { setPublishers([]); setRemember(false); }
    });
  }

  function connect(portal: Portal) {
    void run("Opening " + portal, async () => {
      await send({ action: "connect", portal });
      setOpened([...new Set([...opened, portal])]);
    });
  }

  function search(event: FormEvent) {
    event.preventDefault();
    const keywords = terms.split(",").map(v => v.trim()).filter(Boolean);
    if (!roles.length && !keywords.length) return setError("Choose a role or enter at least one title or keyword.");
    if (!countryName(country)) return setError("Enter your country of work, such as India.");
    if (keywords.length > 10) return setError("Use up to 10 titles or keywords.");
    const prefs: Preferences = { sources: selected, publishers, roles, keywords, locations: readPlaces(locations), remote, country, years: Number(years) };
    if (screen) {
      const tags = [...new Set(skills.split(",").map(s => s.trim()).filter(Boolean))];
      if (tags.length < 2 || tags.length > 50 || tags.some(t => t.length > 64))
        return setError("Enter 2 to 50 skills, each up to 64 characters.");
      prefs.screen = { skills: tags, workRights: rights, fullTime, minimum: Number(minimum), currency };
    }
    void run("Finding matching roles", async () => {
      const fields = new FormData();
      if (publishers.length && localKey && !serverKey) fields.set("portalKey", localKey);
      const result = await send<Preview>({ action: "preview", prefs, authorized }, fields);
      const [saved, ledger] = await Promise.all([db.jobApplications.toArray(), db.jobSearch.get("autoApply")]);
      const applied = new Set(saved.filter(a => a.status !== "saved").map(a => a.id));
      const matches = result.matches.filter(m => !applied.has(m.job.id) &&
        !(ledger?.id === "autoApply" && ledger.attempts[applicationKey(m.job)]));
      if (matches.length < result.matches.length) result.notes.push("Previously attempted jobs were skipped to avoid repeat applications.");
      setPreview({ ...result, matches, screened: result.screened?.filter(m => !applied.has(m.job.id) &&
        !(ledger?.id === "autoApply" && ledger.attempts[applicationKey(m.job)])), manual: result.manual?.filter(job => !applied.has(job.id)) });
      setOutcomes({});
      setChosen([]);
      setConfirmed(false);
      window.scrollTo(0, 0);
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmed || !pending.length || busy) return;
    if (needsContact && (!resume || resume.size > 5_000_000)) return setError("Choose a PDF résumé up to 5 MB.");
    const contact = new FormData(event.currentTarget);
    if (needsContact && !/^[+()0-9 .-]{7,30}$/.test(String(contact.get("phone")))) return setError("Check your phone number.");

    stop.current = false;
    void run("Preparing the selected jobs", async () => {
      if (needsContact && resume && await resume.slice(0, 5).text() !== "%PDF-") throw new Error("Choose a valid PDF résumé.");
      for (const [index, match] of pending.entries()) {
        if (stop.current) break;
        setBusy(`Applying to ${index + 1} of ${pending.length} · ${match.job.board}`);
        const data = new FormData();
        if (match.source === "Career pages" && resume) {
          for (const field of ["first", "last", "email", "phone"]) data.set(field, contact.get(field) ?? "");
          data.set("resume", resume, "resume.pdf");
        }
        const reserved = await record(match, "reserve");
        let outcome: Outcome = { state: "unknown", message: "Another session already attempted this application." };
        if (reserved) {
          try {
            outcome = await send<Outcome>({ action: "apply", token: match.token, confirmed }, data);
          } catch (cause) {
            const detail = cause instanceof Error ? cause.message : "Connection interrupted.";
            outcome = { state: "unknown", message: detail + " Verify on the site before applying again." };
          }
          await record(match, outcome.state);
        }
        setOutcomes(old => ({ ...old, [match.token]: outcome }));
        if (outcome.state === "unknown") break;
      }
      setConfirmed(false);
    });
  }

  return (
    <WorkspacePage title="Auto Apply" subtitle="Choose roles, review matches, then submit your selection in one batch."
      back={<Link href="/jobs" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-brand"><ArrowLeft className="size-4" /> Manual job board</Link>}>
      <div className="space-y-4 pb-8">
        {!preview ? (
          <form onSubmit={search}>
            <fieldset disabled={!!busy} className="grid min-w-0 gap-5 lg:grid-cols-[.92fr_1.08fr]">
              <div className={panel}>
                <h2 className="display-title text-2xl">1. Where should we look?</h2>
                <p className="text-sm text-body">Use Chrome on this computer. For job portals, create or sign in to your account in the window that opens. Keep it open while applying.</p>
                <div className="grid gap-3 sm:grid-cols-2">
                {sources.map(source => {
                  const active = selected.includes(source);
                  return <div key={source} className={cn("rounded-xl border border-edge p-3", (source === "Job boards" || source === "Career pages") && "sm:col-span-2", active && "border-brand/35 bg-sage")}>
                    <label className="flex cursor-pointer items-start gap-3">
                      <input type="checkbox" className="mt-1 size-4 shrink-0" checked={active} aria-label={source}
                        onChange={() => setSelected(active ? selected.filter(id => id !== source) : [...selected, source])} />
                      <span><b>{source}</b><span className="mt-1 block text-sm text-body">{hints[source]}</span></span>
                    </label>
                    {active && source !== "Career pages" && source !== "Job boards" && <Button type="button" className="mt-3" variant="secondary" onClick={() => connect(source)}>
                      {opened.includes(source) ? "Return to " : "Connect "}{source} <ExternalLink className="size-4" aria-hidden />
                    </Button>}
                  </div>;
                })}
                </div>
                <details className="rounded-xl border border-edge p-3 text-sm" open={jsearch || undefined}>
                  <summary className="cursor-pointer font-bold text-brand">Search more portals · {jsearch ? publishers.length + " selected" : "Setup required"}</summary>
                  {jsearch ? <>
                    {!serverKey && <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <span>{remember ? "Key saved in this browser" : "Key set for this page"}</span>
                      <Button type="button" variant="outline" size="sm" onClick={() => configureKey("")}>Remove key</Button>
                    </div>}
                    <p className="mt-2 text-body">JSearch uses your first term and location. Each selected portal uses up to one request per preview, cached for an hour. Coverage varies.</p>
                    <div className="mt-2 grid gap-1 sm:grid-cols-2">
                      {extraPublishers.map(site => <label className="flex min-h-9 cursor-pointer items-center gap-2" key={site}>
                        <input type="checkbox" className="size-4" checked={publishers.includes(site)}
                          onChange={e => setPublishers(e.target.checked ? [...publishers, site] : publishers.filter(name => name !== site))} />{site}
                      </label>)}
                    </div>
                  </> : <div className="mt-3 space-y-2">
                    <p className="text-body">Search {extraPublishers.join(", ")} with your own <a href="https://www.openwebninja.com/api/jsearch" target="_blank" rel="noreferrer" className="font-semibold text-brand underline">JSearch API key</a>. The public job boards above work without a key.</p>
                    <label className={label}>JSearch API key
                      <Input type="password" autoComplete="off" maxLength={512} placeholder="Paste your key" value={keyInput}
                        onChange={e => setKeyInput(e.target.value)} onKeyDown={e => {
                          if (e.key === "Enter") { e.preventDefault(); if (keyInput.trim()) configureKey(keyInput); }
                        }} />
                    </label>
                    <label className={line}><input type="checkbox" className="mt-1 size-4 shrink-0" checked={remember} onChange={e => setRemember(e.target.checked)} />
                      Remember on this device in browser storage. Anyone with access to this browser profile can use the key.</label>
                    <Button type="button" variant="outline" disabled={!keyInput.trim()} onClick={() => configureKey(keyInput)}>Use key</Button>
                    <p className="text-body">Your key is used only when you preview selected portals. JSearch usage limits and charges may apply.</p>
                  </div>}
                  <p className="mt-2 text-body">Only supported direct employer forms can enter a batch. Other listings open manually. No portal password is shared.</p>
                </details>
                <p className="text-sm text-body">We use your first keyword or role for portal searches and check results against all your preferences. Keep your portal résumé current. Mocklith never asks for your password.</p>
              </div>
              <div className={panel}>
                <h2 className="display-title text-2xl">2. What fits you?</h2>
                <label className={label}>Job titles or keywords
                  <Input value={terms} onChange={e => setTerms(e.target.value)} placeholder="ML engineer, Python, data analyst" maxLength={300} />
                  <span className="font-normal text-body">Separate alternatives with commas. Any one can match.</span>
                </label>
                <details className="rounded-xl border border-edge p-3 text-sm">
                  <summary className="cursor-pointer font-semibold text-brand">{roles.length ? roles.length + " roles selected" : "Choose one or more roles"}</summary>
                  <RoleChoices selected={roles} onChange={setRoles} />
                </details>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={label}>Years of experience<Input type="number" required min={0} max={60} value={years} onChange={e => setYears(e.target.value)} placeholder="0 for fresher" /></label>
                  <label className={label}>Country you work from<Input required value={country} onChange={e => setCountry(e.target.value)} /></label>
                </div>
                <label className={label}>Preferred cities or countries<Input value={locations} onChange={e => setLocations(e.target.value)} placeholder="Noida, Bengaluru, Delhi NCR" /></label>
                <label className={line}><input type="checkbox" className="mt-1 size-4" checked={remote} onChange={e => setRemote(e.target.checked)} /> Include remote roles open to my country</label>
                <p className="text-sm text-body">{locations.trim() ? "City matches include office and hybrid roles." : remote ? "With no cities selected, only remote jobs will match." : "With no cities selected, search office and hybrid jobs everywhere."}</p>
                <div className="space-y-3 rounded-xl border border-edge p-4">
                  <label className={line}><input className="mt-1 size-4" type="checkbox" checked={screen} onChange={e => setScreen(e.target.checked)} />Screen matches before applying</label>
                  {screen && <>
                    <p className="text-sm text-body">Your private fit server receives target roles, skills and job excerpts. If you accept both local and remote work, a matching city can qualify without a work mode. Unclear matches stay out of the batch. You still approve every selection.</p>
                    <label className={label}>Skills on your résumé
                      <Input required value={skills} onChange={e => setSkills(e.target.value)} placeholder="Python, SQL, PyTorch" />
                    </label>
                    <label className={label}>Work authorization in your target country
                      <select className="rounded-xl border border-edge bg-white px-3 py-2" value={rights} onChange={e => setRights(e.target.value as typeof rights)}>
                        <option value="unknown">Check each listing</option>
                        <option value="authorized">Authorized without sponsorship</option>
                        <option value="sponsorship">I need sponsorship</option>
                      </select>
                    </label>
                    <label className={line}><input type="checkbox" className="mt-1 size-4" checked={fullTime} onChange={e => setFullTime(e.target.checked)} />Full-time only</label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className={label}>Minimum annual pay<Input type="number" min={0} max={1000000000} placeholder="Optional" value={minimum} onChange={e => setMinimum(e.target.value)} /></label>
                      <label className={label}>Currency<Input required={Number(minimum) > 0} placeholder="ISO code" pattern="[A-Z]{3}" maxLength={3} value={currency} onChange={e => setCurrency(e.target.value.toUpperCase())} /></label>
                    </div>
                  </>}
                </div>
                <label className={line}><input type="checkbox" required className="mt-1 size-4 shrink-0" checked={authorized} onChange={e => setAuthorized(e.target.checked)} />I have permission to automate the selected sources.</label>
                <Button type="submit" disabled={(!selected.length && !publishers.length) || !authorized || selected.some(s => s !== "Career pages" && s !== "Job boards" && !opened.includes(s))}>
                  Preview matches <ArrowRight className="size-4" />
                </Button>
                <div className="space-y-2 border-t border-edge pt-4">
                  <h3 className="font-semibold">Apply manually on other portals</h3>
                  <p className="text-sm text-body">Open a site yourself. LinkedIn, Indeed and Foundit use your first search term.</p>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(links).map(([site, url]) => <a key={site} href={url} rel="noreferrer" target="_blank"
                      className="inline-flex items-center gap-1 rounded-full border border-edge px-3 py-2 text-sm font-semibold text-brand hover:bg-sage">
                      {site} <ExternalLink className="size-3" aria-hidden />
                    </a>)}
                  </div>
                </div>
              </div>
            </fieldset>
          </form>
        ) : (
          <form className="space-y-4" onSubmit={submit}>
            <div className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="display-title text-2xl">{preview.matches.length ? "Review " + preview.matches.length + (preview.matches.length === 1 ? " match" : " matches") : "No Auto Apply matches"}</h2>
                <Button type="button" variant="outline" disabled={!!busy} onClick={() => { setPreview(undefined); setError(""); }}>Edit preferences</Button>
              </div>
              {preview.notes.map(note => <p className="text-sm text-body" key={note}>{note}</p>)}
              {!preview.matches.length && !preview.manual?.length && !preview.screened?.length && <p>No eligible listings yet. Try a broader title or change the results page in Chrome.</p>}
              <div className="max-h-[26rem] divide-y divide-edge overflow-y-auto">
                {preview.matches.map(({ token, job, source }) => (
                  <div key={token} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                      <input type="checkbox" className="mt-1 size-4 shrink-0" disabled={!!busy || !!outcomes[token]} checked={chosen.includes(token)}
                        aria-label={job.title + " at " + job.board}
                        onChange={e => { setChosen(e.target.checked ? [...chosen, token] : chosen.filter(id => id !== token)); setConfirmed(false); }}/>
                      <span className="min-w-0 break-words">
                        <b>{job.title}</b><span className="block text-sm text-body">{[job.board, job.locations.join(", "), screen ? job.workplaceType || "Work mode unspecified" : "", job.platform || source, job.minimumYears !== null ? job.minimumYears + "+ years" : "Experience unspecified"].filter(Boolean).join(" · ")}</span>
                        {outcomes[token] && <span role="status" className="mt-1 block font-semibold text-brand">{outcomes[token].message}</span>}
                      </span>
                    </label>
                    <a className="inline-flex items-center gap-1 text-sm font-semibold text-brand underline" href={job.applyUrl} target="_blank" rel="noreferrer">View job <ExternalLink className="size-4" /></a>
                  </div>
                ))}
              </div>
            </div>
            {!!preview.screened?.length && <details className={panel} open={!preview.matches.length}>
              <summary className="cursor-pointer font-bold text-brand">Outside the batch ({preview.screened.length})</summary>
              <div className="max-h-80 divide-y divide-edge overflow-y-auto">
                {preview.screened.map(({ job, status, reason }) => <a key={job.applyUrl} className="block py-3 text-sm" href={job.applyUrl} target="_blank" rel="noreferrer">
                  <b>{job.title} · {job.board}</b>
                  <span className="block text-body">{status === "skip" ? "Skip" : "Review"} · {reason}</span>
                </a>)}
              </div>
            </details>}
            {!!preview.manual?.length && <details className={panel} open={!preview.matches.length}>
              <summary className="cursor-pointer font-bold text-brand">Manual applications ({preview.manual.length})</summary>
              <p className="text-sm text-body">These jobs match your preferences. Open their application pages directly. They stay out of your automatic batch.</p>
              <div className="max-h-80 divide-y divide-edge overflow-y-auto">
                {preview.manual.map(job => <a key={job.id} href={job.applyUrl} target="_blank" rel="noreferrer"
                  className="flex items-center justify-between gap-3 py-3 text-sm hover:underline">
                  <span className="min-w-0 break-words"><b>{job.title}</b><span className="block text-body">{[job.board, job.locations.join(", "), job.platform || job.source].filter(Boolean).join(" · ")}</span></span>
                  <ExternalLink className="size-4 shrink-0" aria-hidden />
                </a>)}
              </div>
            </details>}
            {needsContact && <fieldset disabled={!!busy} className={panel}>
              <legend className="sr-only">Career page details</legend>
              <h2 className="display-title text-xl">Your career page application</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={label}>First name<Input name="first" autoComplete="given-name" required maxLength={80} /></label>
                <label className={label}>Last name<Input name="last" autoComplete="family-name" required maxLength={80} /></label>
                <label className={label}>Email<Input type="email" name="email" autoComplete="email" required maxLength={254} /></label>
                <label className={label}>Phone<Input type="tel" name="phone" autoComplete="tel" required maxLength={30} minLength={7} /></label>
              </div>
              <label className={label}>Résumé PDF · up to 5 MB
                {resume && <span className="font-normal text-body">Selected {resume.name}</span>}
                <input type="file" accept=".pdf,application/pdf" required={!resume} className="w-full min-w-0 text-sm" onChange={e => setResume(e.target.files?.[0])} />
              </label>
            </fieldset>}
            {pending.length > 0 && <div className={panel}>
              <label className={line}><input type="checkbox" className="mt-1 size-4 shrink-0" checked={confirmed} disabled={!!busy} onChange={e => setConfirmed(e.target.checked)} required />
                I authorize submission for the selected {pending.length === 1 ? "job" : "jobs"} using my profile or résumé. I’ve checked their requirements and allow automation on these sites.</label>
              <Button type="submit" disabled={!confirmed || !!busy}>Auto Apply to {pending.length} {pending.length === 1 ? "job" : "jobs"}</Button>
            </div>}
            {Object.keys(outcomes).length > 0 && <p role="status" className="flex items-center gap-2 font-bold text-brand"><Check className="size-5" />
              {Object.values(outcomes).filter(item => item.state === "submitted").length} confirmed · Check Saved for submitted jobs.</p>}
          </form>
        )}
        {busy && <p role="status" className="flex flex-wrap items-center gap-2"><Loader2 className="size-4 animate-spin"/>{busy}
          {preview && <Button variant="outline" onClick={() => { stop.current = true; }}>Stop after this job</Button>}
        </p>}
        {error && <Alert variant="error">{error}</Alert>}
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-body">
          <p className="max-w-2xl">Extra questions and verification stay in Chrome for you to finish. This session closes after 30 minutes of inactivity.</p>
          <Button variant="ghost" disabled={!!busy} onClick={() => void run("Closing Chrome session", async () => {
            await send({ action: "disconnect" });
            setOpened([]); setPreview(undefined); setAuthorized(false); setConfirmed(false);
          })}>Disconnect accounts</Button>
        </div>
      </div>
    </WorkspacePage>
  );
}
