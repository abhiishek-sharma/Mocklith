"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Printer } from "lucide-react";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { BackLink, Inline, Loading } from "@/components/learn/parts";
import { Button } from "@/components/ui/button";
import { type RevisionSheet, useCurriculum } from "@/lib/learn";

function Sheet({ sheet }: { sheet: RevisionSheet }) {
  const root = useRef<HTMLDivElement>(null);
  const [answers, setAnswers] = useState(false);
  const questions = sheet.chapters.reduce((sum, chapter) => sum + chapter.lessons.reduce((count, lesson) => count + lesson.questions.length, 0), 0);

  // On paper nothing can be tapped, so everything is open while it prints.
  useEffect(() => {
    let closed: HTMLDetailsElement[] = [];
    const before = () => {
      closed = [...(root.current?.querySelectorAll<HTMLDetailsElement>("details:not([open])") ?? [])];
      closed.forEach((item) => { item.open = true; });
    };
    const after = () => closed.forEach((item) => { item.open = false; });
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);

  function showAnswers(open: boolean) {
    setAnswers(open);
    root.current?.querySelectorAll<HTMLDetailsElement>("details[data-answer]").forEach((item) => { item.open = open; });
  }

  return (
    <div ref={root} className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <p className="text-slate-700">{questions} questions. Say your answer, then tap a question to check it.</p>
        <div className="flex gap-2">
          <Button variant="outline" aria-pressed={answers} onClick={() => showAnswers(!answers)}>{answers ? "Hide answers" : "Show answers"}</Button>
          <Button variant="outline" onClick={() => window.print()}><Printer className="size-4" /> Print</Button>
        </div>
      </div>

      <div className="divide-y border-y">
        {sheet.chapters.map((chapter, index) => (
          <details key={chapter.title} open={index === 0} className="group/chapter">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 py-2 hover:text-brand [&::-webkit-details-marker]:hidden">
              <span className="w-6 shrink-0 text-center text-sm font-semibold text-slate-600 tabular-nums">{index + 1}</span>
              <h2 className="min-w-0 flex-1 text-lg font-semibold break-words">{chapter.title}</h2>
              <ChevronDown className="size-4 shrink-0 text-slate-500 transition-transform group-open/chapter:rotate-180 motion-reduce:transition-none print:hidden" aria-hidden="true" />
            </summary>
            <div className="space-y-8 pt-2 pb-8">
              {chapter.lessons.map((lesson) => (
                <section key={lesson.id} aria-label={lesson.title} className="min-w-0 break-inside-avoid-page">
                  <h3 className="font-semibold"><Link href={`/learn/${sheet.id}/${lesson.id}`} className="text-brand hover:underline">{lesson.title}</Link></h3>
                  <ul className="mt-2 list-disc space-y-1.5 pl-5 leading-relaxed marker:text-slate-500">
                    {lesson.points.map((point) => <li key={point} className="break-words"><Inline text={point} /></li>)}
                  </ul>
                  <div className="mt-3 space-y-2">
                    {lesson.questions.map((item) => (
                      <details key={item.question} data-answer className="rounded-lg border bg-white px-3.5 py-1.5">
                        <summary className="cursor-pointer leading-snug font-medium break-words"><Inline text={item.question} /></summary>
                        <p className="mt-1 border-t pt-2 pb-1.5 leading-relaxed break-words"><Inline text={item.answer} /></p>
                      </details>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}

export default function RevisionPage() {
  const { track } = useParams<{ track: string }>();
  const { data, error, retry } = useCurriculum<RevisionSheet>(`revision/${encodeURIComponent(track)}`);
  return (
    <WorkspacePage guidance="Use these notes to recall the main ideas before opening the full lessons." title={data ? `${data.title} revision sheet` : "Revision sheet"} subtitle="The key points and interview questions of every lesson."
      back={<BackLink href={`/learn/${track}`}>{data?.title ?? "Back"}</BackLink>}>
      {data ? <Sheet sheet={data} /> : <Loading error={error} retry={retry} />}
    </WorkspacePage>
  );
}
