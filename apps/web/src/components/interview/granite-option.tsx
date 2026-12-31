"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";

const handoffKey = "mocklith-granite-next";

// Carry the choice only to the room created by this setup, not future interviews.
export function handOffGranite(id: string) {
  try {
    sessionStorage.setItem(handoffKey, JSON.stringify({ id, until: Date.now() + 120000 }));
  } catch { /* With storage blocked the room starts with cloud access off. */ }
}

export function useGranite(sessionId?: string) {
  const [status, setStatus] = useState<"checking" | "ready" | "offline" | "unconfigured">("checking");
  const [consentFor, setConsentFor] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!sessionId) return;
    try {
      const next = JSON.parse(sessionStorage.getItem(handoffKey) ?? "null");
      if (next?.id === sessionId) {
        sessionStorage.removeItem(handoffKey);
        if (next.until > Date.now()) setConsentFor(sessionId);
      }
    } catch { /* Cloud access is optional. */ }
  }, [sessionId]);

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    async function check(retry: boolean) {
      try {
        const res = await apiFetch("/api/v1/interview/capabilities", {
          cache: "no-store", signal: AbortSignal.timeout(3000),
        });
        if (!res.ok) throw new Error();
        const ready = (await res.json()).cloud_followups === true;
        if (active) setStatus(ready ? "ready" : "unconfigured");
      } catch {
        if (!active) return;
        if (retry) timer = window.setTimeout(() => void check(false), 700);
        else setStatus("offline");
      }
    }
    setStatus("checking");
    void check(true);
    return () => { active = false; window.clearTimeout(timer); };
  }, [attempt]);

  const scope = sessionId ?? "setup";
  const checked = consentFor === scope;
  return {
    status, checked, setChecked: (on: boolean) => setConsentFor(on ? scope : null),
    retry: () => setAttempt(count => count + 1),
  };
}

export function GraniteOption({ option, busy, custom }: {
  option: ReturnType<typeof useGranite>;
  busy: boolean;
  custom: boolean;
}) {
  const { status, checked } = option;
  return (
    <div className="rounded-xl border border-edge bg-white px-4 py-3 text-sm text-body">
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-brand"
          checked={checked} disabled={busy || (!checked && status !== "ready")}
          onChange={event => option.setChecked(event.target.checked)} />
        <span>
          <strong className="block text-base text-brand">Use Granite for follow-ups</strong>
          {status === "ready" && <>Allow Mocklith to send my role and up to 900 characters of each written answer to Cloudflare when needed. Keep sensitive details out of answers.</>}
          {status === "checking" && "Checking the connection…"}
          {status === "offline" && "Couldn’t reach the interview server."}
          {status === "unconfigured" && "Granite isn’t configured on this interview server."}
          {custom && <span className="mt-1 block font-medium">While checked, Mocklith handles this interview instead of your saved AI provider.</span>}
        </span>
      </label>
      {(status === "offline" || status === "unconfigured") && (
        <button type="button" className="ml-8 mt-2 font-semibold text-brand underline" onClick={option.retry}>Check again</button>
      )}
    </div>
  );
}
