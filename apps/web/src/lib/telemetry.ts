import { API_BASE_URL } from "@/lib/api-client";

export async function emitOperationalTelemetry(
  consent: boolean,
  event: {
    eventType:
      | "interview_started"
      | "interview_completed"
      | "interview_interrupted"
      | "provider_call"
      | "coding_executed"
      | "report_generated";
    providerId?: string;
    model?: string;
    feature?: string;
    status?: "ok" | "error";
    errorCategory?: string;
    latencyMs?: number;
    durationSeconds?: number;
  },
): Promise<void> {
  if (!consent) return;
  try {
    await fetch(`${API_BASE_URL}/api/v1/telemetry/event`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        consent: true,
        event_type: event.eventType,
        provider_id: event.providerId ?? null,
        model: event.model ?? null,
        feature: event.feature ?? null,
        status: event.status ?? "ok",
        error_category: event.errorCategory ?? null,
        latency_ms: event.latencyMs ?? null,
        duration_seconds: event.durationSeconds ?? null,
      }),
    });
  } catch {
    // Telemetry is best-effort and never blocks candidate workflows
  }
}
