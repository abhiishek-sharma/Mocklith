"use client";

import dynamic from "next/dynamic";
import { useId, useState } from "react";
import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight, ChevronDown, Github, ListChecks } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PreviewKind } from "./preview-sculpture";

const PreviewSculpture = dynamic(() => import("./preview-sculpture"), { ssr: false });

const scores = [
  {
    competency: "System design", score: 91,
    tip: "Explain how you verified retries wouldn’t process a payment twice.",
  },
  {
    competency: "Technical reasoning", score: 86,
    tip: "Compare two retry strategies and explain the failure mode that drove your decision.",
  },
  {
    competency: "Written communication", score: 75,
    tip: "Lead with your decision, then give one concrete example that supports it.",
  },
];

const scoreValues = scores.map(({ score }) => score);

const stages = [
  { name: "Project discussion", focus: "Decisions and individual contributions" },
  { name: "System design", focus: "Retries, idempotency, and failure modes" },
  { name: "Behavioral", focus: "Ownership and trade-offs" },
];

const resumeDetails = [
  { label: "Current bullet", text: "Worked on payment API reliability." },
  {
    label: "Suggested wording",
    text: "Added idempotency keys and retry tests to prevent duplicate charges.",
  },
  { label: "Example GitHub evidence", text: "Retry handling and duplicate-charge test commits." },
];

const spotlight = "ring-1 ring-inset ring-brand bg-neutral-100";
const sculptureHeight = "h-24 max-md:[@media(max-height:780px)]:h-20 md:h-36 lg:h-40 [@media(min-height:850px)]:lg:h-52";
const sculptureRow = "grid grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] items-center gap-x-1 sm:gap-x-2";

function ExampleDetails({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded(!expanded)}
        className="hidden min-h-9 w-full cursor-pointer items-center justify-between gap-1 border-t border-slate-200 text-left text-xs font-semibold text-brand focus-visible:outline-2 focus-visible:outline-brand max-md:[@media(max-height:780px)]:flex"
      >
        {label}
        <ChevronDown className={cn("size-4 shrink-0", expanded && "rotate-180")} aria-hidden="true" />
      </button>
      <div id={id} className={cn(!expanded && "max-md:[@media(max-height:780px)]:hidden")}>
        {children}
      </div>
    </>
  );
}

function Sculpture({
  kind,
  selected,
  onSelect,
}: {
  kind: PreviewKind;
  selected: number | null;
  onSelect: (index: number) => void;
}) {
  const [rotation, setRotation] = useState(0);
  const move = (degrees: number) => setRotation((current) => {
    const next = ((current + degrees) % 360 + 360) % 360;
    return Math.min(next, 360 - next) < 1e-6 ? 0 : next;
  });

  return (
    <div className={`${sculptureHeight} relative min-w-0`}>
      <PreviewSculpture
        kind={kind}
        scores={scoreValues}
        selected={selected}
        rotation={rotation}
        onRotate={move}
        onSelect={onSelect}
      />
      {kind === "resume" ? (
        <div aria-hidden="true" className="pointer-events-none absolute inset-[17%] peer-data-[score-renderer=webgl]:invisible">
          <span className="absolute top-[8%] left-[12%] h-[75%] w-[50%] -rotate-9 rounded-sm border border-slate-300 bg-white" />
          <span className="absolute top-[4%] right-[12%] h-[75%] w-[50%] rotate-9 rounded-sm border border-slate-300 bg-white">
            <span className="mx-auto mt-[23%] block h-1 w-3/5 bg-brand" />
            <span className="mx-auto mt-2 block h-1 w-3/5 bg-slate-300" />
          </span>
          <span className="absolute right-[5%] bottom-[6%] h-[27%] w-[31%] rounded-sm bg-brand" />
        </div>
      ) : (
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-[15%] bottom-[16%] grid h-4/5 grid-cols-3 items-end gap-1.5 border-b-4 border-neutral-400 px-2 pb-1 peer-data-[score-renderer=webgl]:invisible sm:gap-3">
          {scores.map(({ competency, score }, index) => (
            <span
              key={competency}
              className={cn("block rounded-t-sm bg-brand", selected === index && "ring-2 ring-inset ring-white")}
              style={{ height: `${kind === "feedback" ? score : 31 + index * 23}%` }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function FeedbackExample() {
  const [selected, setSelected] = useState<number | null>(null);
  const select = (index: number) => setSelected((current) => current === index ? null : index);

  return (
    <>
      <div className={sculptureRow}>
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-600">Backend engineer</p>
          <h2 className="mt-0.5 text-base leading-tight font-semibold tracking-tight text-slate-950 md:text-xl">
            Interview feedback
          </h2>
          <p className="mt-1 text-xs text-slate-600 tabular-nums md:mt-2" aria-label="84 out of 100 overall">
            <span className="text-2xl leading-none font-semibold tracking-tight text-brand md:text-3xl">84</span>
            <span className="ml-1">/100</span>
          </p>
        </div>
        <Sculpture kind="feedback" selected={selected} onSelect={select} />
      </div>
      <ExampleDetails label="Scores and next steps">
        <ul className="mt-1 grid divide-y divide-slate-200 border-y border-slate-200 lg:mt-2 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          {scores.map(({ competency, score }, index) => (
            <li key={competency} className="min-w-0">
              <button
                type="button"
                aria-pressed={selected === index}
                onClick={() => select(index)}
                className={cn(
                  "flex h-full w-full cursor-pointer items-center justify-between gap-1.5 px-1.5 py-1.5 text-left hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-brand lg:flex-col lg:items-start lg:px-2.5 lg:py-2",
                  selected === index && spotlight,
                )}
              >
                <span className="text-[11px] leading-snug text-slate-600 min-[375px]:text-xs">{competency}</span>
                <span className="text-base leading-none font-semibold tabular-nums text-slate-950 sm:text-lg">{score}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex items-start gap-2 md:mt-3" aria-live="polite">
          <ListChecks className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
          <div>
            <p className="text-xs font-semibold text-slate-900">Next practice point</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-700 sm:text-sm">
              {scores[selected ?? 0].tip}
            </p>
          </div>
        </div>
      </ExampleDetails>
    </>
  );
}

function PlanExample() {
  const [selected, setSelected] = useState<number | null>(null);
  const select = (index: number) => setSelected((current) => current === index ? null : index);

  return (
    <>
      <div className={sculptureRow}>
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-600">Backend engineer</p>
          <h2 className="mt-0.5 text-base leading-tight font-semibold tracking-tight text-slate-950 md:text-xl">Interview plan</h2>
          <p className="mt-1 text-xs leading-snug text-slate-600">From a job description</p>
        </div>
        <Sculpture kind="plan" selected={selected} onSelect={select} />
      </div>
      <ExampleDetails label="Interview stages">
        <ol className="mt-2 divide-y divide-slate-200 border-t border-slate-200">
          {stages.map(({ name, focus }, index) => (
            <li key={name}>
              <button
                type="button"
                aria-pressed={selected === index}
                onClick={() => select(index)}
                className={cn(
                  "flex w-full cursor-pointer items-start gap-2 px-1.5 py-1 text-left hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-brand lg:px-2.5 lg:py-1.5",
                  selected === index && spotlight,
                )}
              >
                <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-sm bg-neutral-100 text-xs font-medium text-brand tabular-nums">
                  {index + 1}
                </span>
                <span>
                  <span className="block text-sm font-semibold text-slate-900">{name}</span>
                  <span className="block text-xs leading-snug text-slate-600 lg:text-sm">{focus}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </ExampleDetails>
    </>
  );
}

function ResumeExample() {
  const [selected, setSelected] = useState<number | null>(null);
  const select = (index: number) => setSelected((current) => current === index ? null : index);

  return (
    <>
      <div className={sculptureRow}>
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-600">Projects</p>
          <h2 className="mt-0.5 text-base leading-tight font-semibold tracking-tight text-slate-950 md:text-xl">Suggested resume edit</h2>
        </div>
        <Sculpture kind="resume" selected={selected} onSelect={select} />
      </div>
      <ExampleDetails label="Suggested changes">
        <ul className="mt-2 divide-y divide-slate-200 border-t border-slate-200">
          {resumeDetails.map(({ label, text }, index) => (
            <li key={label}>
              <button
                type="button"
                aria-pressed={selected === index}
                onClick={() => select(index)}
                className={cn(
                  "w-full cursor-pointer px-1.5 py-1 text-left hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-brand lg:px-2.5 lg:py-1.5",
                  selected === index && spotlight,
                )}
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  {index === 2 && <Github className="size-3.5 shrink-0 text-brand" aria-hidden="true" />}
                  {label}
                </span>
                <span className="block text-xs leading-snug text-slate-700 lg:text-sm">{text}</span>
              </button>
            </li>
          ))}
        </ul>
      </ExampleDetails>
    </>
  );
}

const examples = [FeedbackExample, PlanExample, ResumeExample];

export function PracticePreview() {
  const [index, setIndex] = useState(0);
  const Example = examples[index];

  function changeExample(direction: number) {
    setIndex((current) => (current + direction + examples.length) % examples.length);
  }

  return (
    <section aria-label="Product preview" className="min-w-0 border-t border-slate-300 pt-2 md:border-t-0 md:pt-0">
      <div className="relative">
        <div
          role="group"
          aria-label="Preview navigation"
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-between"
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
              event.preventDefault();
              changeExample(event.key === "ArrowLeft" ? -1 : 1);
            }
          }}
        >
          {[
            { direction: -1, label: "Previous example", Icon: ArrowLeft },
            { direction: 1, label: "Next example", Icon: ArrowRight },
          ].map(({ direction, label, Icon }) => (
            <button
              key={direction}
              type="button"
              aria-label={label}
              aria-controls="practice-example"
              onClick={() => changeExample(direction)}
              className="pointer-events-auto grid h-11 w-10 cursor-pointer place-items-center rounded-sm border border-slate-300 text-brand hover:border-brand hover:bg-white focus-visible:outline-2 focus-visible:outline-brand sm:w-11"
            >
              <Icon className="size-[18px]" aria-hidden="true" />
            </button>
          ))}
        </div>
        <div id="practice-example" aria-live="polite" className="px-12 sm:px-14">
          <Example />
        </div>
      </div>
    </section>
  );
}
