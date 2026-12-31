"use client";

import { useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { ChartNoAxesCombined, History, Lightbulb, Settings } from "lucide-react";
import Link from "next/link";
import { BrandLink } from "@/components/layout/brand-link";
import styles from "./practice-preview.module.css";
import { ScoreRing, ScoreTrend } from "@/components/ui/score";

type PreviewKind = "feedback" | "plan" | "resume";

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
    summary: "Example score and skill breakdown",
    rows: [
      { title: "Technical Skills", score: 92, tip: "Explain how you verified retries wouldn’t process a payment twice." },
      { title: "Technical reasoning", score: 86, tip: "“I would reuse one request ID on retries, so a timeout can’t create a second order.” Compare two retry strategies and explain the trade-off." },
      { title: "Communication", score: 85, tip: "Lead with your decision, then give one concrete example that supports it." },
      { title: "Problem Solving", score: 90, tip: "Name a failure case and walk through how you would test it." },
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

export function PracticePreview() {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const example = EXAMPLES[index];
  const tip = selected === null ? null : example.rows[selected].tip;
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
    <section aria-label="Product preview" className={styles.preview}>
      <aside>
        <BrandLink className={styles.logo} />
        <Link href="/dashboard"><ChartNoAxesCombined aria-hidden />Overview</Link>
        <Link href="/history"><History aria-hidden />History</Link>
        <Link href="/settings"><Settings aria-hidden />Settings</Link>
      </aside>
      <div role="tablist" aria-label="Examples" onKeyDown={handleKeyDown}>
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
          >
            {tab}
          </button>
        ))}
      </div>
      <div id="practice-example" role="tabpanel" aria-labelledby={`example-tab-${index}`}>
        {example.kind === "feedback" ? (
          <div className={styles.report}>
            <h3 className="sr-only">{example.title}</h3>
            <div className={styles.score}>
              <ScoreRing value={87} label="Example interview score" />
              <div><strong>Interview Score</strong><p>Great job! 🎉</p></div>
            </div>
            <div className={styles.trend}>
              <ScoreTrend values={[22, 38, 64, 77, 72, 65, 79, 100]} />
            </div>
            <div className={styles.skills}>
              <h4>Skill Breakdown</h4>
              {example.rows.map(({ title, score }, row) => row !== 1 && (
                <button type="button" key={title} aria-pressed={selected === row} onClick={() => select(row)}>
                  {title}<span><span style={{ width: score + "%" }} /></span>{score}%
                </button>
              ))}
            </div>
            <div className={styles.notes}>
              <h4>Areas to Improve</h4>
              <ul><li>Be more specific with examples</li><li>Clarify edge cases</li></ul>
              <button type="button" aria-pressed={selected === 1} onClick={() => select(1)} aria-live="polite">
                <Lightbulb aria-hidden />
                <span><b>Example of a stronger answer<span className="sr-only"> – Technical reasoning</span></b>
                  {tip ?? "“I would handle this by…”"}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div className={styles.detail}>
            <h3>{example.title}</h3>
            <p>{example.summary}</p>
            {example.rows.map(({ title, text }, row) => (
              <button key={title} type="button" aria-pressed={selected === row} onClick={() => select(row)}>
                <b>{title}</b>{text}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
