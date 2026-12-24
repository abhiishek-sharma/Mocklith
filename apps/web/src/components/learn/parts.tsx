import Link from "next/link";
import { ArrowLeft, Check, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import type { LearningMark } from "@/types/mocklith";

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-brand hover:underline">
      <ArrowLeft className="size-4" aria-hidden="true" /> {children}
    </Link>
  );
}

/** Shown until a part of the curriculum has arrived, or when it could not. */
export function Loading({ error, retry }: { error?: string; retry: () => void }) {
  if (error) {
    return (
      <Alert variant="error" className="flex flex-wrap items-center justify-between gap-3">
        {error} <Button variant="outline" size="sm" onClick={retry}>Try again</Button>
      </Alert>
    );
  }
  return <p role="status" className="flex items-center gap-2 py-10 text-sm text-slate-600"><Loader2 className="size-4 animate-spin" /> Loading…</p>;
}

export function MarkIcon({ mark }: { mark?: LearningMark }) {
  if (mark?.status === "done") {
    return <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand text-white"><Check className="size-3.5" aria-hidden="true" /><span className="sr-only">Done</span></span>;
  }
  if (mark) {
    return <span className="grid size-6 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-900"><RotateCcw className="size-3.5" aria-hidden="true" /><span className="sr-only">See again</span></span>;
  }
  return <span className="size-6 shrink-0 rounded-full border-2 border-slate-300"><span className="sr-only">Not started</span></span>;
}

/** One line of a lesson: text between backquotes is code, and text between ** is bold. */
export function Inline({ text }: { text: string }) {
  return text.split(/(`[^`]+`|\*\*(?:`[^`]*`|[^`])+?\*\*)/).map((part, index) => {
    if (part.length > 2 && part.startsWith("`")) {
      return <code key={index} className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.9em] break-words">{part.slice(1, -1)}</code>;
    }
    if (part.length > 4 && part.startsWith("**")) {
      return <strong key={index} className="font-semibold text-slate-950"><Inline text={part.slice(2, -2)} /></strong>;
    }
    return part;
  });
}

export function Prose({ text, className }: { text: string; className?: string }) {
  return (
    <div className={className}>
      {text.split("\n\n").map((paragraph, index) => <p key={index} className="mt-3 first:mt-0"><Inline text={paragraph} /></p>)}
    </div>
  );
}
