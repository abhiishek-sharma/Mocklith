"use client";

import { newId } from "@/lib/utils";
import { useState } from "react";
import { postJson } from "@/lib/api-client";
import { TactileButton } from "@/components/ui/button";

const choices = [
  ["helpful", "Useful practice"],
  ["slow", "Long waits"],
  ["irrelevant", "Off-topic questions"],
  ["unclear", "Unclear feedback"],
] as const;

export function PilotFeedback() {
  const [receipt] = useState(newId);
  const [choice, setChoice] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  if (status === "sent") return (
    <p role="status" className="rounded-xl bg-sage p-4 font-semibold text-forest">
      Thanks for helping us improve interviews.
    </p>
  );
  return (
    <section aria-label="Optional interview rating" className="editorial-panel space-y-3 p-4">
      <h2 className="font-bold text-ink">What stood out in this interview?</h2>
      <p className="text-sm text-body">Optional. Send one choice to Mocklith without your résumé or answers.</p>
      <div className="flex flex-wrap gap-2">
        {choices.map(([id, label]) => (
          <TactileButton key={id} type="button" size="sm"
            variant={choice === id ? "primary" : "secondary"} aria-pressed={choice === id}
            disabled={status === "sending"}
            onClick={() => { setChoice(id); setStatus("idle"); }}>
            {label}
          </TactileButton>
        ))}
      </div>
      <TactileButton type="button" variant="primary" size="sm"
        disabled={!choice || status === "sending"} onClick={async () => {
          setStatus("sending");
          try {
            const result = await postJson<{recorded: boolean}>(
              "/api/v1/pilot/feedback", { choice, consent: true }, "Rating unavailable", receipt,
            );
            setStatus(result.recorded ? "sent" : "error");
          } catch { setStatus("error"); }
        }}>
        {status === "sending" ? "Sending…" : "Send rating"}
      </TactileButton>
      {status === "error" && <p role="alert">Couldn’t send your rating. Please try again.</p>}
    </section>
  );
}
