import { newId } from "@/lib/utils";

const storageKey = "mocklith-job-watch-id";

function watchId(): string {
  const stored = localStorage.getItem(storageKey);
  if (stored) return stored;
  const id = newId();
  localStorage.setItem(storageKey, id);
  return id;
}

/** Call the web server about this browser's own job watch. */
export function fetchJobWatch(init: RequestInit = {}): Promise<Response> {
  return fetch("/api/jobs/watch", {
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-Mocklith-Watch": watchId() },
  });
}
