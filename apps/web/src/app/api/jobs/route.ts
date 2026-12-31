import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { findClosedJobs, openDescription } from "@/lib/employer-jobs";
import { discoverJobs } from "@/lib/job-feeds";
import { compareJobListings, jobRoleQueries, matchesJobFilters, mergePlaces, rankJob, type JobSearchPage } from "@/lib/job-search";
import { jobFiltersSchema } from "@/lib/job-watch";

const searchSchema = z.object({
  filters: jobFiltersSchema,
  sort: z.enum(["best", "newest"]).default("best"),
  limit: z.number().int().min(1).max(200).default(20),
});
const savedSchema = z.object({ saved: z.array(z.object({ id: z.string().max(2000), board: z.string().max(300) })).max(500) });

const invalid = (error: z.ZodError) =>
  NextResponse.json({ detail: error.issues.find(({ code }) => code === "custom")?.message ?? "Check the filters and search again." }, { status: 400 });

// Give the active batch a moment on initial startup.
const firstWait = 2_500;

export async function POST(request: NextRequest) {
  const parsed = searchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return invalid(parsed.error);
  const { filters, sort, limit } = parsed.data;
  const now = Date.now();
  const postedAfter = filters.postedWithinDays && !filters.shortlist ? now - filters.postedWithinDays * 86_400_000 : undefined;
  const { jobs, ...found } = await discoverJobs(
    filters.keywords, filters.locations, filters.workFromCountry, jobRoleQueries(filters), filters.employerOnly, true, filters.linkedIn, firstWait, postedAfter,
  );
  if (!found.sources.length) {
    return NextResponse.json({ detail: "No career page or job board could be reached. Check your connection and try again." }, { status: 502 });
  }
  const matches = mergePlaces(jobs.filter((job) => matchesJobFilters(job, filters, now))
    .map((job) => rankJob(job, filters.resumeFit, filters.appliedAI))
    .sort(sort === "newest" ? (left, right) => (right.publishedAt ?? 0) - (left.publishedAt ?? 0) : compareJobListings));
  const page: JobSearchPage = { ...found, total: matches.length, jobs: matches.slice(0, limit).map(openDescription) };
  return NextResponse.json(page, { headers: { "Cache-Control": "private, no-store" } });
}

/** Which saved jobs are no longer on their employer's career page. */
export async function PUT(request: NextRequest) {
  const parsed = savedSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return invalid(parsed.error);
  return NextResponse.json({ closed: await findClosedJobs(parsed.data.saved) }, { headers: { "Cache-Control": "private, no-store" } });
}
