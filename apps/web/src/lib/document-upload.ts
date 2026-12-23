import { apiFetch, readApiResult } from "@/lib/api-client";

export async function extractDocument(file: File): Promise<{
  source_type: "pdf" | "docx" | "txt";
  text: string;
}> {
  const body = new FormData();
  body.append("file", file);
  const response = await apiFetch("/api/v1/analysis/extract-document", { method: "POST", body });
  return readApiResult(response, "Document extraction failed");
}
