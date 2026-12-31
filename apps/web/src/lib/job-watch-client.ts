import { newId } from "@/lib/utils";

const storageKey = "mocklith-job-watch-id";

function watchId(shortlist: boolean): string {
  const key = shortlist ? storageKey + "-shortlist" : storageKey;
  const stored = localStorage.getItem(key);
  if (stored) return stored;
  const id = newId();
  localStorage.setItem(key, id);
  return id;
}

/** Call the web server about this browser's own job watch. */
export function fetchJobWatch(init: RequestInit = {}, shortlist = false): Promise<Response> {
  return fetch("/api/jobs/watch", {
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-Mocklith-Watch": watchId(shortlist) },
  });
}
