"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/input";
import { readApiResult } from "@/lib/api-client";
import { countryName } from "@/lib/job-eligibility";
import { jobRoles, type JobFitProfile } from "@/lib/job-fit";
import { RoleChoices } from "./role-picker";
import { companyStages } from "@/lib/job-shortlist";
import { defaultJobSearchFilters, jobWorkModes, type JobSearchFilters, type JobWatchStatus } from "@/lib/job-search";
import { fetchJobWatch } from "@/lib/job-watch-client";
import { readPlaces } from "./job-filters";

const emptyWatch: JobWatchStatus = { settings: null, latest: null, nextCheckAt: null, error: null };
const currencies = ["INR", "USD", "EUR", "GBP", "CAD", "AUD", "SGD", "AED"];

export function DailyShortlist({ profile, resumePicker, renderJobs, initialFilters }: {
  initialFilters?: JobSearchFilters;
  profile?: JobFitProfile;
  resumePicker: ReactNode;
  renderJobs: (jobs: NonNullable<JobWatchStatus["latest"]>["jobs"], newIds: Set<string>, filters: JobSearchFilters) => ReactNode;
}) {
  const [watch, setWatch] = useState<JobWatchStatus>();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const filters = watch?.settings?.filters;
  const revision = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      const current = revision.current;
      if (current % 2) return;
      try {
        const response = await fetchJobWatch({ signal: controller.signal }, true);
        const status = await readApiResult<JobWatchStatus>(response, "Could not load your shortlist.");
        if (!controller.signal.aborted && current === revision.current) {
          setWatch(status);
          setError((previous) => previous === "Could not load your shortlist." ? "" : previous);
        }
      } catch {
        if (!controller.signal.aborted && current === revision.current) setError("Could not load your shortlist.");
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, []);

  async function change(settings: JobWatchStatus["settings"]) {
    revision.current++;
    setBusy(true);
    setError("");
    try {
      const response = await fetchJobWatch({ method: "PUT", body: JSON.stringify(settings) }, true);
      setWatch(await readApiResult<JobWatchStatus>(response, "Could not change your shortlist."));
      setEditing(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not change your shortlist.");
    } finally {
      revision.current++;
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const get = (name: string) => String(form.get(name) ?? "").trim();
    const country = countryName(get("country"));
    if (!country) {
      setError("Enter a supported country, such as India, Germany or United States.");
      return;
    }
    if (!profile) {
      setError("Choose a résumé before starting your shortlist.");
      return;
    }
    const roles = form.getAll("role").map(String);
    const salary = get("salary");
    if (salary && !get("currency")) {
      setError("Choose a currency for your minimum annual pay.");
      return;
    }
    if (salary && (!/^\d+(?:\.\d+)?$/.test(salary) || Number(salary) <= 0 || Number(salary) > 1e12)) {
      setError("Enter an annual pay floor as a positive number.");
      return;
    }
    void change({
      hours: 24,
      filters: {
        ...defaultJobSearchFilters,
        keywords: get("keywords"),
        roles: roles.length ? roles : undefined,
        experience: get("experience"),
        workFromCountry: country,
        locations: readPlaces(get("places")),
        workplace: jobWorkModes.find((item) => item === get("workplace")),
        salary,
        currency: get("currency"),
        postedWithinDays: 7,
        resumeFit: profile,
        shortlist: {
          morning: true, web: form.has("web"), semantic: form.has("semantic"),
          sponsorship: form.get("sponsorship") === "on",
          companyStage: companyStages.find((item) => item === get("stage")),
          exclude: get("exclude").split(",").map((term) => term.trim().slice(0, 60)).filter(Boolean).slice(0, 8),
        },
      },
    });
  }

  const latest = watch?.latest;
  const newIds = new Set(latest?.newJobIds);
  const jobs = latest?.jobs ?? [];
  const priority = { "Strong fit": 2, Stretch: 1, Skip: 0 };
  const picks = [...jobs].sort((a, b) =>
    priority[b.assessment?.label ?? "Stretch"] - priority[a.assessment?.label ?? "Stretch"] ||
    Number(newIds.has(b.id)) - Number(newIds.has(a.id))).slice(0, 12);

  return (
    <section className="space-y-4" aria-labelledby="daily-title">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
        <div>
          <h2 id="daily-title" className="text-xl font-semibold text-slate-950">Daily shortlist</h2>
          <p className="mt-1 text-sm text-slate-600">Fresh roles matched to your résumé and search preferences.</p>
        </div>
        {filters && !editing && <Button variant="outline" onClick={() => setEditing(true)}>Edit preferences</Button>}
      </div>
      {error && <Alert variant="error">{error}</Alert>}
      {watch?.error && <Alert variant="error">{watch.error}</Alert>}
      {!watch && !error && <p role="status" className="text-sm text-slate-600">Loading your shortlist…</p>}

      {((watch ?? (error ? emptyWatch : undefined)) && (!filters || editing)) && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          {resumePicker}
          {profile && (
            <p className="text-sm text-slate-600">
              {profile.roles.length ? "Detected roles: " + profile.roles.map((role) => jobRoles[role as keyof typeof jobRoles] ?? role).join(", ") + ". " : ""}
              {profile.skills.length ? "Detected skills: " + profile.skills.join(", ") + "." : ""}
            </p>
          )}
          <form className="space-y-4 text-sm" onSubmit={save}>
            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className="mb-2 font-semibold">What kind of role do you want?</legend>
              <ShortlistRoles initial={filters?.roles} />
              <label>Required keywords<Input name="keywords" defaultValue={filters?.keywords} maxLength={100} placeholder="Optional, e.g. Python" /></label>
              <label>Years of relevant experience
                <Input name="experience" type="number" min={0} max={99} step={1} defaultValue={filters?.experience} placeholder="Optional" />
              </label>
            </fieldset>
            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className="mb-2 font-semibold">Where can you work?</legend>
              <label>Country you work from
                <Input name="country" defaultValue={filters?.workFromCountry ?? initialFilters?.workFromCountry ?? ""} maxLength={100} required />
              </label>
              <label>Preferred locations
                <Input name="places" defaultValue={filters?.locations.join(", ")} maxLength={300} placeholder="e.g. Delhi NCR, Remote" />
              </label>
              <label>Work setup
                <Select name="workplace" defaultValue={filters?.workplace ?? ""}>
                  <option value="">Any setup</option>
                  {jobWorkModes.map((mode) => <option key={mode}>{mode}</option>)}
                </Select>
              </label>
              <label className="flex items-center gap-2 self-end pb-2">
                <input name="sponsorship" type="checkbox" defaultChecked={filters?.shortlist?.sponsorship} /> I need visa sponsorship
              </label>
            </fieldset>
            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className="mb-2 font-semibold">What is your annual pay floor?</legend>
              <label>Minimum annual pay
                <Input name="salary" inputMode="decimal" defaultValue={filters?.salary} maxLength={16} placeholder="Optional" />
              </label>
              <label>Currency
                <Select name="currency" defaultValue={filters?.currency ?? initialFilters?.currency ?? ""}>
                  <option value="">Select currency</option>
                  {currencies.map((currency) => <option key={currency}>{currency}</option>)}
                </Select>
              </label>
            </fieldset>
            <label className="block">What company stage do you prefer?
              <Select name="stage" defaultValue={filters?.shortlist?.companyStage ?? ""}>
                <option value="">Any stage</option>
                {companyStages.map((stage) => <option key={stage}>{stage}</option>)}
              </Select>
            </label>
            <label className="block">Which companies or job titles should we skip?
              <Input name="exclude" defaultValue={filters?.shortlist?.exclude?.join(", ")} maxLength={488} placeholder="e.g. unpaid, internships, company name" />
              <span className="mt-1 block text-xs text-slate-600">Separate up to eight terms with commas.</span>
            </label>
            <div className="flex flex-wrap gap-2">
              <div className="space-y-2 text-sm">
                <p>Checks now and at 8 AM on the computer running Mocklith while it’s on.</p>
                <label className="block"><input type="checkbox" name="web" defaultChecked={filters?.shortlist?.web} /> Include configured web search providers (may use paid credits)</label>
                <label className="block"><input type="checkbox" name="semantic" defaultChecked={filters?.shortlist?.semantic} /> Send role names, skill tags and listings to the configured fit service. Rules apply if unavailable.</label>
              </div>
              <Button type="submit" disabled={busy || !profile}>{filters ? "Save preferences" : "Start daily shortlist"}</Button>
              {filters && <Button type="button" variant="outline" onClick={() => setEditing(false)}>Cancel</Button>}
            </div>
          </form>
        </div>
      )}

      {filters && !editing && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
            <p role="status">
              {latest ? `Last checked ${new Date(latest.checkedAt).toLocaleString()}` : "Your first scan is queued."}
              {watch?.nextCheckAt && ` · Next check ${new Date(watch.nextCheckAt).toLocaleString()}`}
            </p>
            <Button variant="outline" disabled={busy} onClick={() => void change(null)}>Stop daily shortlist</Button>
          </div>
          {latest && latest.unavailable.length > 0 && <p className="text-sm text-slate-600">Some sources are temporarily unavailable.</p>}
          {latest && !jobs.length && <p className="rounded-2xl border border-slate-200 bg-white p-5">No recent roles match these preferences yet.</p>}
          {picks.length > 0 && renderJobs(picks, newIds, filters)}
        </div>
      )}
    </section>
  );
}


function ShortlistRoles({ initial = [] }: { initial?: string[] }) {
  const [selected, setSelected] = useState(initial);
  return (
    <details className="col-span-full">
      <summary className="cursor-pointer font-medium text-brand">{selected.length ? selected.map(id => jobRoles[id as keyof typeof jobRoles] ?? id).join(", ") : "Use my résumé"} · Choose roles</summary>
      <RoleChoices selected={selected} onChange={setSelected} />
      {selected.map(id => <input key={id} type="hidden" name="role" value={id} />)}
    </details>
  );
}
