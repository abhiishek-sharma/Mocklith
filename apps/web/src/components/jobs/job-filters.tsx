import { Search, SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { jobRoles } from "@/lib/job-fit";
import { countryName } from "@/lib/job-eligibility";
import { addJobLocation, jobFreshnessOptions, jobWorkModes, startingJobFilters, type JobSearchFilters } from "@/lib/job-search";
import { cn } from "@/lib/utils";

const places = [
  "India", "Remote", "Bengaluru", "Delhi NCR", "Mumbai", "Hyderabad", "Pune", "Chennai", "Noida", "Gurugram", "Kolkata", "Ahmedabad",
  "United States", "United Kingdom", "Canada", "Germany", "Singapore", "Australia", "United Arab Emirates",
];
const experienceLevels = [["0", "Fresher"], ["1", "Up to 1 year"], ["3", "Up to 3 years"], ["5", "Up to 5 years"], ["8", "Up to 8 years"], ["12", "Up to 12 years"]];
const currencies = ["INR", "USD", "EUR", "GBP", "CAD", "AUD", "SGD", "AED"];

export const readPlaces = (text: string) => text.split(",").reduce(addJobLocation, [] as string[]).slice(0, 12);

const pill = "h-11 w-auto shrink-0 cursor-pointer rounded-full bg-white pr-8 text-sm font-medium sm:h-10";
const chosen = "border-brand bg-brand/5 text-brand";

/** Every choice searches at once. There is no button to press after a filter. */
export function JobFilters({ filters, onChange, resumeMatch }: {
  filters: JobSearchFilters;
  onChange: (change: Partial<JobSearchFilters>) => void;
  resumeMatch: React.ReactNode;
}) {
  const [keywords, setKeywords] = useState(filters.keywords);
  const [place, setPlace] = useState(filters.locations.join(", "));
  const [country, setCountry] = useState(filters.workFromCountry ?? "India");
  const [moreOpen, setMoreOpen] = useState(false);
  const moreCount = [filters.salary, filters.employerOnly, !filters.includeUnknownExperience,
    filters.workFromCountry && filters.workFromCountry !== "India"].filter(Boolean).length;
  const role = filters.roles?.[0] ?? (filters.appliedAI ? "ai" : "");
  const changed = !!(filters.keywords || role || filters.workplace || filters.experience || filters.postedWithinDays || moreCount ||
    filters.locations.join() !== startingJobFilters.locations.join());

  function submit() {
    onChange({ keywords: keywords.trim(), locations: readPlaces(place) });
  }

  return (
    <div className="space-y-3">
      <form role="search" aria-label="Search jobs" onSubmit={(event) => { event.preventDefault(); submit(); }}
        className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-2xl border border-slate-200 bg-white p-2 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_auto]">
        <label className="relative col-span-2 sm:col-span-1">
          <span className="sr-only">Job title, skill or company</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          <Input type="search" className="h-12 border-transparent bg-white pl-10 sm:h-12 sm:text-base" value={keywords} maxLength={100}
            onChange={(event) => setKeywords(event.target.value)} placeholder="Job title, skill or company" enterKeyHint="search" />
        </label>
        <label>
          <span className="sr-only">Place</span>
          <Input list="job-places" className="h-12 border-transparent bg-slate-50 sm:h-12 sm:text-base" value={place} maxLength={300}
            onChange={(event) => setPlace(event.target.value)} onBlur={() => { if (readPlaces(place).join() !== filters.locations.join()) submit(); }}
            placeholder="Any place" enterKeyHint="search" />
          <datalist id="job-places">{places.map((name) => <option key={name} value={name} />)}</datalist>
        </label>
        <Button type="submit" className="h-12 rounded-xl px-5 text-base">Search</Button>
      </form>

      <div role="group" aria-label="Filters" className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        <Select aria-label="Kind of work" className={cn(pill, role && chosen)} value={role}
          onChange={(event) => onChange({ roles: event.target.value ? [event.target.value] : undefined, appliedAI: undefined })}>
          <option value="">Any kind of work</option>
          {Object.entries(jobRoles).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </Select>
        <Select aria-label="Experience" className={cn(pill, filters.experience && chosen)} value={filters.experience}
          onChange={(event) => onChange({ experience: event.target.value })}>
          <option value="">Any experience</option>
          {filters.experience && !experienceLevels.some(([years]) => years === filters.experience) &&
            <option value={filters.experience}>Up to {filters.experience} years</option>}
          {experienceLevels.map(([years, label]) => <option key={years} value={years}>{label}</option>)}
        </Select>
        <Select aria-label="Where you work" className={cn(pill, filters.workplace && chosen)} value={filters.workplace ?? ""}
          onChange={(event) => onChange({ workplace: jobWorkModes.find((mode) => mode === event.target.value) })}>
          <option value="">Remote or office</option>
          {jobWorkModes.map((mode) => <option key={mode} value={mode}>{mode === "On-site" ? "Office" : mode}</option>)}
        </Select>
        <Select aria-label="Posted" className={cn(pill, filters.postedWithinDays && chosen)} value={filters.postedWithinDays ?? ""}
          onChange={(event) => onChange({ postedWithinDays: jobFreshnessOptions.find((days) => String(days) === event.target.value) })}>
          <option value="">Posted any time</option>
          {jobFreshnessOptions.map((days) => <option key={days} value={days}>{days === 1 ? "Last 24 hours" : days === 7 ? "Last week" : "Last month"}</option>)}
        </Select>
        {resumeMatch}
        <Button type="button" variant="outline" className={cn("h-11 shrink-0 rounded-full sm:h-10", moreCount > 0 && chosen)} aria-expanded={moreOpen}
          aria-controls="more-job-filters" onClick={() => setMoreOpen((open) => !open)}>
          <SlidersHorizontal className="size-4" aria-hidden="true" /> More filters{moreCount > 0 && ` (${moreCount})`}
        </Button>
        {changed && (
          <Button type="button" variant="ghost" className="h-11 shrink-0 rounded-full sm:h-10" onClick={() => {
            setKeywords("");
            setPlace(startingJobFilters.locations.join(", "));
            setCountry("India");
            onChange({ ...startingJobFilters, resumeFit: filters.resumeFit, roles: undefined, appliedAI: undefined, workplace: undefined, postedWithinDays: undefined, employerOnly: undefined });
          }}>
            <X className="size-4" aria-hidden="true" /> Clear
          </Button>
        )}
      </div>

      {moreOpen && (
        <div id="more-job-filters" className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
          <fieldset>
            <legend className="mb-1 text-sm font-medium">Lowest yearly pay</legend>
            <div className="flex gap-2">
              <Select aria-label="Currency" className="h-11 w-24 sm:h-10" value={filters.currency || "INR"} onChange={(event) => onChange({ currency: event.target.value })}>
                {[...new Set([...currencies, filters.currency].filter(Boolean))].map((code) => <option key={code}>{code}</option>)}
              </Select>
              <Input aria-label="Lowest yearly pay" className="h-11 sm:h-10" type="number" inputMode="numeric" min="0" max="1000000000000" value={filters.salary} placeholder="Any"
                onChange={(event) => onChange({ salary: event.target.value, currency: filters.currency || "INR" })} />
            </div>
            <p className="mt-1 text-xs text-slate-600">Hides jobs that don’t state their pay.</p>
          </fieldset>
          <label className="text-sm font-medium">
            <span className="mb-1 block">Country you work from</span>
            <Input className="h-11 sm:h-10" value={country} maxLength={100} onChange={(event) => {
              setCountry(event.target.value);
              const name = countryName(event.target.value.trim());
              if (name) onChange({ workFromCountry: name });
            }} onBlur={() => setCountry(filters.workFromCountry ?? "India")} />
            <span className="mt-1 block text-xs font-normal text-slate-600">Remote jobs that don’t hire there are left out.</span>
          </label>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" className="size-5 shrink-0" checked={filters.employerOnly ?? false} onChange={(event) => onChange({ employerOnly: event.target.checked })} />
            Only jobs from company career pages
          </label>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" className="size-5 shrink-0" checked={!filters.includeUnknownExperience} onChange={(event) => onChange({ includeUnknownExperience: !event.target.checked })} />
            Hide jobs that don’t say how much experience they need
          </label>
        </div>
      )}
    </div>
  );
}
