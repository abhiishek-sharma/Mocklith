import { newId } from "@/lib/utils";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://127.0.0.1:8100";

export interface ApiHealthResponse {
  status: string;
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  dependencies: {
    database: string;
    code_runner: string;
  };
}

// Tells tabs that share one network address apart for rate limiting. It is random and never stored.
const CLIENT_ID = newId();

export class ApiConnectionError extends Error {}

/** `fetch` against the API, with a readable error when the service is not running. */
export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  try {
    const headers = new Headers(init?.headers);
    headers.set("X-Mocklith-Client", CLIENT_ID);
    return await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  } catch (error) {
    if (init?.signal?.aborted) {
      if (init.signal.reason?.name === "TimeoutError") {
        throw new Error("The request timed out. Please try again.");
      }
      throw error;
    }
    throw new ApiConnectionError(`Could not reach the Mocklith API at ${API_BASE_URL}. Check that it is running.`);
  }
}

/** Turn an unsuccessful response into an error a candidate can act on. */
export async function readApiError(response: Response, failure: string): Promise<Error> {
  const { detail } = await response.json().catch(() => ({ detail: undefined }));
  if (typeof detail === "string") return new Error(detail);
  // FastAPI reports request validation problems as a list.
  const [first] = Array.isArray(detail) ? detail : [];
  if (first?.msg) {
    const field = String(first.loc?.at(-1) ?? "").replaceAll("_", " ");
    return new Error(`${failure}: ${field ? `${field}: ` : ""}${first.msg}`);
  }
  return new Error(`${failure} (${response.status})`);
}

export async function readApiResult<T>(response: Response, failure: string): Promise<T> {
  if (!response.ok) throw await readApiError(response, failure);
  return response.json() as Promise<T>;
}

/** Serializes a request. Half an emoji, which cutting or pasting can leave, would make the API refuse it. */
export function toJson(payload: object): string {
  return JSON.stringify(payload, (_key, value) =>
    typeof value === "string" ? (value.toWellFormed?.() ?? value) : value,
  );
}

export async function postJson<T>(path: string, payload: object, failure: string, key?: string, signal?: AbortSignal): Promise<T> {
  const response = await apiFetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(key ? { "Idempotency-Key": key } : {}) },
    body: toJson(payload), signal,
  });
  return readApiResult(response, failure);
}

export async function fetchApiHealth(): Promise<ApiHealthResponse> {
  const response = await fetch(`${API_BASE_URL}/health`, {
    method: "GET",
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`API health check failed (${response.status})`);
  }
  return response.json() as Promise<ApiHealthResponse>;
}
