import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import type { SessionStatus } from "@/types/mocklith";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (!trimmed) return "Not set";
  if (trimmed.length <= 8) return "••••";
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const SESSION_STATUS_LABELS: Record<SessionStatus, string> = {
  draft: "Draft",
  ready: "Ready",
  in_progress: "In progress",
  paused: "Paused",
  completed: "Completed",
  error_recoverable: "Interrupted",
};

export function downloadFile(filename: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A random UUID. `crypto.randomUUID` is missing when the app is opened over plain HTTP by address. */
export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

/** "1 answer" says more to a candidate than a count of turns from both sides. */
export function answerCount(session: { turns: { role: string }[] }): string {
  const count = session.turns.filter((turn) => turn.role === "candidate").length;
  return `${count} ${count === 1 ? "answer" : "answers"} saved`;
}
