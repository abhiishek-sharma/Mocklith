"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { ListChecks } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PreviewKind } from "./preview-sculpture";

const PreviewSculpture = dynamic(() => import("./preview-sculpture"), { ssr: false });

interface ExampleRow {
  title: string;
  text?: string;
  score?: number;
  tip?: string;
}

interface Example {
  kind: PreviewKind;
  tab: string;
  title: string;
  summary: ReactNode;
  rows: ExampleRow[];
}

const EXAMPLES: Example[] = [
  {
    kind: "feedback",
    tab: "Feedback",
    title: "Interview feedback",
    summary: <><strong className="text-4xl font-bold tracking-tight text-brand tabular-nums">84</strong> out of 100 overall</>,
    rows: [
      { title: "System design", score: 91, tip: "Explain how you verified retries wouldn’t process a payment twice." },
      { title: "Technical reasoning", score: 86, tip: "Compare two retry strategies and explain the failure mode that drove your decision." },
      { title: "Written communication", score: 75, tip: "Lead with your decision, then give one concrete example that supports it." },
    ],
  },
  {
    kind: "plan",
    tab: "Plan",
    title: "Interview plan",
    summary: "Three stages, planned from a job description",
    rows: [
      { title: "Project discussion", text: "Decisions and individual contributions" },
      { title: "System design", text: "Retries, idempotency, and failure modes" },
      { title: "Behavioral", text: "Ownership and trade-offs" },
    ],
  },
  {
    kind: "resume",
    tab: "Resume edit",
    title: "Suggested resume edit",
    summary: "One bullet in the Projects section",
    rows: [
      { title: "Current bullet", text: "Worked on payment API reliability." },
      { title: "Suggested wording", text: "Added idempotency keys and retry tests to prevent duplicate charges." },
      { title: "Example GitHub evidence", text: "Retry handling and duplicate-charge test commits." },
    ],
  },
];

const scoreValues = EXAMPLES[0].rows.map(({ score }) => score ?? 0);

function Sculpture({ kind, selected, onSelect }: {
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
    <div className="relative h-56 min-w-0 bg-blue-50 sm:h-72 lg:h-full lg:min-h-[26rem]">
      <PreviewSculpture
        kind={kind}
        scores={scoreValues}
        selected={selected}
        rotation={rotation}
        onRotate={move}
        onSelect={onSelect}
      />
      {kind === "resume" ? (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 m-auto size-44 peer-data-[score-renderer=webgl]:invisible">
          <span className="absolute top-[8%] left-[4%] h-[80%] w-[52%] -rotate-9 rounded-sm border border-slate-300 bg-white" />
          <span className="absolute top-[4%] right-[4%] h-[80%] w-[52%] rotate-9 rounded-sm border border-slate-300 bg-white">
            <span className="mx-auto mt-[23%] block h-1 w-3/5 bg-brand" />
            <span className="mx-auto mt-2 block h-1 w-3/5 bg-slate-300" />
          </span>
        </div>
      ) : (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 m-auto grid h-3/5 w-56 grid-cols-3 items-end gap-4 border-b-4 border-neutral-400 px-3 pb-1 peer-data-[score-renderer=webgl]:invisible">
          {scoreValues.map((score, index) => (
            <span
              key={index}
              className={cn("block rounded-t-sm bg-brand", selected === index && "opacity-70")}
              style={{ height: `${kind === "feedback" ? score : 31 + index * 23}%` }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function PracticePreview() {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const example = EXAMPLES[index];
  const tip = example.rows[selected ?? 0].tip;
  const select = (row: number) => setSelected((current) => current === row ? null : row);

  function show(next: number) {
    setIndex(next);
    setSelected(null);
  }

  function handleKeyDown(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (index + step + EXAMPLES.length) % EXAMPLES.length;
    show(next);
    tabs.current[next]?.focus();
  }

  return (
    <section aria-label="Product preview" className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white lg:mt-10">
      <div role="tablist" aria-label="Examples" className="grid grid-cols-3 border-b border-slate-200" onKeyDown={handleKeyDown}>
        {EXAMPLES.map(({ tab }, position) => (
          <button
            key={tab}
            ref={(element) => { tabs.current[position] = element; }}
            type="button"
            role="tab"
            id={`example-tab-${position}`}
            aria-selected={position === index}
            aria-controls="practice-example"
            tabIndex={position === index ? 0 : -1}
            onClick={() => show(position)}
            className={cn(
              "min-h-13 cursor-pointer border-b-3 border-transparent px-2 text-[15px] font-semibold text-slate-600 hover:text-brand focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand sm:text-base",
              position === index && "border-brand text-brand",
            )}
          >
            {tab}
          </button>
        ))}
      </div>
      <div id="practice-example" role="tabpanel" aria-labelledby={`example-tab-${index}`} className="lg:grid lg:grid-cols-2">
        <Sculpture key={example.kind} kind={example.kind} selected={selected} onSelect={select} />
        <div className="flex flex-col p-5 sm:p-8 lg:p-10">
          <h3 className="text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">{example.title}</h3>
          <p className="mt-1 text-base text-slate-600">{example.summary}</p>
          <ul className="-mx-3 mt-4 divide-y divide-slate-200">
            {example.rows.map(({ title, text, score }, row) => (
              <li key={title}>
                <button
                  type="button"
                  aria-pressed={selected === row}
                  onClick={() => select(row)}
                  className={cn(
                    "w-full cursor-pointer px-3 py-3 text-left hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-brand",
                    selected === row && "bg-blue-50",
                  )}
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="text-base font-semibold text-slate-900">{title}</span>
                    {score && <span className="text-xl font-bold text-slate-950 tabular-nums">{score}</span>}
                  </span>
                  {score && (
                    <span aria-hidden="true" className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-200">
                      <span className="block h-full rounded-full bg-brand" style={{ width: `${score}%` }} />
                    </span>
                  )}
                  {text && <span className="mt-0.5 block text-base leading-snug text-slate-600">{text}</span>}
                </button>
              </li>
            ))}
          </ul>
          {tip && (
            <div className="mt-4 flex items-start gap-3 border-t border-slate-200 pt-4" aria-live="polite">
              <ListChecks className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden="true" />
              <div>
                <p className="text-base font-semibold text-slate-900">Next practice point</p>
                <p className="mt-0.5 text-base leading-relaxed text-slate-600">{tip}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
