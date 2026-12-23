"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import figurine from "@/assets/interviewer-figurine.webp";
import { cn } from "@/lib/utils";
import type { SessionStatus } from "@/types/mocklith";
import type { QuillPose } from "./quill-model";

const QuillCanvas = dynamic(() => import("./quill-canvas"), { ssr: false });

const statusLabels: Record<SessionStatus, string> = {
  draft: "Clipboard ready",
  ready: "Clipboard ready",
  in_progress: "Over to you",
  paused: "Interview paused",
  completed: "That’s a wrap",
  error_recoverable: "Ready to retry",
};

const poses: Record<SessionStatus, QuillPose> = {
  draft: "ready",
  ready: "ready",
  in_progress: "answering",
  paused: "resting",
  completed: "complete",
  error_recoverable: "resting",
};

export function InterviewerFigurine({
  status,
  working,
  streaming,
}: {
  status: SessionStatus;
  working: boolean;
  streaming: boolean;
}) {
  const active = working || streaming;
  const opening = status === "draft" || status === "ready";
  const progressLabel = opening ? "Picking the first question" : "Thinking it through";
  const label = streaming ? "Writing a reply" : working ? progressLabel : statusLabels[status];
  const readyForAnswer = status === "in_progress" && !active;

  return (
    <section
      aria-label="Quill interviewer"
      className="flex flex-col items-center gap-2 rounded-lg border border-slate-200 bg-white p-1 text-center sm:p-3"
    >
      <div className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-slate-100 sm:size-24 xl:size-28">
        <QuillCanvas pose={active ? "thinking" : poses[status]} />
        <Image
          src={figurine}
          alt=""
          width={120}
          height={120}
          unoptimized
          className="pointer-events-none relative size-11 object-contain peer-data-[quill-renderer=webgl]:invisible sm:size-24 xl:size-28"
        />
      </div>
      <div className="min-w-0 space-y-1">
        <h2 className="text-[11px] font-semibold text-slate-900 sm:text-base">Quill</h2>
        <p
          role="status"
          className={cn(
            "sr-only items-center justify-center gap-1.5 text-xs leading-snug sm:not-sr-only sm:flex",
            status === "completed" ? "text-emerald-800"
              : readyForAnswer || active ? "text-brand"
                : "text-slate-600",
          )}
        >
          <span
            aria-hidden="true"
            className="size-1.5 shrink-0 rounded-full bg-current"
          />
          {label}
        </p>
      </div>
    </section>
  );
}
