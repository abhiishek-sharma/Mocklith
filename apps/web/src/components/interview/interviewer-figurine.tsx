"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import type { ReactNode } from "react";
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
  actions,
}: {
  status: SessionStatus;
  working: boolean;
  streaming: boolean;
  actions?: ReactNode;
}) {
  const active = working || streaming;
  const opening = status === "draft" || status === "ready";
  const progressLabel = opening ? "Picking the first question" : "Thinking it through";
  const label = streaming ? "Writing a reply" : working ? progressLabel : statusLabels[status];
  const readyForAnswer = status === "in_progress" && !active;

  return (
    <section
      aria-label="Quill interviewer"
      className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 border-y border-slate-200 py-3 sm:gap-5"
    >
      <div className="relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-md bg-slate-100 sm:size-32">
        <QuillCanvas pose={active ? "thinking" : poses[status]} />
        <Image
          src={figurine}
          alt=""
          width={120}
          height={120}
          unoptimized
          className="pointer-events-none relative size-[88px] object-contain peer-data-[quill-renderer=webgl]:invisible sm:size-[120px]"
        />
      </div>
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">Quill</h2>
          <p className="text-xs text-slate-600 sm:text-sm">Interviewer</p>
        </div>
        <p
          role="status"
          className={cn(
            "flex items-center gap-1.5 text-xs leading-snug",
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
        {actions && <div className="pt-1">{actions}</div>}
      </div>
    </section>
  );
}
