import { Progress } from "@/components/ui/feedback";

export function ScoreRing({ value, label }: { value: number; label: string }) {
  const score = Math.round(Math.max(0, Math.min(100, value)));
  return (
    <div className="relative grid size-24 shrink-0 place-items-center sm:size-27" role="img" aria-label={`${label}: ${score}%`}>
      <svg viewBox="0 0 100 100" aria-hidden="true" className="absolute inset-0 size-full -rotate-90">
        <circle cx="50" cy="50" r="42" fill="none" stroke="var(--color-sage)" strokeWidth="8" />
        <circle cx="50" cy="50" r="42" fill="none" stroke="var(--color-brand)" strokeWidth="8" strokeLinecap="round"
          pathLength="100" strokeDasharray={`${score} 100`} />
      </svg>
      <span aria-hidden="true" className="text-2xl font-extrabold tracking-tight text-brand tabular-nums">{score}%</span>
    </div>
  );
}

export function SkillBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between gap-3 text-sm">
        <span className="font-semibold">{label}</span>
        <span className="text-body tabular-nums">{Math.round(value)}%</span>
      </div>
      <Progress label={label} value={value} className="bg-sage" />
    </div>
  );
}

export function ScoreTrend({ values }: { values: number[] }) {
  if (values.length < 2) return <p className="text-sm text-body">A trend appears after two interview reports.</p>;
  const points = values.map((score, index) => [10 + index * 220 / (values.length - 1), 89 - Math.max(0, Math.min(100, score)) * .78]);
  const line = points.map(([x, y]) => `${x},${y}`).join(" ");

  return (
    <svg viewBox="0 0 240 100" role="img" aria-label={`Interview scores, oldest to newest: ${values.map((score) => `${score}%`).join(", ")}`}
      className="max-h-36 w-full rounded-xl bg-sage">
      <path d="M10 28h220M10 57h220M10 89h220" stroke="var(--color-edge)" fill="none" />
      <polygon points={`10,89 ${line} 230,89`} fill="var(--color-pill)" />
      <polyline points={line} fill="none" stroke="var(--color-brand)" strokeWidth="2.5" strokeLinejoin="round" />
      {points.map(([x, y]) => <circle key={x} cx={x} cy={y} r="3" fill="var(--color-brand)" />)}
    </svg>
  );
}
