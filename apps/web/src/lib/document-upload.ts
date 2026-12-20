import { API_BASE_URL } from "@/lib/api-client";

export async function extractDocument(file: File): Promise<{
  source_type: "pdf" | "docx" | "txt";
  text: string;
}> {
  const body = new FormData();
  body.append("file", file);
  const response = await fetch(`${API_BASE_URL}/api/v1/analysis/extract-document`, {
    method: "POST",
    body,
  });
  return readApiResult(response, "Document extraction failed");
}

export async function readApiResult<T>(response: Response, failure: string): Promise<T> {
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(typeof body.detail === "string" ? body.detail : `${failure} (${response.status})`);
  }
  return response.json() as Promise<T>;
}
