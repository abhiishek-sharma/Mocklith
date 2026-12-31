import Link from "next/link";
import { History, LayoutDashboard, Settings } from "lucide-react";
import { QuillMascot } from "@/components/QuillMascot";
import { ScoreRing, ScoreTrend, SkillBar } from "@/components/ui/score";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { InterviewReport } from "@/types/mocklith";

const sections = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/history", label: "History", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function WorkspaceLayout({ children, current }: { children: React.ReactNode; current: "/dashboard" | "/history" }) {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[10.5rem_minmax(0,1fr)] lg:gap-7">
      <nav aria-label="Workspace" className="editorial-panel p-1.5 lg:sticky lg:top-22 lg:p-2">
        <ul className="flex gap-1 lg:flex-col">
          {sections.map(({ href, label, icon: Icon }) => (
            <li key={href} className="min-w-0 flex-1">
              <Link href={href} aria-current={href === current ? "page" : undefined} className={cn(
                "flex min-h-11 items-center gap-1.5 rounded-xl px-2.5 text-sm font-bold hover:bg-sage sm:gap-2.5 lg:px-3",
                href === current ? "bg-pill text-brand" : "text-body",
              )}>
                <Icon className="hidden size-4 shrink-0 min-[360px]:block" aria-hidden="true" /> {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function StrongerAnswer({ report }: { report: InterviewReport }) {
  const example = [...report.questionEvaluations]
    .filter(({ idealAnswer, scored }) => idealAnswer?.trim() && scored !== false)
    .sort((a, b) => a.score - b.score)[0];
  if (!example) return null;

  return (
    <details className="rounded-xl border border-edge bg-sand px-4 py-2">
      <summary className="cursor-pointer font-bold text-brand">Example of a stronger answer</summary>
      <p className="mt-2 text-sm font-semibold text-ink">{example.question}</p>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-body">{example.idealAnswer}</p>
    </details>
  );
}

export function ScoreOverview({ reports }: { reports: InterviewReport[] }) {
  const ordered = [...reports].sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
  const latest = ordered[0];
  const trend = ordered.slice(0, 8).reverse().map(({ overallScore }) => overallScore);

  if (!latest) {
    return (
      <section aria-labelledby="latest-score" className="editorial-panel p-4 sm:p-6">
        <h2 id="latest-score" className="text-lg font-bold">Interview feedback</h2>
        <QuillMascot mood="greeting" message="Finish an interview to see your scores and the first thing to practice next." className="mt-3 [--quill-width:3.5rem]" />
      </section>
    );
  }

  const matchingScore = (pattern: RegExp) => {
    const matches = latest.competencyScores.filter(({ competency }) => pattern.test(competency));
    return matches.length ? matches.reduce((sum, { score }) => sum + score, 0) / matches.length : undefined;
  };
  const skills = [
    { label: "Technical Skills", value: latest.technicalScore },
    { label: "Communication", value: matchingScore(/communicat|clarity|explain/i), evaluation: latest.writtenCommunicationEvaluation },
    { label: "Problem Solving", value: matchingScore(/problem.solv|reason|analytical/i), evaluation: latest.problemSolvingEvaluation },
  ];

  return (
    <section aria-labelledby="latest-score" className="editorial-panel space-y-5 p-4 sm:p-6">
      <div className="grid gap-5 md:grid-cols-2 md:items-center">
        <div className="flex items-center gap-3">
          <ScoreRing value={latest.overallScore} label="Latest interview score" />
          <div className="min-w-0">
            <h2 id="latest-score" className="text-lg font-bold">Interview score</h2>
            <p className="break-words text-sm text-body">{latest.roleTitle}</p>
          </div>
        </div>
        <div><h3 className="mb-2 text-sm font-bold">Score trend</h3><ScoreTrend values={trend} /></div>
      </div>
      <div className="grid gap-5 border-t border-edge pt-5 md:grid-cols-2">
        <div className="space-y-3">
          <h3 className="font-bold">Skill breakdown</h3>
          {skills.map(({ label, value, evaluation }) => value !== undefined
            ? <SkillBar key={label} label={label} value={value} />
            : (
              <div key={label}>
                <p className="text-sm font-semibold">{label}</p>
                <p className="text-sm text-body">{evaluation || "No score reported"}</p>
              </div>
            ))}
        </div>
        <div className="space-y-3">
          {latest.recommendations.length > 0 && <>
            <h3 className="font-bold">Areas to improve</h3>
            <ul className="list-disc space-y-1 pl-4 text-sm text-body">{latest.recommendations.slice(0, 3).map((tip, index) => <li key={index}>{tip}</li>)}</ul>
          </>}
          <StrongerAnswer report={latest} />
          <Link href={`/report/${latest.sessionId}`} className={buttonVariants({ variant: "outline" })}>View full report</Link>
        </div>
      </div>
    </section>
  );
}
