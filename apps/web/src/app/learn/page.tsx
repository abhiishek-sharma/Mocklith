"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Code2, FileText, Search } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Loading, MarkIcon } from "@/components/learn/parts";
import { Stage, Stairs } from "@/components/learn/stage";
import { SavedDocuments } from "@/components/saved-documents";
import { Button, buttonVariants } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/input";
import { extractDocument } from "@/lib/document-upload";
import {
  type Catalog, chosenSubjects, countDone, GOALS, groupNames, lessonKey, levelNames, LEVELS, nextLesson,
  nextProblem, problemKey, type Subject, type SubjectGroup, subjectProgress, subjectsInResume, toReview, useCurriculum,
} from "@/lib/learn";
import { useProgress } from "@/lib/learn-progress";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";
import type { LearningMark } from "@/types/mocklith";

const groups = Object.keys(groupNames) as SubjectGroup[];

function SubjectRow({ subject, marks }: { subject: Subject; marks?: Record<string, LearningMark> }) {
  const { levels, done, total } = subjectProgress(subject, marks);
  return (
    <Link href={`/learn/${subject.id}`} className="flex min-h-16 items-center gap-3 rounded-lg border bg-white px-3 py-2 hover:border-brand">
      <Stairs levels={levels} />
      <span className="min-w-0 flex-1">
        <span className="block font-medium break-words">{subject.title}</span>
        <span className="block text-xs text-slate-600">{done ? `${done} of ${total} lessons` : `${total} lessons`}</span>
      </span>
      <ArrowRight className="size-4 shrink-0 text-slate-500" aria-hidden="true" />
    </Link>
  );
}

function Learn({ catalog }: { catalog: Catalog }) {
  const hydrated = useAppStore((state) => state.hydrated);
  const { coach, marks, save } = useProgress();
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<SubjectGroup>("languages");
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const [reading, setReading] = useState(false);

  const subjects = useMemo(() => chosenSubjects(catalog, coach), [catalog, coach]);
  const started = subjects.length > 0;
  const lesson = nextLesson(subjects, marks);
  const problem = nextProblem(catalog.topics, marks);
  const review = toReview(catalog, marks);
  const levels = LEVELS.map((level) => {
    const keys = subjects.flatMap((subject) => subject.lessons.filter((item) => item.level === level)
      .map((item) => lessonKey(subject.id, item.id)));
    return { done: countDone(marks, keys), total: keys.length };
  });
  const standing = Math.max(0, levels.findIndex((level) => level.done < level.total));
  const problems = catalog.topics.flatMap((topic) => topic.problems.map((item) => problemKey(item.id)));

  async function addFromResume(text: string) {
    const found = subjectsInResume(text, catalog.tracks);
    if (!found.length) {
      setNotice({ text: "This resume names no subject from the curriculum. You can pick subjects below.", error: true });
      return;
    }
    await save((current) => ({ ...current, subjects: [...new Set([...(current.subjects ?? []), ...found])] }));
    setNotice({ text: `${found.length} ${found.length === 1 ? "subject" : "subjects"} from your resume ${found.length === 1 ? "is" : "are"} in your plan now.` });
  }

  // Resume Review can hand over the resume that is open there.
  useEffect(() => {
    if (!hydrated) return;
    const prepared = sessionStorage.getItem("mocklith-coach-resume");
    if (!prepared) return;
    sessionStorage.removeItem("mocklith-coach-resume");
    void addFromResume(prepared);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  const words = query.trim().toLowerCase();
  const matches = words ? catalog.tracks.filter((subject) =>
    [subject.title, ...subject.aliases].some((name) => name.toLowerCase().includes(words))) : [];
  const lessons = words.length > 2 ? catalog.tracks.flatMap((subject) => subject.lessons
    .filter((item) => item.title.toLowerCase().includes(words)).map((item) => ({ subject, item }))).slice(0, 12) : [];

  return (
    <div className="space-y-8 sm:space-y-10">
      {notice && <Alert variant={notice.error ? "warning" : "success"}>{notice.text}</Alert>}

      <section aria-labelledby="plan" className="overflow-hidden rounded-2xl bg-brand text-white">
        <div className="grid gap-6 p-5 sm:p-8 lg:grid-cols-2 lg:items-center lg:gap-10">
          <div className="min-w-0 space-y-5">
            <h2 id="plan" className="text-2xl font-bold tracking-tight sm:text-3xl">
              {started ? lesson ? "Keep climbing" : "You finished your plan" : "What job do you want?"}
            </h2>
            <label className="block max-w-sm space-y-1.5 text-sm font-medium">
              <span className={started ? undefined : "sr-only"}>Job you are preparing for</span>
              <Select value={coach?.goal ?? ""} className="h-12 border-white/40 bg-white text-base sm:text-base"
                onChange={(event) => { const goal = event.target.value; void save((current) => ({ ...current, goal: goal || undefined })); }}>
                <option value="">Choose a job</option>
                {Object.entries(GOALS).map(([id, goal]) => <option key={id} value={id}>{goal.title}</option>)}
              </Select>
            </label>
            {started ? (
              <div className="flex max-w-sm flex-col gap-3">
                {lesson ? (
                  <Link href={`/learn/${lesson.subject.id}/${lesson.lesson.id}`}
                    className="flex min-h-14 items-center justify-between gap-3 rounded-lg bg-white px-4 py-2 text-brand hover:bg-neutral-100 focus-visible:outline-white">
                    <span className="min-w-0"><span className="block text-xs text-slate-600">Next in {lesson.subject.title}</span>
                      <span className="block font-semibold break-words">{lesson.lesson.title}</span></span>
                    <ArrowRight className="size-5 shrink-0" aria-hidden="true" />
                  </Link>
                ) : <Link href="/interview/new" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-white px-4 font-semibold text-brand">Try a mock interview <ArrowRight className="size-4" /></Link>}
                {problem && (
                  <Link href={`/learn/problems/${problem.problem.id}`}
                    className="flex min-h-14 items-center justify-between gap-3 rounded-lg border border-white/40 px-4 py-2 hover:bg-white/10 focus-visible:outline-white">
                    <span className="min-w-0"><span className="block text-xs text-white/85">Next problem</span>
                      <span className="block font-semibold break-words">{problem.problem.title}</span></span>
                    <Code2 className="size-5 shrink-0" aria-hidden="true" />
                  </Link>
                )}
              </div>
            ) : (
              <p className="max-w-md text-base leading-relaxed text-white/90">
                You get a plan of short lessons from basic to advanced, each with code and a question interviewers ask.
              </p>
            )}
          </div>
          <Stage levels={levels} standing={standing} />
        </div>
      </section>

      {review.length > 0 && (
        <section aria-labelledby="review">
          <h2 id="review" className="text-lg font-semibold">See again</h2>
          <ul className="mt-3 divide-y border-y">
            {review.slice(0, 5).map((item) => (
              <li key={item.key}>
                <Link href={item.href} className="flex min-h-12 items-center gap-3 py-2 hover:text-brand">
                  <MarkIcon mark={marks?.[item.key]} /><span className="min-w-0 flex-1 break-words">{item.title}</span><ArrowRight className="size-4 text-slate-500" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
          {review.length > 5 && <p className="mt-2 text-sm text-slate-600">{review.length - 5} more after these</p>}
        </section>
      )}

      <section aria-labelledby="problems" className="flex flex-col gap-4 rounded-2xl border bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <h2 id="problems" className="text-lg font-semibold">DSA problems</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Solve {problems.length} interview problems in a code editor, with tests, hints and a worked solution.
            {countDone(marks, problems) > 0 && ` You solved ${countDone(marks, problems)}.`}
          </p>
        </div>
        <Link href="/learn/problems" className={cn(buttonVariants({ size: "lg" }), "shrink-0")}>Open problems <ArrowRight className="size-4" /></Link>
      </section>

      {started && (
        <section aria-labelledby="your-plan">
          <h2 id="your-plan" className="text-lg font-semibold">Your plan</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {subjects.map((subject) => <SubjectRow key={subject.id} subject={subject} marks={marks} />)}
          </div>
        </section>
      )}

      <section aria-labelledby="subjects">
        <h2 id="subjects" className="text-lg font-semibold">All subjects</h2>
        <div className="relative mt-3 max-w-md">
          <Search className="pointer-events-none absolute top-3.5 left-3 size-4 text-slate-500" aria-hidden="true" />
          <Input type="search" aria-label="Search subjects and lessons" placeholder="Search subjects and lessons" className="h-11 bg-white pl-9"
            value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
        {words ? (
          <div className="mt-4 space-y-4" aria-live="polite">
            {matches.length > 0 && <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {matches.map((subject) => <SubjectRow key={subject.id} subject={subject} marks={marks} />)}
            </div>}
            {lessons.length > 0 && (
              <ul className="divide-y border-y" aria-label="Lessons">
                {lessons.map(({ subject, item }) => (
                  <li key={`${subject.id}/${item.id}`}>
                    <Link href={`/learn/${subject.id}/${item.id}`} className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 py-2 hover:text-brand">
                      <span className="min-w-0 break-words">{item.title}</span>
                      <span className="text-xs text-slate-600">{subject.title} · {levelNames[item.level]}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {!matches.length && !lessons.length && <p className="text-sm text-slate-600">Nothing in the curriculum matches “{query.trim()}”.</p>}
          </div>
        ) : (
          <>
            <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Kind of subject">
              {groups.map((id) => (
                <button key={id} type="button" aria-pressed={group === id} onClick={() => setGroup(id)}
                  className={cn("min-h-11 shrink-0 cursor-pointer rounded-full border px-4 whitespace-nowrap sm:min-h-10 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                    group === id ? "border-brand bg-brand text-white" : "bg-white text-slate-700 hover:border-brand")}>
                  {groupNames[id]}
                </button>
              ))}
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {catalog.tracks.filter((subject) => subject.group === group)
                .sort((first, second) => first.title.localeCompare(second.title))
                .map((subject) => <SubjectRow key={subject.id} subject={subject} marks={marks} />)}
            </div>
          </>
        )}
      </section>

      <section aria-labelledby="from-resume" className="space-y-3 border-t pt-6">
        <h2 id="from-resume" className="text-lg font-semibold">Plan from your resume</h2>
        <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
          Mocklith finds the subjects your resume names and adds them to your plan. The text is matched in this browser and is not sent to an AI.
        </p>
        <label className={cn(buttonVariants({ variant: "outline" }), "focus-within:ring-2 focus-within:ring-brand", reading && "opacity-50")}>
          <FileText className="size-4" /> {reading ? "Reading…" : "Choose PDF, DOCX or TXT"}
          <input className="sr-only" type="file" accept=".pdf,.docx,.txt" disabled={reading} onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setReading(true);
            try {
              await addFromResume((await extractDocument(file)).text);
            } catch (cause) {
              setNotice({ text: cause instanceof Error ? cause.message : "The file could not be read.", error: true });
            } finally {
              setReading(false);
            }
          }} />
        </label>
        <SavedDocuments kind="resume" textIsEnough disabled={reading} onLoad={(document) => void addFromResume(document.text)} />
        {!!coach?.subjects?.length && (
          <Button variant="ghost" onClick={() => void save((current) => ({ ...current, subjects: [] })).then(() => setNotice({ text: "The subjects you added are out of your plan. Your progress is kept." }))}>
            Remove the subjects I added
          </Button>
        )}
      </section>
    </div>
  );
}

export default function LearnPage() {
  const { data, error, retry } = useCurriculum<Catalog>("curriculum");
  return (
    <AppShell title="Learn" subtitle="Lessons, code and interview problems, from basic to advanced.">
      <div className="mx-auto max-w-6xl">{data ? <Learn catalog={data} /> : <Loading error={error} retry={retry} />}</div>
    </AppShell>
  );
}
