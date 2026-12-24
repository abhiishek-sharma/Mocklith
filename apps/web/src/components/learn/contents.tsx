import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { MarkIcon } from "@/components/learn/parts";
import { type Chapter, countDone, lessonKey } from "@/lib/learn";
import { cn } from "@/lib/utils";
import type { LearningMark } from "@/types/mocklith";

/** A chapter that folds, with its lessons and how many of them are done. */
export function ChapterFold({ track, chapter, number, open, current, marks, onPick, compact }: {
  track: string;
  chapter: Chapter;
  number: number;
  open: boolean;
  /** The lesson on the screen. */
  current?: string;
  marks?: Record<string, LearningMark>;
  onPick?: () => void;
  compact?: boolean;
}) {
  const done = countDone(marks, chapter.lessons.map((lesson) => lessonKey(track, lesson.id)));
  const minutes = chapter.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0);
  return (
    <details open={open} className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 py-2 hover:text-brand [&::-webkit-details-marker]:hidden">
        <span className="w-6 shrink-0 text-center text-sm font-semibold text-slate-600 tabular-nums">{number}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold break-words">{chapter.title}</span>
          <span className="block text-xs text-slate-600">
            {done ? `${done} of ${chapter.lessons.length} done` : `${chapter.lessons.length} ${chapter.lessons.length === 1 ? "lesson" : "lessons"}`}{!compact && ` · ${minutes} min`}
          </span>
        </span>
        <ChevronDown className="size-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
      </summary>
      <ol className="pb-3">
        {chapter.lessons.map((lesson) => (
          <li key={lesson.id}>
            <Link href={`/learn/${track}/${lesson.id}`} onClick={onPick} aria-current={lesson.id === current ? "page" : undefined}
              className={cn("flex min-h-12 items-center gap-3 rounded-lg py-1.5 pr-2 hover:text-brand", lesson.id === current && "bg-brand/5 font-semibold text-brand")}>
              <MarkIcon mark={marks?.[lessonKey(track, lesson.id)]} />
              <span className="min-w-0 flex-1 break-words">{lesson.title}</span>
              <span className="shrink-0 text-xs font-normal text-slate-600 tabular-nums">{lesson.minutes} min</span>
            </Link>
          </li>
        ))}
      </ol>
    </details>
  );
}
