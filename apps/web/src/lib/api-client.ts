export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8100";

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
