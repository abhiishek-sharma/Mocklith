import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { discoverJobs } from "@/lib/job-feeds";
import { countryName } from "@/lib/job-eligibility";
import { defaultJobSearchFilters, jobFreshnessOptions, jobWorkModes, matchesJobFilters } from "@/lib/job-search";

export async function GET(request: NextRequest) {
  const keywords = request.nextUrl.searchParams.get("keywords")?.trim() ?? "";
  const locations = [...new Set(request.nextUrl.searchParams.getAll("location").map((location) => location.trim()).filter(Boolean))];
  if (keywords.length > 100 || locations.some((location) => location.length > 100) || locations.length > 12) {
    return NextResponse.json({ detail: "Use up to 12 locations and up to 100 characters for each search field." }, { status: 400 });
  }
  const workFromCountry = countryName(request.nextUrl.searchParams.get("workFromCountry")?.trim() || "India");
  if (!workFromCountry) {
    return NextResponse.json({ detail: "Enter a valid country to work from." }, { status: 400 });
  }
  const resumeQueries = request.nextUrl.searchParams.getAll("resumeQuery")
    .filter((term) => /^[\w .+#-]{1,50}$/.test(term)).slice(0, 3);
  const params = request.nextUrl.searchParams;
  const workplace = jobWorkModes.find((mode) => mode === params.get("workplace"));
  const postedWithinDays = jobFreshnessOptions.find((days) => String(days) === params.get("postedWithinDays"));
  const employerOnly = params.get("employerOnly") === "true";
  const appliedAI = params.get("appliedAI") === "true";
  const linkedIn = params.get("linkedIn") === "true";
  const result = await discoverJobs(keywords, locations, workFromCountry, resumeQueries, employerOnly, true, linkedIn);
  if (!result.sources.length) {
    return NextResponse.json({ detail: "The job feeds are unavailable. Try searching again in a moment." }, { status: 502 });
  }
  const body = JSON.stringify({
    ...result,
    linkedInConfigured: !!process.env.SERPAPI_API_KEY?.trim(),
    portalIndexConfigured: !!process.env.JSEARCH_API_KEY?.trim(),
    jobs: result.jobs.filter((job) => matchesJobFilters(job, {
      ...defaultJobSearchFilters, keywords, locations, workFromCountry, workplace, postedWithinDays, employerOnly, appliedAI,
    })),
  });
  const etag = `"${createHash("sha256").update(body).digest("base64url")}"`;
  const headers = { "Cache-Control": "private, no-cache", ETag: etag };
  if (request.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers });
  return new NextResponse(body, { headers: { ...headers, "Content-Type": "application/json" } });
}
