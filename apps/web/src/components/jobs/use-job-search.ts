import { useEffect, useState } from "react";
import { readApiResult } from "@/lib/api-client";
import type { JobSearchFilters, JobSearchPage } from "@/lib/job-search";

export type JobSort = "best" | "newest";

const whileReadingMs = 15_000;
const bulkReadingMs = 60_000;
const refreshMs = 5 * 60_000;

/** Search as the filters change, and keep adding jobs while career pages are still being read. */
export function useJobSearch(filters: JobSearchFilters | undefined, sort: JobSort, limit: number, active: boolean) {
  const [results, setResults] = useState<JobSearchPage>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const query = filters && JSON.stringify({ filters, sort, limit });

  useEffect(() => {
    if (!query || !active) return;
    const controller = new AbortController();
    let timer: number | undefined;
    setLoading(true);
    async function load() {
      window.clearTimeout(timer);
      let next = refreshMs;
      try {
        const response = await fetch("/api/jobs", {
          method: "POST", body: query, headers: { "Content-Type": "application/json" }, signal: controller.signal, cache: "no-store",
        });
        const page = await readApiResult<JobSearchPage>(response, "Could not load jobs.");
        if (controller.signal.aborted) return;
        setResults(page);
        setError("");
        if (page.employers?.loading) next = page.employers.total > 500 ? bulkReadingMs : whileReadingMs;
      } catch (cause) {
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause.message : "Could not load jobs.");
      }
      setLoading(false);
      timer = window.setTimeout(() => {
        if (document.visibilityState === "visible") void load();
        else document.addEventListener("visibilitychange", () => void load(), { once: true, signal: controller.signal });
      }, next);
    }
    // Wait until someone stops typing or choosing.
    timer = window.setTimeout(() => void load(), 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, active, attempt]);

  return { results, loading, error, retry: () => setAttempt((count) => count + 1) };
}
